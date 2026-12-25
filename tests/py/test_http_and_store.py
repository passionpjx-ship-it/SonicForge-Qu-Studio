"""
Comprehensive unittest suite for SonicForge Qu Studio v2.2 HTTP server upgrades
and persistent store (sonicforge_store.py + sonicforge_qu_desktop.py).

Always binds ephemeral port 0 and uses isolated temporary --data-dir folders.
Never connects to or binds ports 3000 or 51325.
"""

from __future__ import annotations

import asyncio
import base64
import csv
import hashlib
import importlib.util
import io
import json
import math
import os
import re
import socket
import stat
import struct
import sys
import tempfile
import threading
import unittest
import urllib.parse
import wave
import zipfile
from pathlib import Path
from typing import Dict, Optional, Tuple

REPO_ROOT = Path(__file__).resolve().parents[2]
RESOURCES_DIR = REPO_ROOT / "SonicForge Qu Studio.app" / "Contents" / "Resources"
DESKTOP_SCRIPT = RESOURCES_DIR / "sonicforge_qu_desktop.py"
WEB_ROOT = RESOURCES_DIR / "web"


def _load_desktop_module():
    spec = importlib.util.spec_from_file_location("sf_desktop_under_test", str(DESKTOP_SCRIPT))
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


DESKTOP = _load_desktop_module()
STORE_MOD = sys.modules["sonicforge_store"]


def make_test_wav(sample_rate: int = 44100, channels: int = 2, frames: int = 4410, freq: float = 440.0) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        raw = bytearray()
        for i in range(frames):
            val = int(12000 * math.sin(2.0 * math.pi * freq * i / sample_rate))
            sample = struct.pack("<h", val)
            raw.extend(sample * channels)
        wf.writeframes(bytes(raw))
    return buf.getvalue()


def make_sample_telemetry(run_id: str = "run_test_01", name: str = "Friday Soundcheck") -> Dict:
    return {
        "schema": "sonicforge.telemetry/1",
        "id": run_id,
        "name": name,
        "startedAt": "2026-12-19T20:00:00Z",
        "endedAt": "2026-12-19T20:01:00Z",
        "durationMs": 60000,
        "app": {"version": "2.2.0"},
        "mixer": {"model": "Qu-24", "mode": "virtual"},
        "scene": {"room": {"preset": "club", "l": 18, "w": 12, "h": 5.5}},
        "events": [
            {"t": 1000, "kind": "control", "data": {"control": "fader", "ch": 3, "db": -5.0}},
            {"t": 12000, "kind": "incident", "data": {"kind": "feedback", "hz": 2500}},
        ],
        "samples": {
            "hz": 10,
            "cols": ["t", "masterL", "masterR", "lufs", "gbfDb", "fohSpl", "rt60", "clipCount"],
            "rows": [
                [0, -24.5, -24.0, -21.2, 8.5, 92.1, 0.72, 0],
                [5000, -18.5, -18.2, -16.8, 6.2, 95.4, 0.72, 0],
                [12000, -3.2, -3.0, -11.4, -0.5, 101.8, 0.72, 1],
            ],
        },
        "score": {
            "overall": 82,
            "grade": "B",
            "categories": {
                "gainStaging": {"score": 88, "weight": 0.15, "findings": ["Nominal headroom"]},
                "clipping": {"score": 76, "weight": 0.15, "findings": ["1 brief peak"]},
                "feedback": {"score": 70, "weight": 0.15, "findings": ["2.5 kHz ring caught"]},
                "eqHygiene": {"score": 85, "weight": 0.10, "findings": []},
                "dynamics": {"score": 84, "weight": 0.10, "findings": []},
                "balance": {"score": 90, "weight": 0.10, "findings": []},
                "timing": {"score": 80, "weight": 0.05, "findings": []},
                "reactions": {"score": 79, "weight": 0.10, "findings": []},
                "ears": {"score": 92, "weight": 0.10, "findings": ["Strong ring-out accuracy"]},
            },
            "incidents": [
                {"t": 12000, "kind": "feedback", "severity": "high", "detail": "Feedback ring at 2500 Hz"},
            ],
            "tips": ["Engage HPF on vocal mic CH 4 to gain headroom."],
        },
        "summary": {
            "peakDb": -3.0,
            "avgLufs": -16.5,
            "clipEvents": 1,
            "feedbackEvents": 1,
            "controlMoves": 14,
        },
    }


def raw_http_request(
    port: int,
    method: str,
    path: str,
    body: bytes = b"",
    headers: Optional[Dict[str, str]] = None,
    content_length_override: Optional[int] = None,
    timeout: float = 5.0,
) -> Tuple[int, Dict[str, str], bytes]:
    hdrs: Dict[str, str] = {"Host": f"127.0.0.1:{port}", "Connection": "close"}
    if headers:
        hdrs.update(headers)
    has_cl = any(k.lower() == "content-length" for k in hdrs)
    if content_length_override is not None:
        hdrs["Content-Length"] = str(content_length_override)
    elif body or method in ("POST", "PUT", "PATCH") and not has_cl:
        hdrs["Content-Length"] = str(len(body))

    lines = [f"{method} {path} HTTP/1.1"]
    for k, v in hdrs.items():
        lines.append(f"{k}: {v}")
    raw_req = ("\r\n".join(lines) + "\r\n\r\n").encode("iso-8859-1") + body

    with socket.create_connection(("127.0.0.1", port), timeout=timeout) as sock:
        sock.settimeout(timeout)
        sock.sendall(raw_req)
        chunks = []
        while True:
            try:
                data = sock.recv(65536)
            except socket.timeout:
                break
            if not data:
                break
            chunks.append(data)
    full = b"".join(chunks)
    sep = full.find(b"\r\n\r\n")
    if sep == -1:
        raise AssertionError(f"Malformed HTTP response: {full[:200]!r}")
    head_bytes = full[:sep]
    resp_body = full[sep + 4 :]
    head_lines = head_bytes.decode("iso-8859-1").split("\r\n")
    status = int(head_lines[0].split(" ", 2)[1])
    resp_headers: Dict[str, str] = {}
    for line in head_lines[1:]:
        if ":" in line:
            k, v = line.split(":", 1)
            resp_headers[k.strip().lower()] = v.strip()
    return status, resp_headers, resp_body


def ws_client_mask_frame(payload: bytes, opcode: int = 0x1, fin: bool = True) -> bytes:
    mask = b"\x37\xFA\x21\x3D"
    first = (0x80 if fin else 0x00) | (opcode & 0x0F)
    hdr = bytearray([first])
    n = len(payload)
    if n < 126:
        hdr.append(0x80 | n)
    elif n < 65536:
        hdr.append(0x80 | 126)
        hdr.extend(struct.pack("!H", n))
    else:
        hdr.append(0x80 | 127)
        hdr.extend(struct.pack("!Q", n))
    hdr.extend(mask)
    masked = bytes(payload[i] ^ mask[i & 3] for i in range(n))
    return bytes(hdr) + masked


def ws_client_read_frame(sock: socket.socket) -> Tuple[int, bytes]:
    def read_exact(n: int) -> bytes:
        buf = bytearray()
        while len(buf) < n:
            part = sock.recv(n - len(buf))
            if not part:
                raise EOFError("WS socket closed")
            buf.extend(part)
        return bytes(buf)

    b1, b2 = read_exact(2)
    opcode = b1 & 0x0F
    length = b2 & 0x7F
    if length == 126:
        length = struct.unpack("!H", read_exact(2))[0]
    elif length == 127:
        length = struct.unpack("!Q", read_exact(8))[0]
    data = read_exact(length)
    return opcode, data


class EphemeralServer:
    """Runs StandaloneQuDesktopServer on an ephemeral port in a background thread."""

    def __init__(self, web_root: Path, data_dir: Path):
        self.web_root = web_root
        self.data_dir = data_dir
        self.loop: Optional[asyncio.AbstractEventLoop] = None
        self.server: Optional[asyncio.AbstractServer] = None
        self.app = None
        self.port = 0
        self._ready = threading.Event()
        self._stop_event: Optional[asyncio.Event] = None
        self._thread = threading.Thread(target=self._run, daemon=True)

    def start(self) -> int:
        self._thread.start()
        assert self._ready.wait(timeout=5.0), "Ephemeral server failed to start"
        return self.port

    def _run(self) -> None:
        async def runner():
            self.loop = asyncio.get_running_loop()
            self._stop_event = asyncio.Event()
            self.app = DESKTOP.StandaloneQuDesktopServer(self.web_root, data_dir=self.data_dir)
            self.server = await asyncio.start_server(self.app.handle_client, "127.0.0.1", 0)
            self.port = self.server.sockets[0].getsockname()[1]
            self._ready.set()
            async with self.server:
                await self._stop_event.wait()

        asyncio.run(runner())

    def stop(self) -> None:
        if self.loop and self._stop_event:
            self.loop.call_soon_threadsafe(self._stop_event.set)
        self._thread.join(timeout=5.0)


class TestHttpAndStore(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory(prefix="sf_test_")
        self.tmp_root = Path(self._tmp.name)
        self.web_dir = self.tmp_root / "web"
        self.sibling_secret_dir = self.tmp_root / "web2"
        self.data_dir = self.tmp_root / "user_data"
        self.web_dir.mkdir(parents=True)
        self.sibling_secret_dir.mkdir(parents=True)
        (self.web_dir / "index.html").write_text("<html><body>SPA_INDEX</body></html>", encoding="utf-8")
        (self.sibling_secret_dir / "secret.txt").write_text("TOP_SECRET_DATA", encoding="utf-8")
        self.srv = EphemeralServer(self.web_dir, self.data_dir)
        self.port = self.srv.start()

    def tearDown(self) -> None:
        self.srv.stop()
        self._tmp.cleanup()

    def test_data_dir_isolation_and_info(self) -> None:
        st, hdrs, body = raw_http_request(self.port, "GET", "/api/data/info")
        self.assertEqual(st, 200)
        self.assertNotIn("access-control-allow-origin", hdrs)
        info = json.loads(body.decode("utf-8"))
        self.assertTrue(info["ok"])
        self.assertEqual(info["version"], "2.2.0")
        self.assertEqual(Path(info["dataDir"]).resolve(), self.data_dir.resolve())
        self.assertEqual(info["limits"]["jsonBytes"], 64 * 1024 * 1024)
        self.assertEqual(info["limits"]["blobBytes"], 256 * 1024 * 1024)
        self.assertEqual(info["counts"], {"library": 0, "telemetry": 0, "coaching": 0})
        # Verify default data dir resolution stays outside .app bundle
        default_dir = STORE_MOD.resolve_data_dir(None)
        self.assertNotIn(".app", str(default_dir))

    def test_unknown_api_and_traversal_and_no_cors(self) -> None:
        st, hdrs, body = raw_http_request(self.port, "GET", "/api/does/not/exist")
        self.assertEqual(st, 404)
        self.assertIn("application/json", hdrs.get("content-type", ""))
        self.assertNotIn("access-control-allow-origin", hdrs)
        parsed = json.loads(body.decode("utf-8"))
        self.assertFalse(parsed["ok"])
        self.assertNotIn(b"SPA_INDEX", body)

        # Sibling prefix traversal bug check: /../web2/secret.txt must NOT leak!
        st2, _, body2 = raw_http_request(self.port, "GET", "/../web2/secret.txt")
        self.assertEqual(st2, 404)
        self.assertNotIn(b"TOP_SECRET_DATA", body2)
        self.assertNotIn(b"SPA_INDEX", body2)

        # Percent-encoded traversal on static and API
        st3, _, body3 = raw_http_request(self.port, "GET", "/..%2Fweb2%2Fsecret.txt")
        self.assertEqual(st3, 404)
        self.assertNotIn(b"TOP_SECRET_DATA", body3)

        st4, hdrs4, body4 = raw_http_request(self.port, "GET", "/api/library/..%2F..%2Fetc%2Fpasswd")
        self.assertIn(st4, (400, 404))
        self.assertIn("application/json", hdrs4.get("content-type", ""))
        self.assertNotIn(b"SPA_INDEX", body4)

        # Invalid library ID rejected with 400
        st5, _, body5 = raw_http_request(self.port, "GET", "/api/library/bad!id$here")
        self.assertEqual(st5, 400)
        self.assertFalse(json.loads(body5.decode("utf-8"))["ok"])

        # Normal SPA route still falls back to index.html
        st6, _, body6 = raw_http_request(self.port, "GET", "/console")
        self.assertEqual(st6, 200)
        self.assertIn(b"SPA_INDEX", body6)

        # Wrong HTTP method on /api/health -> 405
        st7, hdrs7, _ = raw_http_request(self.port, "POST", "/api/health", b"{}")
        self.assertEqual(st7, 405)
        self.assertIn("allow", hdrs7)

    def test_oversized_content_length_413_before_read(self) -> None:
        # JSON cap (64 MiB): declare 70 MiB with ZERO body bytes -> immediate 413
        st_json, hdrs_j, body_j = raw_http_request(
            self.port,
            "POST",
            "/api/telemetry",
            body=b"",
            headers={"Content-Type": "application/json"},
            content_length_override=70 * 1024 * 1024,
            timeout=2.0,
        )
        self.assertEqual(st_json, 413)
        self.assertIn("application/json", hdrs_j.get("content-type", ""))
        self.assertFalse(json.loads(body_j.decode("utf-8"))["ok"])

        # Binary blob cap (256 MiB): declare 300 MiB with ZERO body bytes -> immediate 413
        st_bin, _, body_b = raw_http_request(
            self.port,
            "POST",
            "/api/library",
            body=b"",
            headers={"Content-Type": "audio/wav", "X-SF-Name": "Huge"},
            content_length_override=300 * 1024 * 1024,
            timeout=2.0,
        )
        self.assertEqual(st_bin, 413)
        self.assertFalse(json.loads(body_b.decode("utf-8"))["ok"])

    def test_library_crud_filter_wav_and_range(self) -> None:
        wav = make_test_wav(sample_rate=48000, channels=2, frames=24000, freq=220.0)
        wav_sha = hashlib.sha256(wav).hexdigest()

        # Upload WAV blob
        st, _, body = raw_http_request(
            self.port,
            "POST",
            "/api/library",
            body=wav,
            headers={
                "Content-Type": "audio/wav",
                "X-SF-Name": urllib.parse.quote("Warm Stereo Pad"),
                "X-SF-Kind": "sample",
                "X-SF-Category": "inst",
                "X-SF-Tags": "pad,stereo,analog",
            },
        )
        self.assertEqual(st, 201)
        item = json.loads(body.decode("utf-8"))["item"]
        item_id = item["id"]
        self.assertEqual(item["sampleRate"], 48000)
        self.assertEqual(item["channels"], 2)
        self.assertAlmostEqual(item["durationSec"], 0.5, places=3)
        self.assertEqual(item["sha256"], wav_sha)
        self.assertEqual(item["bytes"], len(wav))

        # Unsupported content type -> 415
        st_415, _, _ = raw_http_request(
            self.port,
            "POST",
            "/api/library",
            body=b"<html>hi</html>",
            headers={"Content-Type": "text/html"},
        )
        self.assertEqual(st_415, 415)

        # Create procedural JSON item + duplicate id -> 409
        proc = {
            "id": "proc_kick_01",
            "kind": "procedural",
            "name": "Punchy Kick",
            "category": "drums",
            "tags": ["kick", "punch"],
            "procedural": {"engine": "kick_synth", "params": {"pitchHz": 58}},
        }
        st_p, _, body_p = raw_http_request(
            self.port,
            "POST",
            "/api/library",
            body=json.dumps(proc).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st_p, 201)
        self.assertEqual(json.loads(body_p.decode("utf-8"))["item"]["id"], "proc_kick_01")

        st_dup, _, _ = raw_http_request(
            self.port,
            "POST",
            "/api/library",
            body=json.dumps(proc).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st_dup, 409)

        # Filter library
        st_f, _, body_f = raw_http_request(self.port, "GET", "/api/library?kind=sample&category=inst&q=warm")
        self.assertEqual(st_f, 200)
        items_f = json.loads(body_f.decode("utf-8"))["items"]
        self.assertEqual([x["id"] for x in items_f], [item_id])

        # PATCH metadata
        st_patch, _, body_patch = raw_http_request(
            self.port,
            "PATCH",
            f"/api/library/{item_id}",
            body=json.dumps({"name": "Renamed Pad", "gainDb": -3.5, "loop": {"enabled": True, "start": 0.1, "end": 0.4}}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st_patch, 200)
        patched = json.loads(body_patch.decode("utf-8"))["item"]
        self.assertEqual(patched["name"], "Renamed Pad")
        self.assertEqual(patched["gainDb"], -3.5)
        self.assertEqual(patched["loop"], {"enabled": True, "start": 0.1, "end": 0.4})

        # HEAD blob
        st_h, hdrs_h, body_h = raw_http_request(self.port, "HEAD", f"/api/library/{item_id}/blob")
        self.assertEqual(st_h, 200)
        self.assertEqual(body_h, b"")
        self.assertEqual(int(hdrs_h["content-length"]), len(wav))
        self.assertEqual(hdrs_h["etag"], f'"{wav_sha}"')
        self.assertEqual(hdrs_h["accept-ranges"], "bytes")

        # GET full blob
        st_g, hdrs_g, body_g = raw_http_request(self.port, "GET", f"/api/library/{item_id}/blob")
        self.assertEqual(st_g, 200)
        self.assertEqual(body_g, wav)
        self.assertEqual(hdrs_g["etag"], f'"{wav_sha}"')

        # Range 206 (explicit, open-ended, suffix, clamped)
        st_r1, hdrs_r1, body_r1 = raw_http_request(self.port, "GET", f"/api/library/{item_id}/blob", headers={"Range": "bytes=0-15"})
        self.assertEqual(st_r1, 206)
        self.assertEqual(body_r1, wav[0:16])
        self.assertEqual(hdrs_r1["content-range"], f"bytes 0-15/{len(wav)}")

        st_r2, hdrs_r2, body_r2 = raw_http_request(self.port, "GET", f"/api/library/{item_id}/blob", headers={"Range": "bytes=-32"})
        self.assertEqual(st_r2, 206)
        self.assertEqual(body_r2, wav[-32:])
        self.assertEqual(hdrs_r2["content-range"], f"bytes {len(wav) - 32}-{len(wav) - 1}/{len(wav)}")

        st_r3, hdrs_r3, body_r3 = raw_http_request(self.port, "GET", f"/api/library/{item_id}/blob", headers={"Range": f"bytes={len(wav) - 10}-9999999"})
        self.assertEqual(st_r3, 206)
        self.assertEqual(body_r3, wav[-10:])
        self.assertEqual(hdrs_r3["content-range"], f"bytes {len(wav) - 10}-{len(wav) - 1}/{len(wav)}")

        # Invalid Range -> 416
        for bad_range in (f"bytes={len(wav)}-", "bytes=50-10", "bytes=-0", "bytes=abc-def"):
            st_416, hdrs_416, _ = raw_http_request(self.port, "GET", f"/api/library/{item_id}/blob", headers={"Range": bad_range})
            self.assertEqual(st_416, 416, f"Expected 416 for {bad_range}")
            self.assertEqual(hdrs_416["content-range"], f"bytes */{len(wav)}")

        # Delete item
        st_del, _, _ = raw_http_request(self.port, "DELETE", f"/api/library/{item_id}")
        self.assertEqual(st_del, 200)
        st_missing, _, _ = raw_http_request(self.port, "GET", f"/api/library/{item_id}")
        self.assertEqual(st_missing, 404)

    def test_multisample_zone_and_zip_roundtrip_and_zip_slip(self) -> None:
        # Create instrument
        st, _, body = raw_http_request(
            self.port,
            "POST",
            "/api/library",
            body=json.dumps({"id": "inst_keys_01", "kind": "instrument", "name": "Studio Keys", "category": "inst"}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st, 201)

        wav_c4 = make_test_wav(sample_rate=44100, channels=1, frames=4410, freq=261.63)
        # Reject noteLo > noteHi
        st_bad, _, _ = raw_http_request(
            self.port,
            "POST",
            "/api/library/inst_keys_01/zone",
            body=wav_c4,
            headers={"Content-Type": "audio/wav", "X-SF-Root-Note": "60", "X-SF-Note-Lo": "72", "X-SF-Note-Hi": "48"},
        )
        self.assertEqual(st_bad, 400)

        # Upload valid zone
        st_z, _, body_z = raw_http_request(
            self.port,
            "POST",
            "/api/library/inst_keys_01/zone",
            body=wav_c4,
            headers={"Content-Type": "audio/wav", "X-SF-Root-Note": "60", "X-SF-Note-Lo": "48", "X-SF-Note-Hi": "72"},
        )
        self.assertEqual(st_z, 201)
        zone = json.loads(body_z.decode("utf-8"))["zone"]
        zid = zone["id"]
        self.assertEqual(zone["sampleRate"], 44100)
        self.assertEqual(zone["rootNote"], 60)

        # Fetch zone blob with Range
        st_zb, hdrs_zb, body_zb = raw_http_request(
            self.port,
            "GET",
            f"/api/library/inst_keys_01/zone/{zid}/blob",
            headers={"Range": "bytes=0-43"},
        )
        self.assertEqual(st_zb, 206)
        self.assertEqual(body_zb, wav_c4[:44])
        self.assertEqual(hdrs_zb["content-range"], f"bytes 0-43/{len(wav_c4)}")

        # Export ZIP
        st_exp, hdrs_exp, zbytes = raw_http_request(self.port, "GET", "/api/library/export")
        self.assertEqual(st_exp, 200)
        self.assertEqual(hdrs_exp["content-type"], "application/zip")

        # Import into fresh isolated server
        with tempfile.TemporaryDirectory(prefix="sf_imp_") as imp_tmp:
            srv2 = EphemeralServer(self.web_dir, Path(imp_tmp) / "data")
            port2 = srv2.start()
            try:
                st_imp, _, body_imp = raw_http_request(
                    port2,
                    "POST",
                    "/api/library/import",
                    body=zbytes,
                    headers={"Content-Type": "application/zip"},
                )
                self.assertEqual(st_imp, 200)
                self.assertEqual(json.loads(body_imp.decode("utf-8"))["imported"], 1)

                st_chk, _, body_chk = raw_http_request(port2, "GET", f"/api/library/inst_keys_01/zone/{zid}/blob")
                self.assertEqual(st_chk, 200)
                self.assertEqual(body_chk, wav_c4)
            finally:
                srv2.stop()

        # Zip-slip attack payloads must be rejected with 400 and leave no escaped files
        evil_members = ["../escaped.txt", "/tmp/abs_evil.txt", "blobs\\win_evil.txt"]
        for evil_name in evil_members:
            zbuf = io.BytesIO()
            with zipfile.ZipFile(zbuf, "w") as zf:
                zf.writestr("manifest.json", json.dumps({"schema": "sonicforge.library/1", "items": []}))
                zf.writestr(evil_name, b"pwned")
            st_e, _, _ = raw_http_request(
                self.port,
                "POST",
                "/api/library/import",
                body=zbuf.getvalue(),
                headers={"Content-Type": "application/zip"},
            )
            self.assertEqual(st_e, 400, f"Expected 400 for zip-slip entry {evil_name}")

        # Symlink inside ZIP rejected
        sbuf = io.BytesIO()
        with zipfile.ZipFile(sbuf, "w") as zf:
            zf.writestr("manifest.json", json.dumps({"schema": "sonicforge.library/1", "items": []}))
            zi = zipfile.ZipInfo("blobs/link.wav")
            zi.create_system = 3
            zi.external_attr = (stat.S_IFLNK | 0o777) << 16
            zf.writestr(zi, b"/etc/passwd")
        st_sym, _, _ = raw_http_request(
            self.port,
            "POST",
            "/api/library/import",
            body=sbuf.getvalue(),
            headers={"Content-Type": "application/zip"},
        )
        self.assertEqual(st_sym, 400)

    def test_telemetry_crud_import_export_share_and_xss(self) -> None:
        xss_name = '<script>alert("xss")</script> & "=SUM(1,1)"'
        run = make_sample_telemetry("run_xss_01", name=xss_name)
        run["score"]["tips"].append('</script><img src=x onerror="alert(2)">')
        run["score"]["incidents"].append({
            "t": 15000,
            "kind": "<b>bad</b>",
            "severity": "critical",
            "detail": '<svg onload="alert(3)">boom</svg>',
        })
        run["samples"]["rows"].append([15000, -18.5, -18.0, -14.2, 5.0, 96.0, 0.72, "=CMD|' /C calc'!A0"])

        # Reject invalid schema
        bad_run = dict(run)
        bad_run["schema"] = "wrong/99"
        st_bad, _, _ = raw_http_request(
            self.port,
            "POST",
            "/api/telemetry",
            body=json.dumps(bad_run).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st_bad, 400)

        # Save run
        st_save, _, body_save = raw_http_request(
            self.port,
            "POST",
            "/api/telemetry",
            body=json.dumps(run).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st_save, 201)
        saved = json.loads(body_save.decode("utf-8"))
        self.assertEqual(saved["id"], "run_xss_01")
        self.assertEqual(saved["summary"]["score"]["grade"], "B")

        # Duplicate -> 409
        st_dup, _, _ = raw_http_request(
            self.port,
            "POST",
            "/api/telemetry",
            body=json.dumps(run).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st_dup, 409)

        # Import second run
        run2 = make_sample_telemetry("run_imp_02", name="Imported Show")
        st_imp, _, body_imp = raw_http_request(
            self.port,
            "POST",
            "/api/telemetry/import",
            body=json.dumps({"runs": [run2]}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st_imp, 201)
        self.assertEqual(json.loads(body_imp.decode("utf-8"))["imported"], 1)

        # List & get
        st_list, _, body_list = raw_http_request(self.port, "GET", "/api/telemetry")
        self.assertEqual(st_list, 200)
        ids = [r["id"] for r in json.loads(body_list.decode("utf-8"))["runs"]]
        self.assertIn("run_xss_01", ids)
        self.assertIn("run_imp_02", ids)

        # Exports: json, csv, html, and invalid format
        st_ej, hdrs_ej, body_ej = raw_http_request(self.port, "GET", "/api/telemetry/run_xss_01/export?format=json")
        self.assertEqual(st_ej, 200)
        self.assertIn("application/json", hdrs_ej["content-type"])
        self.assertEqual(json.loads(body_ej.decode("utf-8"))["name"], xss_name)

        st_ec, hdrs_ec, body_ec = raw_http_request(self.port, "GET", "/api/telemetry/run_xss_01/export?format=csv")
        self.assertEqual(st_ec, 200)
        self.assertIn("text/csv", hdrs_ec["content-type"])
        rows = list(csv.reader(io.StringIO(body_ec.decode("utf-8"))))
        self.assertEqual(rows[0][0], "t")
        # Numeric negative value preserved as -18.5; formula cell neutralized with leading quote
        self.assertEqual(rows[4][1], "-18.5")
        self.assertTrue(rows[4][7].startswith("'="))

        st_eh, hdrs_eh, body_eh = raw_http_request(self.port, "GET", "/api/telemetry/run_xss_01/export?format=html")
        self.assertEqual(st_eh, 200)
        self.assertIn("text/html", hdrs_eh["content-type"])
        self.assertIn("content-security-policy", hdrs_eh)

        st_ebad, _, _ = raw_http_request(self.port, "GET", "/api/telemetry/run_xss_01/export?format=xml")
        self.assertEqual(st_ebad, 400)

        # Create share token & verify HTML report XSS safety and offline guarantee
        st_sh, _, body_sh = raw_http_request(self.port, "POST", "/api/telemetry/run_xss_01/share")
        self.assertEqual(st_sh, 200)
        sh = json.loads(body_sh.decode("utf-8"))
        token = sh["token"]
        self.assertEqual(sh["url"], f"/share/{token}")

        st_rep, hdrs_rep, body_rep = raw_http_request(self.port, "GET", sh["url"])
        self.assertEqual(st_rep, 200)
        self.assertIn("text/html", hdrs_rep["content-type"])
        self.assertIn("default-src 'none'", hdrs_rep.get("content-security-policy", ""))
        rep_text = body_rep.decode("utf-8")

        # Raw XSS payloads must NOT appear unescaped anywhere!
        self.assertNotIn('<script>alert("xss")</script>', rep_text)
        self.assertNotIn('</script><img src=x onerror="alert(2)">', rep_text)
        self.assertNotIn('<svg onload="alert(3)">', rep_text)
        self.assertIn("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;", rep_text)
        self.assertIn("<svg class=\"sf-chart\"", rep_text)
        self.assertIn("Download JSON", rep_text)
        # Ensure embedded JSON script tag is valid JSON and round-trips exact original string
        m = re.search(r'<script type="application/json" id="sf-run-data">(.*?)</script>', rep_text, re.DOTALL)
        self.assertIsNotNone(m)
        embedded_obj = json.loads(m.group(1))
        self.assertEqual(embedded_obj["name"], xss_name)
        # No external URLs (offline report)
        self.assertNotRegex(rep_text, r"https?://")

        # Revoke share token -> /share/<token> returns 404 (NOT SPA index!)
        st_rev, _, _ = raw_http_request(self.port, "DELETE", "/api/telemetry/run_xss_01/share")
        self.assertEqual(st_rev, 200)
        st_404, _, body_404 = raw_http_request(self.port, "GET", sh["url"])
        self.assertEqual(st_404, 404)
        self.assertNotIn(b"SPA_INDEX", body_404)

        # Delete run
        st_del, _, _ = raw_http_request(self.port, "DELETE", "/api/telemetry/run_xss_01")
        self.assertEqual(st_del, 200)
        st_gone, _, _ = raw_http_request(self.port, "GET", "/api/telemetry/run_xss_01")
        self.assertEqual(st_gone, 404)

    def test_coaching_profile_and_sessions(self) -> None:
        st0, _, b0 = raw_http_request(self.port, "GET", "/api/coaching/profile")
        self.assertEqual(st0, 200)
        prof0 = json.loads(b0.decode("utf-8"))["profile"]
        self.assertEqual(prof0["xp"], 0)
        self.assertEqual(prof0["level"], 1)

        # Negative XP rejected
        st_bad, _, _ = raw_http_request(
            self.port,
            "PUT",
            "/api/coaching/profile",
            body=json.dumps({"xp": -10}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st_bad, 400)

        update = {
            "xp": 450,
            "level": 3,
            "streak": 5,
            "mastery": {"eq_freq": 78, "sweep": 64},
            "missCounts": {"250": 3, "2500": 1},
            "settings": {"difficulty": "pro"},
        }
        st_put, _, b_put = raw_http_request(
            self.port,
            "PUT",
            "/api/coaching/profile",
            body=json.dumps(update).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st_put, 200)
        prof1 = json.loads(b_put.decode("utf-8"))["profile"]
        self.assertEqual(prof1["xp"], 450)
        self.assertEqual(prof1["mastery"]["eq_freq"], 78)

        # Sessions
        for i in range(3):
            st_s, _, b_s = raw_http_request(
                self.port,
                "POST",
                "/api/coaching/sessions",
                body=json.dumps({"mode": "eq_freq", "score": 70 + i * 10}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            self.assertEqual(st_s, 201)
            self.assertIn("id", json.loads(b_s.decode("utf-8"))["session"])

        st_l, _, b_l = raw_http_request(self.port, "GET", "/api/coaching/sessions?limit=2")
        self.assertEqual(st_l, 200)
        sessions = json.loads(b_l.decode("utf-8"))["sessions"]
        self.assertEqual(len(sessions), 2)
        self.assertEqual(sessions[0]["score"], 90)

        # Data info counts reflect stored items
        _, _, info_b = raw_http_request(self.port, "GET", "/api/data/info")
        self.assertEqual(json.loads(info_b.decode("utf-8"))["counts"]["coaching"], 3)

    def test_ws_fragmentation_and_size_cap(self) -> None:
        # 1. Direct unit test of ws_read_frame continuation assembly and >16 MiB cap
        async def check_direct():
            reader = asyncio.StreamReader()
            p1 = b'{"cmd":"set_'
            p2 = b'config","midi'
            p3 = b'Channel":2}'
            reader.feed_data(ws_client_mask_frame(p1, opcode=0x1, fin=False))
            reader.feed_data(ws_client_mask_frame(p2, opcode=0x0, fin=False))
            reader.feed_data(ws_client_mask_frame(p3, opcode=0x0, fin=True))
            reader.feed_eof()
            res = await DESKTOP.ws_read_frame(reader)
            self.assertEqual(res, (0x1, p1 + p2 + p3))

            # Oversized header (>16 MiB) rejected before reading payload bytes
            bad_reader = asyncio.StreamReader()
            hdr = bytearray([0x81, 0x80 | 127])
            hdr.extend(struct.pack("!Q", 20 * 1024 * 1024))
            bad_reader.feed_data(bytes(hdr))
            bad_reader.feed_eof()
            with self.assertRaises(ValueError):
                await DESKTOP.ws_read_frame(bad_reader)

        asyncio.run(check_direct())

        # 2. Live /ws/qu socket test with fragmented message + interleaved Ping
        key = base64.b64encode(os.urandom(16)).decode("ascii")
        expected_accept = base64.b64encode(hashlib.sha1((key + DESKTOP.WS_GUID).encode("utf-8")).digest()).decode("ascii")
        with socket.create_connection(("127.0.0.1", self.port), timeout=5.0) as sock:
            sock.settimeout(5.0)
            req = (
                f"GET /ws/qu HTTP/1.1\r\n"
                f"Host: 127.0.0.1:{self.port}\r\n"
                f"Upgrade: websocket\r\n"
                f"Connection: Upgrade\r\n"
                f"Sec-WebSocket-Key: {key}\r\n"
                f"Sec-WebSocket-Version: 13\r\n\r\n"
            ).encode("ascii")
            sock.sendall(req)
            resp = b""
            while b"\r\n\r\n" not in resp:
                resp += sock.recv(4096)
            hdr_part, leftover = resp.split(b"\r\n\r\n", 1)
            self.assertIn(b"101 Switching Protocols", hdr_part)
            self.assertIn(expected_accept.encode("ascii"), hdr_part)
            ws_buf = bytearray(leftover)

            def read_exact_buf(n: int) -> bytes:
                while len(ws_buf) < n:
                    part = sock.recv(4096)
                    if not part:
                        raise EOFError("WS socket closed")
                    ws_buf.extend(part)
                out = bytes(ws_buf[:n])
                del ws_buf[:n]
                return out

            def read_ws() -> Tuple[int, bytes]:
                b1, b2 = read_exact_buf(2)
                opcode = b1 & 0x0F
                length = b2 & 0x7F
                if length == 126:
                    length = struct.unpack("!H", read_exact_buf(2))[0]
                elif length == 127:
                    length = struct.unpack("!Q", read_exact_buf(8))[0]
                return opcode, read_exact_buf(length)

            # Read hello
            op, hello_bytes = read_ws()
            self.assertEqual(op, 0x1)
            self.assertEqual(json.loads(hello_bytes.decode("utf-8"))["type"], "hello")

            # Send fragmented set_config with an interleaved Ping frame
            msg = json.dumps({"cmd": "set_config", "midiChannel": 5}).encode("utf-8")
            mid = len(msg) // 2
            sock.sendall(ws_client_mask_frame(msg[:mid], opcode=0x1, fin=False))
            sock.sendall(ws_client_mask_frame(b"ping!", opcode=0x9, fin=True))
            sock.sendall(ws_client_mask_frame(msg[mid:], opcode=0x0, fin=True))

            got_pong = False
            got_status = False
            for _ in range(5):
                op, data = read_ws()
                if op == 0xA and data == b"ping!":
                    got_pong = True
                elif op == 0x1:
                    pkt = json.loads(data.decode("utf-8"))
                    if pkt.get("type") == "status" and pkt["config"]["midiChannel"] == 5:
                        got_status = True
                if got_pong and got_status:
                    break
            self.assertTrue(got_pong, "Expected Pong for interleaved Ping during fragmentation")
            self.assertTrue(got_status, "Expected assembled fragmented set_config status update")

            # Send oversized frame length header -> server sends close code 1009
            over_hdr = bytearray([0x81, 0x80 | 127])
            over_hdr.extend(struct.pack("!Q", 17 * 1024 * 1024))
            sock.sendall(bytes(over_hdr))
            close_op, close_data = read_ws()
            self.assertEqual(close_op, 0x8)
            self.assertEqual(struct.unpack("!H", close_data[:2])[0], 1009)


if __name__ == "__main__":
    unittest.main()
