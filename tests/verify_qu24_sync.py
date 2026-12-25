#!/usr/bin/env python3
"""End-to-end hardware wire integration test suite for SonicForge Qu Studio.

Uses ONLY Python stdlib (includes a minimal RFC-6455 WebSocket client).
Spawns the independent Qu24HardwareEmulator (MIDI Channel 4 = 0x03) on ephemeral ports
and verifies:
  1. HTTP health & standalone download bundle integrity (.zip, .tar.gz, .py) + UDP Qu Find
  2. All-Call SysEx (7F 10 01 F7) handshake, auto MIDI channel lock-on (0x03), identity, dump & names
  3. Mixer -> App (RX): fragmented Running Status + latched NRPN + interleaved 0xFE across all params & meters
  4. App -> Mixer (TX): event-based & raw qu_tx across all controls, 0 dB === 0x62, dSNAKE, SysEx 0x03, 0 violations
  5. push_mix_snapshot with 0 violations
  6. Fault recovery: emulator drops TCP socket -> auto-reconnect & re-sync
  7. CLI bridge parity (allen_heath_qu_bridge_v2.py) against Ch 4 emulator with 0 violations
  8. Single-client TCP 51325 contention detection & warning
"""

from __future__ import annotations

import asyncio
import base64
import copy
import hashlib
import importlib.util
import io
import json
import os
import socket
import struct
import subprocess
import sys
import tarfile
import time
import urllib.request
import zipfile
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent
DESKTOP_SCRIPT = REPO_ROOT / "SonicForge Qu Studio.app" / "Contents" / "Resources" / "sonicforge_qu_desktop.py"
WEB_ROOT = REPO_ROOT / "SonicForge Qu Studio.app" / "Contents" / "Resources" / "web"
BRIDGE_SCRIPT = REPO_ROOT / "allen_heath_qu_bridge_v2.py"

sys.path.insert(0, str(SCRIPT_DIR))
from qu24_tcp_hardware_emulator import (  # noqa: E402
    FADER_ZERO_DB_VA,
    MAIN_LR_BYTE,
    NRPN_COMP_ATTACK,
    NRPN_COMP_IN,
    NRPN_COMP_KNEE,
    NRPN_COMP_MAKEUP,
    NRPN_COMP_RATIO,
    NRPN_COMP_RELEASE,
    NRPN_COMP_THRESH,
    NRPN_COMP_TYPE,
    NRPN_DSNAKE_48V,
    NRPN_DSNAKE_GAIN,
    NRPN_DSNAKE_PAD,
    NRPN_FADER,
    NRPN_GATE_ATTACK,
    NRPN_GATE_DEPTH,
    NRPN_GATE_HOLD,
    NRPN_GATE_IN,
    NRPN_GATE_RELEASE,
    NRPN_GATE_THRESH,
    NRPN_GEQ_GAIN,
    NRPN_GEQ_IN,
    NRPN_HPF_FREQ,
    NRPN_HPF_IN,
    NRPN_LR_ASSIGN,
    NRPN_MIX_ASSIGN,
    NRPN_MIX_PRE_POST,
    NRPN_PAFL,
    NRPN_PAN,
    NRPN_PEQ_HF_FREQ,
    NRPN_PEQ_HF_GAIN,
    NRPN_PEQ_HF_TYPE,
    NRPN_PEQ_HF_WIDTH,
    NRPN_PEQ_HM_FREQ,
    NRPN_PEQ_HM_GAIN,
    NRPN_PEQ_HM_WIDTH,
    NRPN_PEQ_IN,
    NRPN_PEQ_LF_FREQ,
    NRPN_PEQ_LF_GAIN,
    NRPN_PEQ_LF_TYPE,
    NRPN_PEQ_LF_WIDTH,
    NRPN_PEQ_LM_FREQ,
    NRPN_PEQ_LM_GAIN,
    NRPN_PEQ_LM_WIDTH,
    NRPN_PHANTOM_48V,
    NRPN_POLARITY,
    NRPN_PREAMP_GAIN,
    NRPN_SEND_LEVEL,
    Qu24HardwareEmulator,
)


def pick_free_port(host: str = "127.0.0.1") -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind((host, 0))
        return int(s.getsockname()[1])


def pick_free_udp_port(host: str = "127.0.0.1") -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.bind((host, 0))
        return int(s.getsockname()[1])


async def wait_until(
    predicate: Callable[[], bool],
    timeout: float = 4.0,
    interval: float = 0.02,
    desc: str = "condition",
) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return
        await asyncio.sleep(interval)
    raise AssertionError(f"Timed out after {timeout:.1f}s waiting for: {desc}")


class MinimalWsClient:
    """Zero-dependency RFC-6455 asyncio WebSocket client for JSON text frames."""

    def __init__(self, host: str, port: int, path: str = "/ws/qu") -> None:
        self.host = host
        self.port = port
        self.path = path
        self.reader: Optional[asyncio.StreamReader] = None
        self.writer: Optional[asyncio.StreamWriter] = None
        self.messages: List[Dict[str, Any]] = []
        self._rx_task: Optional[asyncio.Task[None]] = None
        self._new_msg = asyncio.Event()
        self._closed = False

    async def connect(self, timeout: float = 5.0) -> None:
        self.reader, self.writer = await asyncio.wait_for(
            asyncio.open_connection(self.host, self.port), timeout=timeout
        )
        key = base64.b64encode(os.urandom(16)).decode("ascii")
        expected = base64.b64encode(
            hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode("ascii")).digest()
        ).decode("ascii")
        req = (
            f"GET {self.path} HTTP/1.1\r\n"
            f"Host: {self.host}:{self.port}\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            "Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.writer.write(req.encode("ascii"))
        await self.writer.drain()
        header_bytes = await asyncio.wait_for(self.reader.readuntil(b"\r\n\r\n"), timeout=timeout)
        header_text = header_bytes.decode("latin-1")
        first_line = header_text.split("\r\n", 1)[0]
        if "101" not in first_line:
            raise RuntimeError(f"WebSocket upgrade failed: {first_line!r}")
        if expected.lower() not in header_text.lower():
            raise RuntimeError("WebSocket Sec-WebSocket-Accept mismatch")
        self._rx_task = asyncio.create_task(self._read_loop())

    async def _send_frame(self, opcode: int, payload: bytes) -> None:
        if self.writer is None or self.writer.is_closing():
            raise RuntimeError("WebSocket not connected")
        mask = os.urandom(4)
        header = bytearray([0x80 | (opcode & 0x0F)])
        length = len(payload)
        if length < 126:
            header.append(0x80 | length)
        elif length < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack(">H", length))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack(">Q", length))
        masked = bytes(b ^ mask[i & 3] for i, b in enumerate(payload))
        self.writer.write(bytes(header) + mask + masked)
        await self.writer.drain()

    async def send_json(self, obj: Dict[str, Any]) -> None:
        await self._send_frame(0x01, json.dumps(obj).encode("utf-8"))

    async def _read_loop(self) -> None:
        assert self.reader is not None
        frag_buf = bytearray()
        frag_opcode = 0
        try:
            while not self._closed:
                hdr = await self.reader.readexactly(2)
                fin = bool(hdr[0] & 0x80)
                opcode = hdr[0] & 0x0F
                masked = bool(hdr[1] & 0x80)
                length = hdr[1] & 0x7F
                if length == 126:
                    length = struct.unpack(">H", await self.reader.readexactly(2))[0]
                elif length == 127:
                    length = struct.unpack(">Q", await self.reader.readexactly(8))[0]
                mask = await self.reader.readexactly(4) if masked else b""
                payload = await self.reader.readexactly(length) if length else b""
                if masked:
                    payload = bytes(b ^ mask[i & 3] for i, b in enumerate(payload))

                if opcode == 0x08:  # Close
                    self._closed = True
                    break
                if opcode == 0x09:  # Ping -> Pong
                    await self._send_frame(0x0A, payload)
                    continue
                if opcode == 0x0A:  # Pong
                    continue
                if opcode == 0x00:
                    frag_buf.extend(payload)
                    if fin and frag_opcode == 0x01:
                        self._record_text(bytes(frag_buf))
                        frag_buf.clear()
                        frag_opcode = 0
                    continue
                if opcode == 0x01:
                    if fin:
                        self._record_text(payload)
                    else:
                        frag_opcode = 0x01
                        frag_buf = bytearray(payload)
        except (asyncio.IncompleteReadError, ConnectionResetError, OSError, asyncio.CancelledError):
            self._closed = True
        finally:
            self._new_msg.set()

    def _record_text(self, payload: bytes) -> None:
        try:
            msg = json.loads(payload.decode("utf-8"))
        except Exception:
            return
        self.messages.append(msg)
        self._new_msg.set()

    def iter_events(self, start_idx: int = 0) -> List[Dict[str, Any]]:
        """Flatten qu_rx and qu_rx_batch messages from start_idx onward into event dicts."""
        events: List[Dict[str, Any]] = []
        for msg in self.messages[start_idx:]:
            mtype = msg.get("type")
            if mtype == "qu_rx" and isinstance(msg.get("event"), dict):
                events.append(msg["event"])
            elif mtype == "qu_rx_batch":
                batch = msg.get("frames") or msg.get("events") or msg.get("items") or []
                for item in batch:
                    if isinstance(item, dict) and isinstance(item.get("event"), dict):
                        events.append(item["event"])
                    elif isinstance(item, dict):
                        events.append(item)
        return events

    def clear_messages(self) -> None:
        self.messages.clear()

    async def wait_for_msg(
        self,
        predicate: Callable[[Dict[str, Any]], bool],
        start_idx: int = 0,
        timeout: float = 4.0,
        desc: str = "WS message",
    ) -> Dict[str, Any]:
        deadline = time.monotonic() + timeout
        idx = start_idx
        while time.monotonic() < deadline:
            while idx < len(self.messages):
                msg = self.messages[idx]
                idx += 1
                if predicate(msg):
                    return msg
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                break
            self._new_msg.clear()
            if idx < len(self.messages):
                continue
            try:
                await asyncio.wait_for(self._new_msg.wait(), timeout=min(0.15, remaining))
            except asyncio.TimeoutError:
                pass
        raise AssertionError(f"Timed out waiting for {desc} (seen {len(self.messages)} msgs)")

    async def wait_for_event(
        self,
        predicate: Callable[[Dict[str, Any]], bool],
        start_idx: int = 0,
        timeout: float = 4.0,
        desc: str = "WS qu_rx event",
    ) -> Dict[str, Any]:
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            for ev in self.iter_events(start_idx):
                if predicate(ev):
                    return ev
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                break
            self._new_msg.clear()
            try:
                await asyncio.wait_for(self._new_msg.wait(), timeout=min(0.15, remaining))
            except asyncio.TimeoutError:
                pass
        raise AssertionError(f"Timed out waiting for {desc} (flattened {len(self.iter_events(start_idx))} events)")

    async def close(self) -> None:
        self._closed = True
        if self.writer is not None and not self.writer.is_closing():
            try:
                await self._send_frame(0x08, b"")
            except Exception:
                pass
            try:
                self.writer.close()
                await self.writer.wait_closed()
            except Exception:
                pass
        if self._rx_task is not None:
            self._rx_task.cancel()
            try:
                await self._rx_task
            except (asyncio.CancelledError, Exception):
                pass
            self._rx_task = None


def load_desktop_module():
    spec = importlib.util.spec_from_file_location("sonicforge_qu_desktop_under_test", str(DESKTOP_SCRIPT))
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Could not load {DESKTOP_SCRIPT}")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


def http_get_bytes(url: str, timeout: float = 5.0) -> Tuple[int, Dict[str, str], bytes]:
    with urllib.request.urlopen(url, timeout=timeout) as resp:
        headers = {k.lower(): v for k, v in resp.headers.items()}
        return int(resp.status), headers, resp.read()


def udp_qu_find(host: str, port: int, timeout: float = 1.5) -> bytes:
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.settimeout(timeout)
        s.sendto(b"Qu Find", (host, port))
        data, _ = s.recvfrom(256)
        return data


def _extract_status_config(msg: Dict[str, Any]) -> Dict[str, Any]:
    if isinstance(msg.get("config"), dict):
        return msg["config"]
    return msg


def _is_connected_status(msg: Dict[str, Any]) -> bool:
    if msg.get("type") not in ("status", "hello"):
        return False
    cfg = _extract_status_config(msg)
    return bool(msg.get("tcpConnected") or msg.get("connected") or cfg.get("connectionState") == "connected")


async def run_http_and_udp_tests(base_url: str, udp_port: int) -> None:
    # /api/health
    status, _, body = await asyncio.to_thread(http_get_bytes, f"{base_url}/api/health")
    assert status == 200, f"/api/health returned {status}"
    health = json.loads(body.decode("utf-8"))
    assert health.get("ok", True) is not False, f"unexpected health payload: {health}"

    # /api/download-standalone (.zip + executable 0755 bits)
    status, _, zbytes = await asyncio.to_thread(http_get_bytes, f"{base_url}/api/download-standalone")
    assert status == 200, f"/api/download-standalone returned {status}"
    assert zbytes[:4] == b"PK\x03\x04", "ZIP magic header missing"
    with zipfile.ZipFile(io.BytesIO(zbytes), "r") as zf:
        names = zf.namelist()
        assert any("SonicForge Qu Studio.app/" in n for n in names), "ZIP missing SonicForge Qu Studio.app/"
        assert any(n.endswith("allen_heath_qu_bridge_v2.py") for n in names), "ZIP missing bridge script"
        exec_hits = []
        for zi in zf.infolist():
            mode = (zi.external_attr >> 16) & 0o777
            if zi.filename.endswith((".command", ".sh", "Contents/MacOS/SonicForgeQuStudio", "sonicforge_qu_desktop.py")):
                assert (mode & 0o111) != 0, f"ZIP entry {zi.filename} not executable (mode={oct(mode)})"
                exec_hits.append(zi.filename)
        assert exec_hits, "ZIP contained no expected executable entries"

    # /api/download-standalone-tgz (.tar.gz + executable 0755 bits)
    status, _, tbytes = await asyncio.to_thread(http_get_bytes, f"{base_url}/api/download-standalone-tgz")
    assert status == 200, f"/api/download-standalone-tgz returned {status}"
    assert tbytes[:2] == b"\x1f\x8b", "gzip magic header missing"
    with tarfile.open(fileobj=io.BytesIO(tbytes), mode="r:gz") as tf:
        members = tf.getmembers()
        assert any("SonicForge Qu Studio.app/" in m.name for m in members), "TGZ missing SonicForge Qu Studio.app/"
        for m in members:
            if m.isfile() and m.name.endswith((".command", ".sh", "Contents/MacOS/SonicForgeQuStudio")):
                assert (m.mode & 0o111) != 0, f"TGZ member {m.name} not executable (mode={oct(m.mode)})"

    # /api/download-python-bridge
    status, _, pbytes = await asyncio.to_thread(http_get_bytes, f"{base_url}/api/download-python-bridge")
    assert status == 200, f"/api/download-python-bridge returned {status}"
    assert pbytes.startswith(b"#!"), "python bridge download missing shebang"
    compile(pbytes.decode("utf-8"), "allen_heath_qu_bridge_v2.py", "exec")

    # UDP Qu Find probe
    reply = await asyncio.to_thread(udp_qu_find, "127.0.0.1", udp_port)
    assert reply == b"Qu-24", f"UDP Qu Find returned {reply!r}, expected b'Qu-24'"

    print("PASS [1/8] HTTP /api/health, .zip/.tar.gz/.py downloads (0755 exec bits), & UDP Qu Find")


async def run_handshake_test(ws: MinimalWsClient, emu: Qu24HardwareEmulator, app: Any) -> None:
    hello = await ws.wait_for_msg(lambda m: m.get("type") == "hello", timeout=4.0, desc="hello")
    assert hello.get("type") == "hello"

    # Intentionally start on MIDI Channel 1 (0) while emulator is on MIDI Channel 4 (3)
    await ws.send_json({
        "cmd": "set_config",
        "config": {
            "mode": "physical",
            "quIp": "127.0.0.1",
            "quPort": emu.port,
            "family": "classic",
            "midiChannel": 0,
            "autoMidiChannel": True,
            "autoReconnect": True,
            "rxOmni": True,
            "liveMeters": False,
        },
    })
    await ws.send_json({"cmd": "connect_physical"})

    def locked_status(m: Dict[str, Any]) -> bool:
        if not _is_connected_status(m):
            return False
        cfg = _extract_status_config(m)
        return (
            cfg.get("midiChannel") == 3
            and cfg.get("detectedModel") == "Qu-24"
            and str(cfg.get("firmwareVersion")) == "1.9"
        )

    await ws.wait_for_msg(locked_status, timeout=6.0, desc="Ch 4 auto-lock status (Qu-24 V1.9)")
    assert app.config["midiChannel"] == 3, f"expected locked midiChannel=3, got {app.config['midiChannel']}"
    assert emu.state_dump_count >= 1, "emulator did not receive SysEx 0x10 state dump request"
    assert any(
        len(s) >= 12 and s[8] == 0x7F and s[9] == 0x10 and s[10] == 0x01 for s in emu.rx_sysex
    ), "emulator did not see All-Call 7F 10 01 F7"

    # Wait for end sync (0x14) and scribble names
    await ws.wait_for_msg(
        lambda m: (m.get("type") == "sync_progress" and m.get("done") is True)
        or (m.get("type") == "qu_rx" and (m.get("event") or {}).get("control") == "sysex_sync_complete"),
        timeout=6.0,
        desc="sync_progress done (0x14)",
    )
    await ws.wait_for_event(
        lambda e: e.get("control") == "channel_name" and e.get("ch") == 0 and e.get("name") == "Kick",
        timeout=5.0,
        desc="CH1 name Kick",
    )
    await ws.wait_for_event(
        lambda e: e.get("control") == "channel_name" and e.get("ch") == 3 and e.get("name") == "LeadVx",
        timeout=5.0,
        desc="CH4 name LeadVx",
    )
    await ws.wait_for_event(
        lambda e: e.get("control") == "bus_name" and e.get("bus") == "LR" and e.get("name") == "Main",
        timeout=5.0,
        desc="LR name Main",
    )
    await ws.wait_for_event(
        lambda e: e.get("control") == "bus_name" and e.get("bus") == "M1" and e.get("name") == "Wedge1",
        timeout=5.0,
        desc="M1 name Wedge1",
    )

    assert len(emu.violations) == 0, f"Handshake caused violations: {emu.violations}"
    print("PASS [2/8] All-Call 7F 10 01 F7 handshake, Ch 4 (0x03) auto-lock, Qu-24 V1.9 dump & scribble names")


async def run_rx_tests(ws: MinimalWsClient, emu: Qu24HardwareEmulator) -> None:
    # 1. 100-tick latched-NRPN fader sweep on CH 1 ending at 0.0 dB (VA=0x62)
    mark = len(ws.messages)
    sweep = [int(round((i / 99.0) * 0x62)) for i in range(100)]
    await emu.emit_latched_fader_sweep(0x20, sweep, chunk_range=(1, 5), interleave_fe=True, delay_s=0.0001)
    await ws.wait_for_event(
        lambda e: e.get("control") == "fader" and e.get("ch") == 0 and abs(float(e.get("db", -99)) - 0.0) < 0.05,
        start_idx=mark,
        timeout=5.0,
        desc="100-tick latched fader sweep ending at 0.0 dB",
    )
    fader_evs = [e for e in ws.iter_events(mark) if e.get("control") == "fader" and e.get("ch") == 0]
    assert len(fader_evs) >= 50, f"expected latched sweep to deliver many ticks, got {len(fader_evs)}"

    # 2. Mute ON (0x7F + trailing 0x93 CH 00) and OFF (0x3F + trailing 0x83 CH 00) with zero bounce
    mark = len(ws.messages)
    await emu.emit_mute_toggle(0x20, True, trailing="9n00")
    await ws.wait_for_event(
        lambda e: e.get("control") == "mute" and e.get("ch") == 0 and e.get("mute") is True,
        start_idx=mark,
        timeout=3.0,
        desc="mute ON",
    )
    await asyncio.sleep(0.12)
    mute_on_evs = [e for e in ws.iter_events(mark) if e.get("control") == "mute" and e.get("ch") == 0]
    assert len(mute_on_evs) == 1 and mute_on_evs[0].get("mute") is True, f"Mute ON bounced: {mute_on_evs}"

    mark = len(ws.messages)
    await emu.emit_mute_toggle(0x20, False, trailing="8n00")
    await ws.wait_for_event(
        lambda e: e.get("control") == "mute" and e.get("ch") == 0 and e.get("mute") is False,
        start_idx=mark,
        timeout=3.0,
        desc="mute OFF",
    )
    await asyncio.sleep(0.12)
    mute_off_evs = [e for e in ws.iter_events(mark) if e.get("control") == "mute" and e.get("ch") == 0]
    assert len(mute_off_evs) == 1 and mute_off_evs[0].get("mute") is False, f"Mute OFF bounced: {mute_off_evs}"

    # 3. Full burst: Sends, Preamp (Local + dSNAKE CH2), Polarity, HPF, Pan L/C/R, PAFL, PEQ 4 bands, Gate, Comp, GEQ 28 bands
    mark = len(ws.messages)
    burst: List[Tuple[int, int, int, int]] = [
        # Sends on CH1 (M1=0x00, M5_6=0x04, FX1=0x10, GRP1=0x08, MTX1=0x0C)
        (0x20, NRPN_SEND_LEVEL, 0x62, 0x00),
        (0x20, NRPN_SEND_LEVEL, 0x4F, 0x04),
        (0x20, NRPN_SEND_LEVEL, 0x3F, 0x10),
        (0x20, NRPN_SEND_LEVEL, 0x36, 0x08),
        (0x20, NRPN_SEND_LEVEL, 0x2F, 0x0C),
        # Local preamp gain & 48V on CH1
        (0x20, NRPN_PREAMP_GAIN, 0x57, 0x07),
        (0x20, NRPN_PHANTOM_48V, 0x01, 0x07),
        # dSNAKE CH2 (socket 5) gain, pad & 48V
        (0x21, NRPN_DSNAKE_GAIN, 0x50, 0x05),
        (0x21, NRPN_DSNAKE_PAD, 0x01, 0x05),
        (0x21, NRPN_DSNAKE_48V, 0x01, 0x05),
        # Polarity, HPF In/Freq, Pan L/C/R, PAFL
        (0x20, NRPN_POLARITY, 0x01, 0x07),
        (0x20, NRPN_HPF_IN, 0x01, 0x00),
        (0x20, NRPN_HPF_FREQ, 0x30, 0x07),
        (0x20, NRPN_PAN, 0x00, 0x07),
        (0x20, NRPN_PAN, 0x25, 0x07),
        (0x20, NRPN_PAN, 0x4A, 0x07),
        (0x20, NRPN_PAFL, 0x01, 0x07),
        # PEQ all 4 bands (Gain/Freq/Width->Q/Type LF+HF)
        (0x20, NRPN_PEQ_IN, 0x01, 0x00),
        (0x20, NRPN_PEQ_LF_GAIN, 0x50, 0x07),
        (0x20, NRPN_PEQ_LF_FREQ, 0x20, 0x07),
        (0x20, NRPN_PEQ_LF_WIDTH, 0x30, 0x07),
        (0x20, NRPN_PEQ_LF_TYPE, 0x06, 0x07),
        (0x20, NRPN_PEQ_LM_GAIN, 0x34, 0x07),
        (0x20, NRPN_PEQ_LM_FREQ, 0x44, 0x07),
        (0x20, NRPN_PEQ_LM_WIDTH, 0x55, 0x07),
        (0x20, NRPN_PEQ_HM_GAIN, 0x4C, 0x07),
        (0x20, NRPN_PEQ_HM_FREQ, 0x64, 0x07),
        (0x20, NRPN_PEQ_HM_WIDTH, 0x48, 0x07),
        (0x20, NRPN_PEQ_HF_GAIN, 0x58, 0x07),
        (0x20, NRPN_PEQ_HF_FREQ, 0x70, 0x07),
        (0x20, NRPN_PEQ_HF_WIDTH, 0x22, 0x07),
        (0x20, NRPN_PEQ_HF_TYPE, 0x00, 0x07),
        # Gate
        (0x20, NRPN_GATE_IN, 0x01, 0x00),
        (0x20, NRPN_GATE_THRESH, 0x40, 0x07),
        (0x20, NRPN_GATE_DEPTH, 0x42, 0x07),
        (0x20, NRPN_GATE_ATTACK, 0x20, 0x07),
        (0x20, NRPN_GATE_HOLD, 0x28, 0x07),
        (0x20, NRPN_GATE_RELEASE, 0x38, 0x07),
        # Comp (Ratio 0x50 == 2.6:1 exact anchor)
        (0x20, NRPN_COMP_IN, 0x01, 0x00),
        (0x20, NRPN_COMP_TYPE, 0x02, 0x07),
        (0x20, NRPN_COMP_KNEE, 0x01, 0x07),
        (0x20, NRPN_COMP_THRESH, 0x4C, 0x07),
        (0x20, NRPN_COMP_RATIO, 0x50, 0x07),
        (0x20, NRPN_COMP_ATTACK, 0x25, 0x07),
        (0x20, NRPN_COMP_RELEASE, 0x40, 0x07),
        (0x20, NRPN_COMP_MAKEUP, 0x2A, 0x07),
        # 28-band GEQ on LR + GEQ In
        (MAIN_LR_BYTE, NRPN_GEQ_IN, 0x01, 0x00),
    ]
    for band in range(28):
        burst.append((MAIN_LR_BYTE, NRPN_GEQ_GAIN, 0x40 + (band % 5) - 2, band))

    await emu.emit_processing_burst(burst, chunk_range=(1, 5), interleave_fe=True, delay_s=0.0001)

    expected_checks: List[Tuple[str, Callable[[Dict[str, Any]], bool]]] = [
        ("send M1=0dB", lambda e: e.get("control") == "send" and e.get("bus") == "M1" and abs(float(e.get("db", -99))) < 0.1),
        ("send M5_6", lambda e: e.get("control") == "send" and e.get("bus") == "M5_6"),
        ("send FX1", lambda e: e.get("control") == "send" and e.get("bus") == "FX1"),
        ("send GRP1", lambda e: e.get("control") == "send" and e.get("bus") == "GRP1"),
        ("send MTX1", lambda e: e.get("control") == "send" and e.get("bus") == "MTX1"),
        ("local preamp_gain", lambda e: e.get("control") == "preamp_gain" and e.get("ch") == 0 and e.get("source", "local") != "dsnake"),
        ("local phantom", lambda e: e.get("control") == "phantom" and e.get("ch") == 0 and e.get("value") is True),
        ("dsnake CH2 preamp_gain", lambda e: e.get("control") == "preamp_gain" and e.get("ch") == 1 and e.get("source") == "dsnake" and e.get("socket") == 5),
        ("dsnake CH2 pad", lambda e: e.get("control") == "pad" and e.get("ch") == 1),
        ("dsnake CH2 phantom", lambda e: e.get("control") == "phantom" and e.get("ch") == 1 and e.get("value") is True),
        ("polarity", lambda e: e.get("control") == "polarity" and e.get("ch") == 0),
        ("hpf_in", lambda e: e.get("control") == "hpf_in" and e.get("ch") == 0),
        ("hpf_freq", lambda e: e.get("control") == "hpf_freq" and e.get("ch") == 0),
        ("pan L (-100)", lambda e: e.get("control") == "pan" and e.get("ch") == 0 and float(e.get("pan", 999)) <= -99),
        ("pan C (0)", lambda e: e.get("control") == "pan" and e.get("ch") == 0 and abs(float(e.get("pan", 999))) <= 1),
        ("pan R (+100)", lambda e: e.get("control") == "pan" and e.get("ch") == 0 and float(e.get("pan", -999)) >= 99),
        ("pafl", lambda e: e.get("control") == "pafl" and e.get("ch") == 0),
        ("peq_in", lambda e: e.get("control") == "peq_in" and e.get("ch") == 0),
        ("peq_type LF shelf", lambda e: e.get("control") == "peq_type" and e.get("band") == 0 and "shelf" in str(e.get("filterType", e.get("type", ""))).lower()),
        ("peq_type HF bell", lambda e: e.get("control") == "peq_type" and e.get("band") == 3 and ("bell" in str(e.get("filterType", e.get("type", ""))).lower() or "peak" in str(e.get("filterType", e.get("type", ""))).lower())),
        ("gate_in", lambda e: e.get("control") == "gate_in" and e.get("ch") == 0),
        ("gate_thresh", lambda e: e.get("control") == "gate_thresh" and e.get("ch") == 0),
        ("gate_depth", lambda e: e.get("control") == "gate_depth" and e.get("ch") == 0),
        ("gate_attack", lambda e: e.get("control") == "gate_attack" and e.get("ch") == 0),
        ("gate_hold", lambda e: e.get("control") == "gate_hold" and e.get("ch") == 0),
        ("gate_release", lambda e: e.get("control") == "gate_release" and e.get("ch") == 0),
        ("comp_in", lambda e: e.get("control") == "comp_in" and e.get("ch") == 0),
        ("comp_type", lambda e: e.get("control") == "comp_type" and e.get("ch") == 0),
        ("comp_knee", lambda e: e.get("control") == "comp_knee" and e.get("ch") == 0),
        ("comp_thresh", lambda e: e.get("control") == "comp_thresh" and e.get("ch") == 0),
        ("comp_ratio 2.6:1", lambda e: e.get("control") == "comp_ratio" and e.get("ch") == 0 and abs(float(e.get("ratio", 0)) - 2.6) < 0.08),
        ("comp_attack", lambda e: e.get("control") == "comp_attack" and e.get("ch") == 0),
        ("comp_release", lambda e: e.get("control") == "comp_release" and e.get("ch") == 0),
        ("comp_makeup", lambda e: e.get("control") == "comp_makeup" and e.get("ch") == 0),
        ("geq_in LR", lambda e: e.get("control") == "geq_in" and e.get("bus") == "LR"),
    ]
    for label, pred in expected_checks:
        await ws.wait_for_event(pred, start_idx=mark, timeout=4.0, desc=label)

    # Confirm all 4 PEQ bands (gain/freq/q) and all 28 GEQ bands arrived
    evs = ws.iter_events(mark)
    for b in range(4):
        assert any(e.get("control") == "peq_gain" and e.get("band") == b for e in evs), f"missing peq_gain band {b}"
        assert any(e.get("control") == "peq_freq" and e.get("band") == b for e in evs), f"missing peq_freq band {b}"
        assert any(e.get("control") == "peq_q" and e.get("band") == b for e in evs), f"missing peq_q band {b}"
    geq_bands = [e for e in evs if e.get("control") == "geq_band" and e.get("bus") == "LR"]
    assert len(geq_bands) == 28, f"expected 28 LR geq_band events, got {len(geq_bands)}"

    # 4. Live 0x13 hardware meters
    meter_mark = len(ws.messages)
    await ws.send_json({"cmd": "set_config", "config": {"liveMeters": True}})
    meter_msg = await ws.wait_for_msg(
        lambda m: m.get("type") == "qu_meters",
        start_idx=meter_mark,
        timeout=4.0,
        desc="qu_meters broadcast",
    )
    strips = meter_msg.get("strips", [])
    gr = meter_msg.get("gr", [])
    assert len(strips) == 24 and len(gr) == 24, f"bad meter lengths: {len(strips)}, {len(gr)}"
    assert abs(float(strips[0]) - emu.strip_meter_db[0]) < 0.5, f"CH1 meter mismatch: {strips[0]} vs {emu.strip_meter_db[0]}"
    assert abs(float(gr[0]) - emu.strip_gr_db[0]) < 0.5, f"CH1 GR mismatch: {gr[0]} vs {emu.strip_gr_db[0]}"
    assert abs(float(meter_msg.get("masterL", -999)) - emu.master_meter_l_db) < 0.5, (
        f"masterL mismatch: {meter_msg.get('masterL')} vs {emu.master_meter_l_db}"
    )
    assert abs(float(meter_msg.get("masterR", -999)) - emu.master_meter_r_db) < 0.5, (
        f"masterR mismatch: {meter_msg.get('masterR')} vs {emu.master_meter_r_db}"
    )
    await ws.send_json({"cmd": "set_config", "config": {"liveMeters": False}})

    print("PASS [3/8] RX Running Status + Latched NRPN + 1-5B fragmentation + 0xFE + 0x13 live meters")


async def run_tx_tests(ws: MinimalWsClient, emu: Qu24HardwareEmulator) -> None:
    emu.clear_violations()
    emu.clear_history()

    # Exact 0.0 dB expectations (VA == 0x62)
    emu.expect_zero_db(0x20, NRPN_FADER, 0x07)
    emu.expect_zero_db(0x20, NRPN_SEND_LEVEL, 0x00)

    tx_events: List[Dict[str, Any]] = [
        {"control": "fader", "ch": 0, "db": 0.0},
        {"control": "mute", "ch": 0, "mute": True},
        {"control": "pafl", "ch": 0, "value": True},
        {"control": "lr_assign", "ch": 0, "value": False},
        {"control": "send", "ch": 0, "bus": "M1", "db": 0.0},
        {"control": "send", "ch": 0, "bus": "M5_6", "db": -5.0},
        {"control": "send", "ch": 0, "bus": "FX1", "db": -10.0},
        {"control": "send", "ch": 0, "bus": "GRP1", "db": -15.0},
        {"control": "send", "ch": 0, "bus": "MTX1", "db": -20.0},
        # Preamp Local CH1 & dSNAKE CH2 (socket 5!)
        {"control": "preamp_gain", "ch": 0, "gainDb": 30.0},
        {"control": "phantom", "ch": 0, "value": True},
        {"control": "preamp_gain", "ch": 1, "gainDb": 35.0},
        {"control": "phantom", "ch": 1, "value": False},
        # Polarity, HPF, Pan L/C/R
        {"control": "polarity", "ch": 0, "value": True},
        {"control": "hpf_in", "ch": 0, "value": True},
        {"control": "hpf_freq", "ch": 0, "hz": 120.0},
        {"control": "pan", "ch": 0, "pan": -100.0},
        {"control": "pan", "ch": 0, "pan": 0.0},
        {"control": "pan", "ch": 0, "pan": 100.0},
        # PEQ all 4 bands (include bands 1 & 2 peq_type to confirm encoder skips them safely!)
        {"control": "peq_in", "ch": 0, "enabled": True},
        {"control": "peq_gain", "ch": 0, "band": 0, "gain": 3.0},
        {"control": "peq_freq", "ch": 0, "band": 0, "freq": 80.0},
        {"control": "peq_q", "ch": 0, "band": 0, "q": 1.4},
        {"control": "peq_type", "ch": 0, "band": 0, "filterType": "lowshelf"},
        {"control": "peq_gain", "ch": 0, "band": 1, "gain": -3.0},
        {"control": "peq_freq", "ch": 0, "band": 1, "freq": 400.0},
        {"control": "peq_q", "ch": 0, "band": 1, "q": 2.5},
        {"control": "peq_type", "ch": 0, "band": 1, "filterType": "peaking"},
        {"control": "peq_gain", "ch": 0, "band": 2, "gain": 2.0},
        {"control": "peq_freq", "ch": 0, "band": 2, "freq": 2500.0},
        {"control": "peq_q", "ch": 0, "band": 2, "q": 2.0},
        {"control": "peq_type", "ch": 0, "band": 2, "filterType": "peaking"},
        {"control": "peq_gain", "ch": 0, "band": 3, "gain": 4.0},
        {"control": "peq_freq", "ch": 0, "band": 3, "freq": 10000.0},
        {"control": "peq_q", "ch": 0, "band": 3, "q": 1.2},
        {"control": "peq_type", "ch": 0, "band": 3, "filterType": "highshelf"},
        # Gate
        {"control": "gate_in", "ch": 0, "enabled": True},
        {"control": "gate_thresh", "ch": 0, "threshold": -36.0},
        {"control": "gate_depth", "ch": 0, "depth": 24.0},
        {"control": "gate_attack", "ch": 0, "attackMs": 2.0},
        {"control": "gate_hold", "ch": 0, "holdMs": 80.0},
        {"control": "gate_release", "ch": 0, "releaseMs": 180.0},
        # Comp
        {"control": "comp_in", "ch": 0, "enabled": True},
        {"control": "comp_type", "ch": 0, "compType": 1},
        {"control": "comp_knee", "ch": 0, "knee": 1},
        {"control": "comp_thresh", "ch": 0, "threshold": -18.0},
        {"control": "comp_ratio", "ch": 0, "ratio": 2.6},
        {"control": "comp_attack", "ch": 0, "attackMs": 12.0},
        {"control": "comp_release", "ch": 0, "releaseMs": 250.0},
        {"control": "comp_makeup", "ch": 0, "makeupDb": 4.0},
        # GEQ + GEQ In
        {"control": "geq_in", "bus": "LR", "enabled": True},
        {"control": "geq_band", "bus": "LR", "bandIdx": 0, "hz": 31, "db": -2.0},
        {"control": "geq_band", "bus": "LR", "bandIdx": 14, "hz": 800, "db": 3.0},
        {"control": "geq_band", "bus": "M1", "bandIdx": 27, "hz": 16000, "db": -4.0},
        # Scribble Name write (SysEx 0x03)
        {"control": "channel_name", "ch": 0, "name": "KickX"},
    ]

    for ev in tx_events:
        await ws.send_json({"cmd": "qu_tx", "event": ev})

    await wait_until(lambda: emu.names.get(0x20) == "KickX", timeout=5.0, desc="SysEx 0x03 KickX")
    await wait_until(
        lambda: emu.get_last_nrpn(0x60, NRPN_GEQ_GAIN, 27) is not None,
        timeout=5.0,
        desc="M1 GEQ band 27 TX",
    )
    await wait_until(
        lambda: emu.get_last_nrpn(0x21, NRPN_DSNAKE_GAIN, 5) is not None,
        timeout=5.0,
        desc="CH2 dSNAKE gain TX",
    )
    # Give coalesced pan/fader time to flush
    await wait_until(
        lambda: emu.pan.get((0x20, 0x07)) == 0x4A and emu.faders.get(0x20) == FADER_ZERO_DB_VA,
        timeout=4.0,
        desc="Pan R (0x4A) and Fader 0dB (0x62)",
    )

    # Verify key values on emulator
    fader_rec = emu.get_last_nrpn(0x20, NRPN_FADER, 0x07)
    assert fader_rec is not None and fader_rec.va == FADER_ZERO_DB_VA, f"expected 0x62 fader, got {fader_rec}"
    assert emu.mutes.get(0x20) is True, "Mute TX did not reach emulator"
    assert emu.pafl.get(0x20) is True, "PAFL (0x51) TX did not reach emulator"
    assert emu.lr_assign.get(0x20) is False, "LR Assign TX did not reach emulator"
    send_m1 = emu.get_last_nrpn(0x20, NRPN_SEND_LEVEL, 0x00)
    assert send_m1 is not None and send_m1.va == FADER_ZERO_DB_VA, f"M1 send 0dB != 0x62: {send_m1}"
    assert emu.get_last_nrpn(0x20, NRPN_SEND_LEVEL, 0x04) is not None, "M5_6 send missing"
    assert emu.get_last_nrpn(0x20, NRPN_SEND_LEVEL, 0x10) is not None, "FX1 send missing"
    assert emu.get_last_nrpn(0x20, NRPN_SEND_LEVEL, 0x08) is not None, "GRP1 send missing"
    assert emu.get_last_nrpn(0x20, NRPN_SEND_LEVEL, 0x0C) is not None, "MTX1 send missing"
    assert emu.get_last_nrpn(0x21, NRPN_DSNAKE_48V, 5) is not None, "CH2 dSNAKE 48V missing"
    ratio_rec = emu.get_last_nrpn(0x20, NRPN_COMP_RATIO, 0x07)
    assert ratio_rec is not None and abs(ratio_rec.va - 0x50) <= 1, f"Comp ratio 2.6 != 0x50: {ratio_rec}"
    assert emu.get_last_nrpn(0x20, NRPN_GATE_IN, 0x00) is not None, "Gate In missing"
    assert emu.get_last_nrpn(0x20, NRPN_PEQ_LF_TYPE, 0x07) is not None, "PEQ LF Type missing"
    assert emu.get_last_nrpn(0x20, NRPN_PEQ_HF_TYPE, 0x07) is not None, "PEQ HF Type missing"

    # Raw qu_tx (bytes only, no event) on locked MIDI Ch 4 (0x03): CH1 fader -> -10 dB (0x3F)
    raw_bytes = [0xB3, 99, 0x20, 0xB3, 98, NRPN_FADER, 0xB3, 6, 0x3F, 0xB3, 38, 0x07]
    await ws.send_json({"cmd": "qu_tx", "bytes": raw_bytes})
    await wait_until(lambda: emu.faders.get(0x20) == 0x3F, timeout=3.0, desc="raw qu_tx fader -10dB")

    assert len(emu.expect_zero_db_checks) == 0, f"Unconsumed 0dB checks: {emu.expect_zero_db_checks}"
    assert len(emu.violations) == 0, f"TX violations detected: {emu.violations}"
    print("PASS [4/8] TX event-based & raw qu_tx (0dB=0x62, dSNAKE, PEQ/Gate/Comp/GEQ, SysEx 0x03) — 0 violations")


async def run_snapshot_push_test(ws: MinimalWsClient, emu: Qu24HardwareEmulator, app: Any) -> None:
    emu.clear_violations()
    emu.clear_history()
    snap = copy.deepcopy(getattr(app, "physical_desk", None) or getattr(app, "virtual_desk"))
    if isinstance(snap, dict) and isinstance(snap.get("strips"), list) and snap["strips"]:
        snap["strips"][0]["fader"] = 0.0
    mark = len(ws.messages)
    await ws.send_json({"cmd": "push_mix_snapshot", "snapshot": snap})
    done_msg = await ws.wait_for_msg(
        lambda m: m.get("type") == "sync_progress" and m.get("direction") == "push" and m.get("done") is True,
        start_idx=mark,
        timeout=20.0,
        desc="push_mix_snapshot sync_progress done",
    )
    expected_total = int(done_msg.get("total", 0))
    await wait_until(
        lambda: (len(emu.rx_nrpns) + len(emu.rx_mutes)) >= max(100, expected_total - 50),
        timeout=5.0,
        desc=f"emulator ingesting pushed snapshot (~{expected_total} frames)",
    )
    assert len(emu.rx_nrpns) >= 100, f"push_mix_snapshot sent too few NRPNs: {len(emu.rx_nrpns)}"
    assert len(emu.violations) == 0, f"push_mix_snapshot violations: {emu.violations}"
    print(f"PASS [5/8] push_mix_snapshot (sent={expected_total}, rx={len(emu.rx_nrpns)} NRPNs + {len(emu.rx_mutes)} mutes) — 0 violations")


async def run_fault_recovery_test(ws: MinimalWsClient, emu: Qu24HardwareEmulator) -> None:
    prev_dumps = emu.state_dump_count
    mark = len(ws.messages)
    await emu.drop_client()

    # Wait for disconnect/reconnecting status
    def is_drop_or_reconnect(m: Dict[str, Any]) -> bool:
        if m.get("type") != "status":
            return False
        cfg = _extract_status_config(m)
        state = cfg.get("connectionState")
        return (state in ("reconnecting", "offline", "disconnected")) or (m.get("tcpConnected") is False)

    await ws.wait_for_msg(is_drop_or_reconnect, start_idx=mark, timeout=4.0, desc="TCP drop / reconnecting status")

    # Wait for automatic reconnect & fresh state dump
    await ws.wait_for_msg(
        lambda m: _is_connected_status(m) and emu.state_dump_count > prev_dumps,
        start_idx=mark,
        timeout=8.0,
        desc="auto-reconnect and re-sync",
    )
    assert len(emu.violations) == 0, f"Fault recovery violations: {emu.violations}"
    print("PASS [6/8] Fault recovery: TCP drop detected, auto-reconnected & re-synced")


async def run_cli_bridge_parity_test() -> None:
    emu2 = Qu24HardwareEmulator(host="127.0.0.1", port=0, udp_port=0, midi_ch_1based=4, fw_version="1.9")
    await emu2.start()
    ws_port = pick_free_port()
    proc = await asyncio.create_subprocess_exec(
        sys.executable,
        str(BRIDGE_SCRIPT),
        "--qu-ip", "127.0.0.1",
        "--qu-port", str(emu2.port),
        "--midi-ch", "1",  # Intentionally wrong; All-Call must auto-lock onto Ch 4 (0x03)!
        "--ws-host", "127.0.0.1",
        "--ws-port", str(ws_port),
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    bws = MinimalWsClient("127.0.0.1", ws_port, path="/ws/qu")
    try:
        # Wait for bridge WS server to accept connections
        deadline = time.monotonic() + 5.0
        while True:
            try:
                await bws.connect(timeout=1.5)
                break
            except Exception:
                if time.monotonic() >= deadline:
                    raise
                await asyncio.sleep(0.1)

        await bws.wait_for_msg(
            lambda m: m.get("type") in ("hello", "status")
            and _extract_status_config(m).get("midiChannel") == 3,
            timeout=6.0,
            desc="CLI bridge auto-lock midiChannel=3 (Ch 4)",
        )
        assert await emu2.wait_for_client(timeout=3.0), "CLI bridge never connected to emu2"

        # Physical RX fader move from emu2 -> bridge WS
        mark = len(bws.messages)
        await emu2.emit_latched_fader_sweep(0x20, [0x2F, 0x3F, 0x4F], chunk_range=(1, 4), interleave_fe=True)
        await bws.wait_for_event(
            lambda e: e.get("control") == "fader" and e.get("ch") == 0 and abs(float(e.get("db", -99)) - (-5.0)) < 0.2,
            start_idx=mark,
            timeout=4.0,
            desc="CLI bridge RX fader -5.0 dB",
        )

        # TX fader 0.0 dB (0x62) -> emu2
        emu2.clear_violations()
        emu2.expect_zero_db(0x20, NRPN_FADER, 0x07)
        await bws.send_json({"cmd": "qu_tx", "event": {"control": "fader", "ch": 0, "db": 0.0}})
        await wait_until(
            lambda: emu2.get_last_nrpn(0x20, NRPN_FADER, 0x07) is not None
            and emu2.get_last_nrpn(0x20, NRPN_FADER, 0x07).va == FADER_ZERO_DB_VA,
            timeout=4.0,
            desc="CLI bridge TX fader 0.0 dB (0x62)",
        )
        assert len(emu2.violations) == 0, f"CLI bridge violations: {emu2.violations}"
        print("PASS [7/8] CLI bridge parity (allen_heath_qu_bridge_v2.py): Ch 4 lock, RX fader, TX 0dB=0x62 — 0 violations")
    finally:
        await bws.close()
        if proc.returncode is None:
            proc.terminate()
            try:
                await asyncio.wait_for(proc.wait(), timeout=3.0)
            except asyncio.TimeoutError:
                proc.kill()
                await proc.wait()
        await emu2.stop()


async def run_contention_test(ws: MinimalWsClient, emu: Qu24HardwareEmulator) -> None:
    # Disconnect desktop server cleanly first and disable autoReconnect so we inspect the contention state cleanly
    await ws.send_json({"cmd": "set_config", "config": {"autoReconnect": False}})
    await ws.send_json({"cmd": "disconnect_physical"})
    await wait_until(lambda: not emu.has_client, timeout=3.0, desc="emulator slot freed")

    # Occupy Qu-24's single TCP 51325 slot with a dummy socket
    dummy_reader, dummy_writer = await asyncio.open_connection("127.0.0.1", emu.port)
    try:
        # Read initial 0xFE byte from emulator so slot is definitely active
        first = await asyncio.wait_for(dummy_reader.read(1), timeout=2.0)
        assert first == b"\xFE", f"expected initial 0xFE on dummy slot, got {first!r}"
        before_contention = emu.contention_count
        mark = len(ws.messages)

        await ws.send_json({"cmd": "connect_physical"})
        await wait_until(
            lambda: emu.contention_count > before_contention,
            timeout=4.0,
            desc="emulator rejecting second TCP client",
        )

        def is_contention_status(m: Dict[str, Any]) -> bool:
            if m.get("type") not in ("status", "warning", "error"):
                return False
            cfg = _extract_status_config(m)
            text = json.dumps(m).lower()
            return (
                cfg.get("connectionState") == "contention"
                or "contention" in text
                or "single" in text
                or "another" in text
            )

        await ws.wait_for_msg(is_contention_status, start_idx=mark, timeout=4.0, desc="contention warning/status")
        print("PASS [8/8] Contention detection: single TCP 51325 slot enforced & warning surfaced")
    finally:
        dummy_writer.close()
        try:
            await dummy_writer.wait_closed()
        except Exception:
            pass


async def _shutdown_desktop_app(app: Any, server: asyncio.AbstractServer, extra_tasks: List[asyncio.Task[Any]]) -> None:
    for meth in ("disconnect_physical", "shutdown", "close"):
        fn = getattr(app, meth, None)
        if callable(fn):
            try:
                res = fn()
                if asyncio.iscoroutine(res):
                    await res
                break
            except Exception:
                pass
    for t in extra_tasks:
        t.cancel()
        try:
            await t
        except (asyncio.CancelledError, Exception):
            pass
    server.close()
    try:
        await server.wait_closed()
    except Exception:
        pass


async def main_async() -> None:
    desktop_mod = load_desktop_module()
    emu = Qu24HardwareEmulator(
        host="127.0.0.1",
        port=0,
        udp_port=pick_free_udp_port(),
        midi_ch_1based=4,  # MIDI Ch 4 = 0x03 (deliberately NOT Ch 1!)
        fw_version="1.9",
    )
    await emu.start()

    app = desktop_mod.StandaloneQuDesktopServer(WEB_ROOT)
    http_server = await asyncio.start_server(app.handle_client, "127.0.0.1", 0)
    http_port = http_server.sockets[0].getsockname()[1]
    base_url = f"http://127.0.0.1:{http_port}"
    extra_tasks: List[asyncio.Task[Any]] = []
    if hasattr(app, "active_sense_loop"):
        extra_tasks.append(asyncio.create_task(app.active_sense_loop()))

    ws = MinimalWsClient("127.0.0.1", http_port, path="/ws/qu")
    try:
        await run_http_and_udp_tests(base_url, emu.udp_port)
        await ws.connect(timeout=4.0)
        await run_handshake_test(ws, emu, app)
        await run_rx_tests(ws, emu)
        await run_tx_tests(ws, emu)
        await run_snapshot_push_test(ws, emu, app)
        await run_fault_recovery_test(ws, emu)
        await run_cli_bridge_parity_test()
        await run_contention_test(ws, emu)
        print("\nALL QU-24 HARDWARE WIRE SYNC TESTS PASSED")
    finally:
        await ws.close()
        await _shutdown_desktop_app(app, http_server, extra_tasks)
        await emu.stop()


def main() -> None:
    try:
        asyncio.run(main_async())
    except KeyboardInterrupt:
        sys.exit(130)
    except Exception as exc:
        print(f"\nFAIL: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
