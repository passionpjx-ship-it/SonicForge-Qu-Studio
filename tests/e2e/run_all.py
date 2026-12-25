#!/usr/bin/env python3
"""
SonicForge Qu Studio v3.1 — Comprehensive Headless Chromium + WebAudio E2E Suite.

Runs against an isolated server instance spawned on an ephemeral TCP port with a
temporary --data-dir and scratch TMPDIR so running daemons on ports 3000 / 51325
are never touched.

Checks:
  1. Mount & all 10 registered tabs (incl. show-tab)
  2. Custom user libraries, Range 206 blob streaming, ZIP export & real OfflineAudioContext render
  3. Hyper-realistic Acoustic Lab (4 plots, room presets, materials, mics, listeners, auto-notch) & 3D Venue
  4. Telemetry recording (10 Hz), active 9-category scorecard, timeline scrubber, exports & XSS-safe share report
  5. Coach & Ear Trainer (lessons, sweep/unison duplicate-lock guards, blind quiz [W]/[H], ref bounce, ring-out hunt, XP persistence)
  6. I/O Patch dynamic add/subtract, FaderDeck sync, per-row remove/undo & zero window.confirm dialogs
  7. Pre-Fader / Post-Fader & Mix Assign parity (UI, engineHelpers, computeAcousticsV2, all 15 SEND_BUS_KEYS)
  8. Shure Lavalier, Headset & Push-to-Talk Podium mics across I/O Patch, SuperStrip & Acoustic Lab dropdowns + worn/podium acoustics
  9. v2.4/v2.6 Show Templates, Text-Based RPG Narrator/Phases/Objective Popups/PTT & Live Event Immersion
 10. Zero console errors / page errors / local HTTP >= 400 errors across the entire session
 11. v2.5 Gain Staging, PAFL Room-Bypass, Venue3D Mini Console & Show Builder/Stems/Scenarios
 12. v2.8 6-Step Flow Wizard, 3D Drag & Drop, Fullscreen Show Lock, SoftKey Phase Control, FP Processing Rect & 1:1 dB Gain
 13. v2.9 Procedural Show & Scenario Generator (Show tab & 3D Venue HUD)
 14. v3.0 Preamp Gain/Wall-Reflection Feedback Physics, Side-by-Side FP Qu-24 Mini Mixer Screen, Auto-Select & DAW Strip SEL
 15. v3.1 Closed-Loop Line/DI Feedback Immunity, FOH Objectives Pop-Up (Windowed + Fullscreen), Phase Countdown & Manual-Fader Narrator Cues
"""

from __future__ import annotations

from contextlib import contextmanager
import io
import json
import math
import os
import re
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import wave
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from playwright.sync_api import sync_playwright

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SERVER_SCRIPT = PROJECT_ROOT / "SonicForge Qu Studio.app" / "Contents" / "Resources" / "sonicforge_qu_desktop.py"

ALL_TABS = [
    "link",
    "iopatch",
    "console",
    "library",
    "dualdesk",
    "show",
    "venue",
    "acoustics",
    "scorecard",
    "coach",
]

TAB_TESTIDS = {
    "show": "show-tab",
}

SEND_BUS_KEYS = [
    "M1", "M2", "M3", "M4", "M5_6", "M7_8", "M9_10",
    "FX1", "FX2", "FX3", "FX4",
    "GRP1", "GRP2",
    "MTX1", "MTX2",
]

SHURE_CHECK_IDS = [
    "shure_mx150",
    "shure_wl93",
    "shure_wl184",
    "shure_wl185",
    "shure_tl47",
]

PODIUM_CHECK_IDS = [
    "shure_mx412d",
    "shure_mx418d",
]

JBL_QSC_SPEAKER_IDS = [
    "qsc_k12_2",
    "qsc_kla12",
    "qsc_ks118",
    "jbl_srx815p",
    "jbl_vtx_a8",
    "jbl_eon712",
    "jbl_srx828sp",
    "jbl_prx912_wedge",
]

SCORE_CATEGORIES = [
    "gainStaging",
    "clipping",
    "feedback",
    "eqHygiene",
    "dynamics",
    "balance",
    "timing",
    "reactions",
    "ears",
]

CHROMIUM_ARGS = [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
]


def pick_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def is_external_font_url(url: str) -> bool:
    u = url.lower()
    return "fonts.googleapis.com" in u or "fonts.gstatic.com" in u


def is_ignorable_font_console_error(msg_text: str, loc_url: str) -> bool:
    if is_external_font_url(loc_url or ""):
        return True
    low = (msg_text or "").lower()
    if ("fonts.googleapis.com" in low or "fonts.gstatic.com" in low) and (
        "failed to load resource" in low or "net::" in low
    ):
        return True
    return False


def http_request(
    url: str,
    method: str = "GET",
    headers: Optional[Dict[str, str]] = None,
    timeout: float = 10.0,
) -> Tuple[int, Dict[str, str], bytes]:
    req = urllib.request.Request(url, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            hdrs = {k.lower(): v for k, v in resp.headers.items()}
            return int(resp.status), hdrs, resp.read()
    except urllib.error.HTTPError as e:
        hdrs = {k.lower(): v for k, v in (e.headers.items() if e.headers else [])}
        return int(e.code), hdrs, e.read()


def wait_for_server(base_url: str, proc: subprocess.Popen, timeout: float = 15.0) -> Dict[str, Any]:
    deadline = time.time() + timeout
    last_err = ""
    while time.time() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"Server exited early with code {proc.returncode}")
        try:
            status, _, body = http_request(f"{base_url}/api/data/info", timeout=1.5)
            if status == 200:
                return json.loads(body.decode("utf-8"))
            last_err = f"HTTP {status}"
        except Exception as exc:
            last_err = str(exc)
        time.sleep(0.15)
    raise RuntimeError(f"Server did not become ready within {timeout}s ({last_err})")


def synthesize_stereo_wav(path: Path, duration_sec: float = 1.0, sr: int = 44100) -> Path:
    n_frames = int(duration_sec * sr)
    buf = bytearray()
    for i in range(n_frames):
        t = i / float(sr)
        env = min(1.0, i / 441.0, (n_frames - 1 - i) / 441.0)
        left = env * (0.42 * math.sin(2.0 * math.pi * 440.0 * t) + 0.16 * math.sin(2.0 * math.pi * 880.0 * t))
        right = env * (0.42 * math.sin(2.0 * math.pi * 554.37 * t) + 0.16 * math.sin(2.0 * math.pi * 1108.73 * t))
        sl = max(-32767, min(32767, int(round(left * 32767.0))))
        sr_s = max(-32767, min(32767, int(round(right * 32767.0))))
        buf.extend(struct.pack("<hh", sl, sr_s))
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(bytes(buf))
    return path


def parse_xp(xp_text: str) -> int:
    m = re.search(r"(\d+)\s*XP", xp_text)
    if not m:
        raise AssertionError(f"Could not parse XP from text: {xp_text!r}")
    return int(m.group(1))


@contextmanager
def without_phase_countdown(page: Any):
    """Temporarily disable the browser-default 3s phase countdown for rapid phase-step assertions."""
    page.evaluate(
        """() => {
            const r = window.SF && window.SF.show && window.SF.show.getRunner && window.SF.show.getRunner();
            if (r && typeof r.setPhaseCountdownConfig === "function") {
                r.setPhaseCountdownConfig({ enabled: false });
            }
        }"""
    )
    try:
        yield
    finally:
        page.evaluate(
            """() => {
                const r = window.SF && window.SF.show && window.SF.show.getRunner && window.SF.show.getRunner();
                if (r && typeof r.setPhaseCountdownConfig === "function") {
                    r.setPhaseCountdownConfig({ enabled: true, seconds: 3 });
                }
            }"""
        )


class ErrorCollector:
    def __init__(self, base_url: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.console_errors: List[str] = []
        self.page_errors: List[str] = []
        self.http_errors: List[str] = []
        self.ignored_warnings: List[str] = []

    def attach(self, page: Any, label: str) -> None:
        def on_console(msg: Any) -> None:
            if msg.type != "error":
                return
            loc = msg.location or {}
            loc_url = str(loc.get("url") or "")
            text = str(msg.text or "")
            if is_ignorable_font_console_error(text, loc_url):
                self.ignored_warnings.append(f"[{label}] ignored font console error: {text}")
                return
            self.console_errors.append(f"[{label}] {text} ({loc_url})")

        def on_pageerror(err: Any) -> None:
            self.page_errors.append(f"[{label}] {err}")

        def on_response(resp: Any) -> None:
            url = str(resp.url or "")
            status = int(resp.status)
            if status >= 400:
                if is_external_font_url(url):
                    self.ignored_warnings.append(f"[{label}] ignored font HTTP {status}: {url}")
                    return
                if url.startswith(self.base_url):
                    self.http_errors.append(f"[{label}] HTTP {status} {url}")

        page.on("console", on_console)
        page.on("pageerror", on_pageerror)
        page.on("response", on_response)

    def assert_clean(self) -> None:
        problems: List[str] = []
        if self.page_errors:
            problems.append("Page errors:\n  - " + "\n  - ".join(self.page_errors))
        if self.console_errors:
            problems.append("Console errors:\n  - " + "\n  - ".join(self.console_errors))
        if self.http_errors:
            problems.append("Local HTTP >=400 errors:\n  - " + "\n  - ".join(self.http_errors))
        if problems:
            raise AssertionError("\n".join(problems))


def check_1_mount_and_tabs(page: Any, base_url: str) -> Dict[str, Any]:
    page.goto(base_url + "/", wait_until="domcontentloaded", timeout=20000)
    page.wait_for_selector('[data-testid="tab-link"]', timeout=15000)
    sf_ver = page.evaluate("() => window.SF && window.SF.version")
    assert sf_ver == "2.2.0", f"Expected SF.version 2.2.0, got {sf_ver!r}"
    tab_texts: Dict[str, int] = {}
    for tab_id in ALL_TABS:
        tab_testid = TAB_TESTIDS.get(tab_id, f"tab-{tab_id}")
        btn = page.locator(f'[data-testid="{tab_testid}"]')
        btn.wait_for(state="visible", timeout=8000)
        btn.click()
        panel = page.locator(f'[data-testid="panel-{tab_id}"]')
        panel.wait_for(state="visible", timeout=8000)
        text = (panel.inner_text() or "").strip()
        assert len(text) > 10, f"Tab panel-{tab_id} rendered empty/tiny text: {text!r}"
        tab_texts[tab_id] = len(text)
    return {"version": sf_ver, "tabsChecked": len(ALL_TABS), "textLengths": tab_texts}


def check_2_library_and_offline_audio(page: Any, base_url: str, scratch_dir: Path) -> Dict[str, Any]:
    wav_path = synthesize_stereo_wav(scratch_dir / "e2e_test_chord.wav", duration_sec=1.0, sr=44100)
    page.locator('[data-testid="tab-library"]').click()
    page.locator('[data-testid="panel-library"]').wait_for(state="visible", timeout=8000)

    # Upload WAV sample
    page.locator('[data-testid="library-upload-input"]').set_input_files(str(wav_path))

    uploaded_item: Optional[Dict[str, Any]] = None
    deadline = time.time() + 10.0
    while time.time() < deadline:
        status, _, body = http_request(f"{base_url}/api/library")
        assert status == 200, f"GET /api/library returned {status}"
        data = json.loads(body.decode("utf-8"))
        for it in data.get("items", []):
            if "e2e_test_chord" in str(it.get("name", "")).lower():
                uploaded_item = it
                break
        if uploaded_item:
            break
        time.sleep(0.2)
    assert uploaded_item is not None, "Uploaded WAV did not appear in GET /api/library"
    wav_id = str(uploaded_item["id"])
    page.locator(f'[data-testid="library-item-{wav_id}"]').wait_for(state="visible", timeout=8000)

    # Verify Range 206 Partial Content
    r_status, r_hdrs, r_body = http_request(
        f"{base_url}/api/library/{wav_id}/blob",
        headers={"Range": "bytes=0-63"},
    )
    assert r_status == 206, f"Expected HTTP 206 for Range request, got {r_status}"
    assert len(r_body) == 64, f"Expected 64 bytes for Range 0-63, got {len(r_body)}"
    assert r_hdrs.get("content-range", "").startswith("bytes 0-63/"), f"Bad Content-Range: {r_hdrs}"
    assert r_body[:4] == b"RIFF", f"Expected RIFF WAV header bytes, got {r_body[:4]!r}"

    # Create custom Voice
    page.locator('[data-testid="library-create-voice"]').click()
    voice_form = page.locator("form").filter(has=page.locator('[data-testid="library-voice-save"]'))
    voice_form.locator('input[type="text"]').first.fill("E2E Formant Lead")
    page.locator('[data-testid="library-voice-save"]').click()

    # Create custom Instrument
    page.locator('[data-testid="library-create-instrument"]').click()
    inst_form = page.locator("form").filter(has=page.locator('[data-testid="library-instrument-save"]'))
    inst_form.locator('input[type="text"]').first.fill("E2E Brass Synth")
    page.locator('[data-testid="library-instrument-save"]').click()

    voice_item = None
    inst_item = None
    deadline = time.time() + 10.0
    while time.time() < deadline:
        status, _, body = http_request(f"{base_url}/api/library")
        items = json.loads(body.decode("utf-8")).get("items", [])
        voice_item = next((it for it in items if it.get("name") == "E2E Formant Lead"), None)
        inst_item = next((it for it in items if it.get("name") == "E2E Brass Synth"), None)
        if voice_item and inst_item:
            break
        time.sleep(0.2)
    assert voice_item is not None and voice_item.get("kind") == "voice", f"Custom voice missing: {voice_item}"
    assert inst_item is not None and inst_item.get("kind") == "instrument", f"Custom instrument missing: {inst_item}"

    # Load 24-ch Live Band Template
    page.locator('[data-testid="library-load-band-24"]').click()
    page.wait_for_timeout(200)

    # Check iopatch strip-source-select-0 lists both factory & user items and assign uploaded WAV to CH 01
    page.locator('[data-testid="tab-iopatch"]').click()
    page.locator('[data-testid="panel-iopatch"]').wait_for(state="visible", timeout=8000)
    sel0 = page.locator('[data-testid="strip-source-select-0"]')
    sel0.wait_for(state="visible", timeout=8000)
    opt_info = sel0.evaluate(
        """el => Array.from(el.options).map(o => ({ value: o.value, text: o.text }))"""
    )
    opt_texts = " | ".join(o["text"] for o in opt_info)
    assert any("e2e_test_chord" in o["text"].lower() or wav_id in o["value"] for o in opt_info), (
        f"Uploaded WAV missing from strip-source-select-0 options: {opt_texts[:400]}"
    )
    assert any("E2E Formant Lead" in o["text"] for o in opt_info), "Custom voice missing from strip-source-select-0"
    assert any("E2E Brass Synth" in o["text"] for o in opt_info), "Custom instrument missing from strip-source-select-0"
    assert len(opt_info) >= 24, f"Expected factory + user sources (>=24 options), got {len(opt_info)}"

    wav_opt_val = next(o["value"] for o in opt_info if wav_id in o["value"] or "e2e_test_chord" in o["text"].lower())
    sel0.select_option(wav_opt_val)
    page.wait_for_timeout(150)

    # Real browser OfflineAudioContext render comparison
    audio_stats = page.evaluate(
        """async () => {
            if (typeof OfflineAudioContext !== "function") {
                throw new Error("Native OfflineAudioContext is not available");
            }
            const ctx = window.SF.getCtx();
            const eng = ctx.engine;
            if (!eng || typeof eng.renderOffline !== "function") {
                throw new Error("SF.getCtx().engine.renderOffline missing");
            }
            const A = window.SF.acoustics;

            function makeBaseSnap() {
                const snap = JSON.parse(JSON.stringify(ctx.snapshot));
                for (let i = 0; i < snap.strips.length; i++) {
                    snap.strips[i].mute = i !== 0;
                    snap.strips[i].lrAssign = i === 0;
                    snap.strips[i].pafl = false;
                    snap.strips[i].fader = i === 0 ? 0 : -60;
                    snap.strips[i].gain = 28;
                    snap.strips[i].pan = 0;
                    snap.strips[i].hpf = false;
                    snap.strips[i].peqEnabled = false;
                    snap.strips[i].compEnabled = false;
                    snap.strips[i].delayEnabled = false;
                }
                if (snap.busMasters && snap.busMasters.LR) {
                    snap.busMasters.LR.mute = false;
                    snap.busMasters.LR.fader = 0;
                }
                if (snap.busMasters && snap.busMasters.M1) {
                    snap.busMasters.M1.mute = true;
                }
                if (snap.busMasters && snap.busMasters.MTX1) {
                    snap.busMasters.MTX1.mute = true;
                }
                return snap;
            }

            function calcStats(res) {
                const L = res.left, R = res.right;
                let sumL = 0, sumR = 0, peak = 0;
                const len = Math.min(L.length, R.length);
                for (let i = 0; i < len; i++) {
                    const lv = L[i], rv = R[i];
                    if (!Number.isFinite(lv) || !Number.isFinite(rv)) {
                        throw new Error("Non-finite PCM sample in OfflineAudioContext output");
                    }
                    sumL += lv * lv;
                    sumR += rv * rv;
                    const a = Math.max(Math.abs(lv), Math.abs(rv));
                    if (a > peak) peak = a;
                }
                const rmsL = Math.sqrt(sumL / len);
                const rmsR = Math.sqrt(sumR / len);
                // Tail RMS (last 35% of buffer) highlights reverb decay
                const tailStart = Math.floor(len * 0.65);
                let tailSum = 0;
                for (let i = tailStart; i < len; i++) {
                    tailSum += 0.5 * (L[i] * L[i] + R[i] * R[i]);
                }
                const tailRms = Math.sqrt(tailSum / Math.max(1, len - tailStart));
                return { len, rmsL, rmsR, peak, tailRms, engineBackend: res.meta && res.meta.engine };
            }

            function diffRms(a, b) {
                const len = Math.min(a.left.length, b.left.length);
                let s = 0;
                for (let i = 0; i < len; i++) {
                    const dl = a.left[i] - b.left[i];
                    const dr = a.right[i] - b.right[i];
                    s += 0.5 * (dl * dl + dr * dr);
                }
                return Math.sqrt(s / Math.max(1, len));
            }

            // Synthesize a 440 Hz tone buffer for deterministic PEQ & room tests
            const sr = 44100;
            const tmpCtx = new OfflineAudioContext(2, Math.floor(sr * 1.0), sr);
            const toneBuf = tmpCtx.createBuffer(2, Math.floor(sr * 1.0), sr);
            const ch0 = toneBuf.getChannelData(0);
            const ch1 = toneBuf.getChannelData(1);
            for (let i = 0; i < ch0.length; i++) {
                // Burst for first 0.35s so cathedral reverb tail stands out clearly in tailRms
                const env = i < sr * 0.35 ? 1.0 : 0.0;
                const val = env * 0.5 * (Math.sin(2 * Math.PI * 440 * i / sr) + 0.35 * Math.sin(2 * Math.PI * 1000 * i / sr));
                ch0[i] = val;
                ch1[i] = val;
            }
            const bufSpec = { 0: { kind: "buffer", name: "e2e_burst", buffer: toneBuf, gainDb: 0, rate: 1 } };

            const studioScene = A.createDefaultAcousticScene("studio_live", ctx.snapshot.strips);
            const cathedralScene = A.createDefaultAcousticScene("cathedral", ctx.snapshot.strips);
            const snapFlat = makeBaseSnap();

            // (a) Dry/flat studio vs cathedral reverb room
            const rStudioDry = await eng.renderOffline({
                durationSec: 1.0, sampleRate: sr, scene: studioScene, snapshot: snapFlat,
                stripSources: bufSpec, roomSimEnabled: false, seed: 42
            });
            const rCathedralWet = await eng.renderOffline({
                durationSec: 1.0, sampleRate: sr, scene: cathedralScene, snapshot: snapFlat,
                stripSources: bufSpec, roomSimEnabled: true, seed: 42
            });

            // (b) Flat vs -12 dB PEQ cut @ 440 Hz AND muted strip
            const snapCut = makeBaseSnap();
            snapCut.strips[0].peqEnabled = true;
            snapCut.strips[0].peqBands[1] = { freq: 440, gain: -12, q: 1.8, type: "peaking" };
            const rCut = await eng.renderOffline({
                durationSec: 1.0, sampleRate: sr, scene: studioScene, snapshot: snapCut,
                stripSources: bufSpec, roomSimEnabled: false, seed: 42
            });

            const snapMute = makeBaseSnap();
            snapMute.strips[0].mute = true;
            const rMute = await eng.renderOffline({
                durationSec: 1.0, sampleRate: sr, scene: studioScene, snapshot: snapMute,
                stripSources: bufSpec, roomSimEnabled: false, seed: 42
            });

            return {
                studioDry: calcStats(rStudioDry),
                cathedralWet: calcStats(rCathedralWet),
                peqCut: calcStats(rCut),
                muted: calcStats(rMute),
                roomDiffRms: diffRms(rStudioDry, rCathedralWet),
                peqDiffRms: diffRms(rStudioDry, rCut),
            };
        }"""
    )
    assert audio_stats["studioDry"]["rmsL"] > 1e-4 and audio_stats["studioDry"]["rmsR"] > 1e-4, audio_stats
    assert audio_stats["cathedralWet"]["rmsL"] > 1e-4 and audio_stats["cathedralWet"]["rmsR"] > 1e-4, audio_stats
    assert audio_stats["cathedralWet"]["tailRms"] > audio_stats["studioDry"]["tailRms"] + 1e-3, (
        f"Expected cathedral reverb tail > dry studio tail: {audio_stats}"
    )
    assert audio_stats["roomDiffRms"] > 1e-3, f"Room diff RMS too small: {audio_stats}"
    assert audio_stats["peqCut"]["rmsL"] < audio_stats["studioDry"]["rmsL"] * 0.65, (
        f"Expected -12 dB PEQ cut @ 440 Hz to reduce RMS substantially: {audio_stats}"
    )
    assert audio_stats["peqDiffRms"] > 1e-3, f"PEQ diff RMS too small: {audio_stats}"
    assert audio_stats["muted"]["rmsL"] < 1e-6 and audio_stats["muted"]["rmsR"] < 1e-6, (
        f"Expected muted strip to output silence: {audio_stats}"
    )

    # Verify library ZIP export
    z_status, z_hdrs, z_body = http_request(f"{base_url}/api/library/export")
    assert z_status == 200, f"GET /api/library/export returned {z_status}"
    assert z_body[:4] == b"PK\x03\x04", f"Library export is not a ZIP: magic={z_body[:4]!r}"
    with zipfile.ZipFile(io.BytesIO(z_body), "r") as zf:
        names = zf.namelist()
        assert "manifest.json" in names, f"manifest.json missing from library export: {names}"
        manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
        assert len(manifest.get("items", [])) >= 3, f"Expected >=3 items in exported manifest: {manifest}"

    return {
        "wavId": wav_id,
        "rangeStatus": r_status,
        "exportZipBytes": len(z_body),
        "studioDryRmsL": round(audio_stats["studioDry"]["rmsL"], 5),
        "cathedralTailRms": round(audio_stats["cathedralWet"]["tailRms"], 5),
        "peqCutRmsL": round(audio_stats["peqCut"]["rmsL"], 5),
        "mutedRmsL": round(audio_stats["muted"]["rmsL"], 6),
        "engineBackend": audio_stats["studioDry"].get("engineBackend"),
    }


def check_3_acoustics_and_venue3d(page: Any) -> Dict[str, Any]:
    page.locator('[data-testid="tab-acoustics"]').click()
    page.locator('[data-testid="panel-acoustics"]').wait_for(state="visible", timeout=8000)

    # Verify 4 canvases have non-zero width/height and layout box
    canvas_ids = [
        "acoustics-rt60-canvas",
        "acoustics-ir-canvas",
        "acoustics-polar-canvas",
        "acoustics-spl-canvas",
    ]
    canvas_dims: Dict[str, Dict[str, float]] = {}
    for cid in canvas_ids:
        el = page.locator(f'[data-testid="{cid}"]')
        el.wait_for(state="visible", timeout=8000)
        dims = el.evaluate(
            """c => {
                const r = c.getBoundingClientRect();
                return { width: c.width, height: c.height, rectW: r.width, rectH: r.height };
            }"""
        )
        assert dims["width"] > 0 and dims["height"] > 0 and dims["rectW"] > 0 and dims["rectH"] > 0, (
            f"Canvas {cid} has zero dimensions: {dims}"
        )
        canvas_dims[cid] = dims

    # Room presets: club -> cathedral -> studio_live
    preset_sel = page.locator('[data-testid="acoustics-room-preset"]')
    rt60_by_preset: Dict[str, float] = {}
    for preset in ("club", "cathedral", "studio_live"):
        preset_sel.select_option(preset)
        page.wait_for_timeout(180)
        rt60_val = float(page.evaluate("() => window.SF.getCtx().metrics.rt60"))
        rt60_by_preset[preset] = rt60_val
    assert rt60_by_preset["cathedral"] > rt60_by_preset["club"] > rt60_by_preset["studio_live"], (
        f"Unexpected RT60 ordering: {rt60_by_preset}"
    )

    # Material floor change updates RT60 physically
    preset_sel.select_option("club")
    page.wait_for_timeout(150)
    floor_sel = page.locator('[data-testid="acoustics-material-floor"]')
    floor_sel.select_option("concrete_bare")
    page.wait_for_timeout(150)
    rt60_concrete = float(page.evaluate("() => window.SF.getCtx().metrics.rt60"))
    floor_sel.select_option("carpet_thick_pad")
    page.wait_for_timeout(150)
    rt60_carpet = float(page.evaluate("() => window.SF.getCtx().metrics.rt60"))
    assert rt60_carpet < rt60_concrete, f"Expected carpet RT60 < concrete RT60: {rt60_carpet} vs {rt60_concrete}"

    # Mic polar pattern change on CH 04 (strip idx 3): sm58 -> c414_omni -> sm58
    # Route CH 04 into active M1 wedge so gbfDb sits in the physical feedback range (not clamped at 48 dB).
    page.evaluate(
        """() => {
            const ctx = window.SF.getCtx();
            ctx.applyControl({ control: "bus_mute", bus: "M1", mute: false }, "ui");
            ctx.applyControl({ control: "bus_fader", bus: "M1", db: 0 }, "ui");
            ctx.applyControl({ control: "mute", ch: 3, mute: false }, "ui");
            ctx.applyControl({ control: "fader", ch: 3, db: 0 }, "ui");
            ctx.applyControl({ control: "send", ch: 3, bus: "M1", db: 0 }, "ui");
        }"""
    )
    page.wait_for_timeout(150)
    mic3 = page.locator('[data-testid="acoustics-mic-select-3"]')
    mic3.select_option("sm58")
    page.wait_for_timeout(180)
    gbf_sm58 = float(page.evaluate("() => window.SF.getCtx().metrics.gbfDb"))
    mic3.select_option("c414_omni")
    page.wait_for_timeout(180)
    gbf_omni = float(page.evaluate("() => window.SF.getCtx().metrics.gbfDb"))
    mic3.select_option("sm58")
    page.wait_for_timeout(180)
    gbf_sm58_back = float(page.evaluate("() => window.SF.getCtx().metrics.gbfDb"))
    assert abs(gbf_omni - gbf_sm58) > 0.05, f"Expected mic polar change to affect gbfDb: sm58={gbf_sm58}, omni={gbf_omni}"
    assert abs(gbf_sm58_back - gbf_sm58) < 0.05, f"Expected sm58 restore to match baseline: {gbf_sm58} vs {gbf_sm58_back}"

    # Listener switching: foh -> wedge -> balcony
    listener_metrics: Dict[str, Dict[str, Any]] = {}
    for lst in ("foh", "wedge", "balcony"):
        page.locator(f'[data-testid="acoustics-listener-{lst}"]').click()
        page.wait_for_timeout(180)
        info = page.evaluate(
            """(expected) => {
                const ctx = window.SF.getCtx();
                const sc = ctx.acousticScene;
                const spk = sc.speakers[0];
                const lObj = sc.listeners[ctx.listener] || sc.listeners.foh;
                const ir = window.SF.acoustics.generateIR({
                    room: sc.room,
                    source: { x: spk.pos.x, y: spk.pos.y, z: spk.pos.z, speakerId: spk.speakerId, aim: spk.aim },
                    listener: lObj,
                    sampleRate: 16000,
                    maxOrder: 3,
                    durationSec: 0.9,
                    seed: 1337
                });
                return { listener: ctx.listener, directMs: ir.meta.directMs, c80: ir.meta.c80 };
            }""",
            lst,
        )
        assert info["listener"] == lst, f"Listener did not switch to {lst}: {info}"
        listener_metrics[lst] = info
    assert listener_metrics["foh"]["directMs"] != listener_metrics["balcony"]["directMs"] or (
        listener_metrics["foh"]["c80"] != listener_metrics["balcony"]["c80"]
    ), f"Expected IR metrics to change across listeners: {listener_metrics}"
    assert listener_metrics["wedge"]["directMs"] != listener_metrics["foh"]["directMs"], (
        f"Expected wedge vs foh directMs to differ: {listener_metrics}"
    )

    # Venue 3D WebGL check
    page.locator('[data-testid="tab-venue"]').click()
    page.locator('[data-testid="panel-venue"]').wait_for(state="visible", timeout=8000)
    page.wait_for_timeout(350)
    gl_dims = page.locator('[data-testid="venue-3d-mount"] canvas').evaluate(
        """c => {
            const r = c.getBoundingClientRect();
            return { width: c.width, height: c.height, rectW: r.width, rectH: r.height };
        }"""
    )
    assert gl_dims["width"] > 0 and gl_dims["height"] > 0, f"Venue3D WebGL canvas zero dimensions: {gl_dims}"
    ac_status = (page.locator('[data-testid="acoustic-status"]').inner_text() or "").strip()
    assert len(ac_status) > 0, "acoustic-status badge empty"

    # Auto-notch improves gbfDb during a ring-out drill even when LR geqCuts stays flat!
    page.evaluate(
        """() => {
            const ctx = window.SF.getCtx();
            ctx.setRingDrillActive(true);
            ctx.applyControl({ control: "bus_mute", bus: "M1", mute: false }, "ui");
            ctx.applyControl({ control: "bus_fader", bus: "M1", db: 4 }, "ui");
            ctx.applyControl({ control: "mute", ch: 3, mute: false }, "ui");
            ctx.applyControl({ control: "send", ch: 3, bus: "M1", db: 6 }, "ui");
        }"""
    )
    page.wait_for_timeout(200)
    page.locator('[data-testid="tab-acoustics"]').click()
    page.locator('[data-testid="panel-acoustics"]').wait_for(state="visible", timeout=8000)
    page.wait_for_timeout(150)

    before = page.evaluate(
        """() => {
            const ctx = window.SF.getCtx();
            const lr = (ctx.snapshot.busMasters.LR && ctx.snapshot.busMasters.LR.geqCuts) || {};
            const lrNonZero = Object.values(lr).filter(v => Math.abs(Number(v) || 0) > 0.01).length;
            return {
                gbfDb: ctx.metrics.gbfDb,
                lrNonZero,
                worstSpeakerId: ctx.metrics.worstSpeakerId,
            };
        }"""
    )
    assert before["lrNonZero"] == 0, f"Expected LR geqCuts to start flat before auto-notch: {before}"
    page.locator('[data-testid="acoustics-auto-notch"]').click()
    page.wait_for_timeout(250)
    after = page.evaluate(
        """() => {
            const ctx = window.SF.getCtx();
            const lr = (ctx.snapshot.busMasters.LR && ctx.snapshot.busMasters.LR.geqCuts) || {};
            const m1 = (ctx.snapshot.busMasters.M1 && ctx.snapshot.busMasters.M1.geqCuts) || {};
            return {
                gbfDb: ctx.metrics.gbfDb,
                lrNonZero: Object.values(lr).filter(v => Math.abs(Number(v) || 0) > 0.01).length,
                m1NonZero: Object.values(m1).filter(v => Math.abs(Number(v) || 0) > 0.01).length,
            };
        }"""
    )
    assert after["gbfDb"] > before["gbfDb"], f"Auto-notch did not improve gbfDb: before={before}, after={after}"
    assert after["lrNonZero"] == 0, f"Expected LR geqCuts to remain flat when notching M1: {after}"
    # Clear ring drill after test
    page.evaluate("() => window.SF.getCtx().setRingDrillActive(false)")

    # Verify all 8 JBL & QSC speaker models in acoustics-speaker-select-0 and SF.acoustics.SPEAKERS
    spk0 = page.locator('[data-testid="acoustics-speaker-select-0"]')
    spk0.wait_for(state="visible", timeout=5000)
    spk0_vals = spk0.evaluate("el => Array.from(el.options).map(o => o.value)")
    for sid in JBL_QSC_SPEAKER_IDS:
        assert sid in spk0_vals, f"JBL/QSC speaker {sid} missing from acoustics-speaker-select-0: {spk0_vals}"

    spk_curves = page.evaluate(
        """(ids) => {
            const A = window.SF.acoustics;
            const freqs = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
            const out = {};
            const sigs = new Set();
            for (const id of ids) {
                const sp = A.SPEAKERS && A.SPEAKERS[id];
                if (!sp) throw new Error("Missing SF.acoustics.SPEAKERS[" + id + "]");
                const axis = Array.from(A.speakerAxisResponse(id, freqs) || []);
                const off = Array.from(A.speakerOffAxisDb(id, { azimuthDeg: 45, elevationDeg: 15, freqsHz: freqs }) || []);
                if (axis.length !== freqs.length || off.length !== freqs.length) {
                    throw new Error("Invalid response array for " + id);
                }
                for (let i = 0; i < freqs.length; i++) {
                    if (!Number.isFinite(axis[i]) || !Number.isFinite(off[i])) {
                        throw new Error("Non-finite response value for " + id);
                    }
                }
                const sig = axis.map(v => v.toFixed(2)).join(",") + "|" + off.map(v => v.toFixed(2)).join(",");
                sigs.add(sig);
                out[id] = { name: sp.name, maxSplDb: sp.maxSplDb, axis1k: axis[4], off45_4k: off[6] };
            }
            return { count: ids.length, distinctCount: sigs.size, models: out };
        }""",
        JBL_QSC_SPEAKER_IDS,
    )
    assert spk_curves["distinctCount"] == len(JBL_QSC_SPEAKER_IDS), (
        f"Expected {len(JBL_QSC_SPEAKER_IDS)} distinct speakerAxisResponse/speakerOffAxisDb curves, got {spk_curves}"
    )

    return {
        "rt60ByPreset": rt60_by_preset,
        "rt60ConcreteVsCarpet": [rt60_concrete, rt60_carpet],
        "gbfSm58VsOmni": [gbf_sm58, gbf_omni],
        "listeners": listener_metrics,
        "venueCanvas": gl_dims,
        "autoNotchGbf": [before["gbfDb"], after["gbfDb"]],
        "m1NotchedBands": after["m1NonZero"],
        "jblQscSpeakersDistinct": spk_curves["distinctCount"],
    }


def check_4_telemetry_scorecard_and_share(
    page: Any,
    context: Any,
    base_url: str,
    errors: ErrorCollector,
) -> Dict[str, Any]:
    page.locator('[data-testid="tab-scorecard"]').click()
    page.locator('[data-testid="panel-scorecard"]').wait_for(state="visible", timeout=8000)

    page.locator('[data-testid="rec-indicator"]').wait_for(state="visible", timeout=5000)
    page.locator('[data-testid="live-score"]').wait_for(state="visible", timeout=5000)

    xss_name = "Show <script>window.__xss=1</script> Test"
    page.locator('[data-testid="rec-name-input"]').fill(xss_name)
    page.locator('[data-testid="rec-start"]').click()
    page.wait_for_timeout(150)

    page.locator('[data-testid="rec-marker-input"]').fill("Intro Cue 1")
    page.locator('[data-testid="rec-marker-btn"]').click()

    # Make console fader/EQ moves
    page.evaluate(
        """() => {
            window.SF.applyControl({ control: "fader", ch: 0, db: -2.0 }, "ui");
            window.SF.applyControl({ control: "peq_in", ch: 0, enabled: true }, "ui");
            window.SF.applyControl({ control: "peq_gain", ch: 0, band: 1, gain: -3.5 }, "ui");
            window.SF.applyControl({ control: "fader", ch: 3, db: 0.0 }, "ui");
        }"""
    )
    page.wait_for_timeout(1600)  # collect ~16 samples @ 10 Hz
    page.locator('[data-testid="rec-stop"]').click()
    page.wait_for_timeout(350)

    # Check overall score and all 9 category cards
    overall_txt = (page.locator('[data-testid="score-overall"]').inner_text() or "").strip()
    assert len(overall_txt) > 0, "score-overall text is empty"
    for ck in SCORE_CATEGORIES:
        cat_el = page.locator(f'[data-testid="score-cat-{ck}"]')
        cat_el.wait_for(state="visible", timeout=5000)
        assert len((cat_el.inner_text() or "").strip()) > 0, f"Empty score-cat-{ck}"

    # Verify saved run in UI run-list and backend GET /api/telemetry
    run_list_txt = page.locator('[data-testid="run-list"]').inner_text()
    assert "Show <script>window.__xss=1</script> Test" in run_list_txt, (
        f"Saved run missing from run-list: {run_list_txt[:300]}"
    )

    saved_run = None
    deadline = time.time() + 10.0
    while time.time() < deadline:
        st, _, body = http_request(f"{base_url}/api/telemetry")
        assert st == 200, f"GET /api/telemetry returned {st}"
        runs = json.loads(body.decode("utf-8")).get("runs", [])
        saved_run = next((r for r in runs if r.get("name") == xss_name), None)
        if saved_run:
            break
        time.sleep(0.2)
    assert saved_run is not None, "Saved telemetry run did not persist to GET /api/telemetry"
    run_id = str(saved_run["id"])
    assert int(saved_run.get("sampleCount", 0)) >= 8, f"Expected >=8 10Hz samples: {saved_run}"

    # Timeline scrubber updates playhead readout
    scrubber = page.locator('[data-testid="timeline-scrubber"]')
    max_idx = int(scrubber.get_attribute("max") or "0")
    assert max_idx >= 1, f"Expected scrubber max >= 1, got {max_idx}"
    scrubber.fill(str(max_idx))
    scrubber.dispatch_event("input")
    page.wait_for_timeout(150)
    playhead_txt = page.locator("div.sf-sc-inset").filter(has=scrubber).inner_text()
    assert not re.search(r"\b0\.00s\b", playhead_txt), (
        f"Timeline scrubber did not advance playhead readout: {playhead_txt!r}"
    )

    # Exports: json, csv, html
    ej_st, _, ej_body = http_request(f"{base_url}/api/telemetry/{run_id}/export?format=json")
    assert ej_st == 200, f"JSON export returned {ej_st}"
    ej_data = json.loads(ej_body.decode("utf-8"))
    assert ej_data.get("schema") == "sonicforge.telemetry/1", f"Bad export schema: {ej_data.get('schema')}"

    ec_st, _, ec_body = http_request(f"{base_url}/api/telemetry/{run_id}/export?format=csv")
    assert ec_st == 200, f"CSV export returned {ec_st}"
    csv_lines = [ln for ln in ec_body.decode("utf-8").splitlines() if ln.strip()]
    assert len(csv_lines) >= 2 and "masterL" in csv_lines[0], f"Bad CSV export: {csv_lines[:2]}"

    eh_st, _, eh_body = http_request(f"{base_url}/api/telemetry/{run_id}/export?format=html")
    assert eh_st == 200, f"HTML export returned {eh_st}"
    eh_text = eh_body.decode("utf-8").lower()
    assert "<html" in eh_text and "<svg" in eh_text, "HTML export missing <html> or inline <svg>"

    # Share link & XSS safety in second Playwright page
    page.locator('[data-testid="run-share"]').click()
    share_input = page.locator('[data-testid="run-share-url"]')
    share_input.wait_for(state="visible", timeout=8000)
    share_path = share_input.input_value().strip()
    assert share_path.startswith("/share/"), f"Unexpected share URL: {share_path!r}"

    share_page = context.new_page()
    errors.attach(share_page, "share_report")
    try:
        share_page.goto(base_url + share_path, wait_until="domcontentloaded", timeout=15000)
        xss_type = share_page.evaluate("() => typeof window.__xss")
        assert xss_type == "undefined", f"XSS executed in share report! typeof window.__xss={xss_type!r}"
        body_html = share_page.content()
        assert "<script>window.__xss=1</script>" not in body_html, (
            "Unescaped <script> tag found in share report HTML!"
        )
        assert "&lt;script&gt;window.__xss=1&lt;/script&gt;" in body_html, (
            "Expected escaped XSS probe text in share report HTML"
        )
        svg_count = share_page.locator("svg").count()
        assert svg_count >= 1, f"Expected inline SVG chart in share report, found {svg_count}"
        share_text = (share_page.inner_text("body") or "").strip()
        assert "Gain Staging" in share_text or "gainStaging" in share_text, (
            "Expected category breakdown in share report"
        )
    finally:
        share_page.close()

    return {
        "runId": run_id,
        "sampleCount": saved_run.get("sampleCount"),
        "overall": overall_txt,
        "sharePath": share_path,
        "xssBlocked": True,
        "svgCount": svg_count,
    }


def check_5_coach_and_persistence(page: Any, base_url: str) -> Dict[str, Any]:
    page.locator('[data-testid="tab-coach"]').click()
    page.locator('[data-testid="panel-coach"]').wait_for(state="visible", timeout=8000)
    page.wait_for_timeout(200)

    # 1. EQ Lessons
    page.locator('[data-testid="coach-mode-lessons"]').click()
    lessons_txt = page.locator('[data-testid="panel-coach"]').inner_text()
    assert "eq curriculum" in lessons_txt.lower(), f"EQ Curriculum missing: {lessons_txt[:300]}"

    # 2. Sweep Hunter + duplicate-lock guard
    page.locator('[data-testid="coach-mode-sweep"]').click()
    sweep_lock = page.locator('[data-testid="coach-sweep-lock"]')
    sweep_lock.wait_for(state="visible", timeout=5000)
    sweep_lock.click()
    page.wait_for_timeout(150)
    xp_after_sweep_1 = parse_xp(page.locator('[data-testid="coach-xp"]').inner_text())
    assert sweep_lock.is_disabled(), "Expected coach-sweep-lock to be disabled after locking"
    # Force a second click + Enter keydown + pure API duplicate guard check
    sweep_lock.click(force=True)
    page.keyboard.press("Enter")
    dup_sweep = page.evaluate("() => window.SF.coach.gradeSweep(300, 300, true).duplicate === true")
    assert dup_sweep, "SF.coach.gradeSweep duplicate guard failed"
    page.wait_for_timeout(150)
    xp_after_sweep_2 = parse_xp(page.locator('[data-testid="coach-xp"]').inner_text())
    assert xp_after_sweep_2 == xp_after_sweep_1, (
        f"Sweep duplicate lock changed XP: {xp_after_sweep_1} -> {xp_after_sweep_2}"
    )

    # 3. Pitch & Unison Lab + duplicate-lock guard
    page.locator('[data-testid="coach-mode-pitch"]').click()
    page.get_by_role("button", name=re.compile("Unison Beatless Tuner Lab")).click()
    uni_lock = page.locator('[data-testid="coach-unison-lock"]')
    uni_lock.wait_for(state="visible", timeout=5000)
    uni_lock.click()
    page.wait_for_timeout(150)
    xp_after_uni_1 = parse_xp(page.locator('[data-testid="coach-xp"]').inner_text())
    assert uni_lock.is_disabled(), "Expected coach-unison-lock to be disabled after locking"
    uni_lock.click(force=True)
    page.keyboard.press("Enter")
    dup_uni = page.evaluate("() => window.SF.coach.gradeUnison(440, 440, true).duplicate === true")
    assert dup_uni, "SF.coach.gradeUnison duplicate guard failed"
    page.wait_for_timeout(150)
    xp_after_uni_2 = parse_xp(page.locator('[data-testid="coach-xp"]').inner_text())
    assert xp_after_uni_2 == xp_after_uni_1, (
        f"Unison duplicate lock changed XP: {xp_after_uni_1} -> {xp_after_uni_2}"
    )

    # 4. Blind Quiz + [W] Show-Me-Why + [H] Blind Mode
    page.locator('[data-testid="coach-mode-quiz"]').click()
    page.locator('[data-testid="coach-answer-0"]').wait_for(state="visible", timeout=5000)
    page.locator('[data-testid="coach-answer-0"]').click()
    page.wait_for_timeout(150)
    # Click outside any input and press W for Show-Me-Why
    page.locator('[data-testid="coach-xp"]').click()
    page.keyboard.press("w")
    page.locator(".sf-co-why").wait_for(state="visible", timeout=5000)
    # Press H for Blind Mode, verify banner, press H again to exit
    page.wait_for_timeout(150)
    page.keyboard.press("h")
    page.locator(".sf-co-blind-box").first.wait_for(state="visible", timeout=5000)
    page.wait_for_timeout(150)
    page.keyboard.press("h")
    page.wait_for_timeout(150)
    assert page.locator(".sf-co-blind-box").count() == 0, "Blind mode did not toggle off on second [H]"

    # 5. Ref & Mix Analyzer: bounce real 24-ch console mix via renderOffline
    page.locator('[data-testid="coach-mode-refmatch"]').click()
    bounce_btn = page.locator('[data-testid="coach-bounce-mix"]')
    bounce_btn.wait_for(state="visible", timeout=5000)
    bounce_btn.click()
    deadline = time.time() + 15.0
    while time.time() < deadline:
        txt = page.locator('[data-testid="panel-coach"]').inner_text()
        if "console 24-ch bounce" in txt.lower() and "dbfs" in txt.lower():
            break
        time.sleep(0.2)
    ref_txt = page.locator('[data-testid="panel-coach"]').inner_text()
    assert "console 24-ch bounce" in ref_txt.lower() and "crest" in ref_txt.lower(), (
        f"Ref bounce critique did not render: {ref_txt[:400]}"
    )

    # 6. Live Venue Ring-Out Hunt
    page.locator('[data-testid="coach-mode-ringhunt"]').click()
    page.get_by_role("button", name="Spawn Live Feedback Ring").click()
    page.wait_for_timeout(300)
    verify_btn = page.get_by_role("button", name="Verify Notch & Stop Timer")
    assert verify_btn.is_enabled(), "Expected Verify Notch & Stop Timer to be enabled during active ring-out hunt"
    verify_btn.click()
    page.wait_for_timeout(200)
    rh_txt = page.locator('[data-testid="panel-coach"]').inner_text()
    assert "true ring:" in rh_txt.lower(), f"Expected ring-out hunt grading feedback: {rh_txt[:400]}"

    xp_before_reload_txt = page.locator('[data-testid="coach-xp"]').inner_text()
    xp_before_reload = parse_xp(xp_before_reload_txt)
    assert xp_before_reload > 0, f"Expected XP > 0 after coach drills, got {xp_before_reload_txt!r}"

    # Verify backend persistence via /api/coaching/profile
    deadline = time.time() + 8.0
    persisted_xp = -1
    while time.time() < deadline:
        st, _, body = http_request(f"{base_url}/api/coaching/profile")
        if st == 200:
            prof = json.loads(body.decode("utf-8"))
            persisted_xp = int(prof.get("xp", (prof.get("profile") or {}).get("xp", 0)))
            if persisted_xp == xp_before_reload:
                break
        time.sleep(0.2)
    assert persisted_xp == xp_before_reload, (
        f"Backend /api/coaching/profile XP mismatch: backend={persisted_xp}, ui={xp_before_reload}"
    )

    # Reload browser and confirm XP persists in UI
    page.reload(wait_until="domcontentloaded", timeout=20000)
    page.locator('[data-testid="tab-coach"]').wait_for(state="visible", timeout=15000)
    page.locator('[data-testid="tab-coach"]').click()
    page.locator('[data-testid="coach-xp"]').wait_for(state="visible", timeout=8000)
    deadline = time.time() + 8.0
    xp_after_reload = 0
    while time.time() < deadline:
        xp_after_reload = parse_xp(page.locator('[data-testid="coach-xp"]').inner_text())
        if xp_after_reload == xp_before_reload:
            break
        time.sleep(0.2)
    assert xp_after_reload == xp_before_reload, (
        f"XP did not persist across reload: before={xp_before_reload}, after={xp_after_reload}"
    )

    return {
        "xpAfterSweep": xp_after_sweep_1,
        "xpAfterUnison": xp_after_uni_1,
        "xpBeforeReload": xp_before_reload,
        "xpAfterReload": xp_after_reload,
        "backendXp": persisted_xp,
    }


def check_6_io_patch_add_subtract(
    page: Any,
    dialogs: List[str],
) -> Dict[str, Any]:
    page.locator('[data-testid="tab-iopatch"]').click()
    page.locator('[data-testid="panel-iopatch"]').wait_for(state="visible", timeout=8000)
    in_count = page.locator('[data-testid="io-inputs-count"]')
    out_count = page.locator('[data-testid="io-outputs-count"]')
    in_count.wait_for(state="visible", timeout=8000)
    assert "24/24" in (in_count.inner_text() or ""), f"Expected 24/24 inputs initially, got {in_count.inner_text()!r}"
    assert "16/16" in (out_count.inner_text() or ""), f"Expected 16/16 outputs initially, got {out_count.inner_text()!r}"

    # Remove input 24/24 -> 23/24 while hardware snapshot keeps 24 strips
    page.locator('[data-testid="io-remove-input"]').click()
    page.wait_for_timeout(150)
    assert "23/24" in (in_count.inner_text() or ""), f"Expected 23/24 after io-remove-input, got {in_count.inner_text()!r}"
    hw_len = int(page.evaluate("() => window.SF.getCtx().snapshot.strips.length"))
    patch_in_len = int(page.evaluate("() => window.SF.patch.getState().activeInputs.length"))
    assert hw_len == 24, f"Expected snapshot.strips hardware length 24, got {hw_len}"
    assert patch_in_len == 23, f"Expected SF.patch activeInputs length 23, got {patch_in_len}"

    # Verify FaderDeck in Console reflects 23 active strips
    page.locator('[data-testid="tab-console"]').click()
    page.locator('[data-testid="panel-console"]').wait_for(state="visible", timeout=8000)
    page.get_by_role("button", name="All 23", exact=True).click()
    page.wait_for_timeout(180)
    visible_strips = page.locator('[data-testid^="channel-strip-"]').count()
    assert visible_strips == 23, f"Expected 23 active FaderDeck strips in All view, got {visible_strips}"
    assert page.locator('[data-testid="channel-strip-24"]').count() == 0, "Expected channel-strip-24 hidden after remove"
    hw_len_console = int(page.evaluate("() => window.SF.getCtx().snapshot.strips.length"))
    assert hw_len_console == 24, f"Hardware array mutated on Console check: {hw_len_console}"

    # Add input back 23/24 -> 24/24
    page.locator('[data-testid="tab-iopatch"]').click()
    page.locator('[data-testid="panel-iopatch"]').wait_for(state="visible", timeout=8000)
    page.locator('[data-testid="io-add-input"]').click()
    page.wait_for_timeout(150)
    assert "24/24" in (in_count.inner_text() or ""), f"Expected 24/24 after io-add-input, got {in_count.inner_text()!r}"

    # Remove output 16/16 -> 15/16 and add back -> 16/16
    page.locator('[data-testid="io-remove-output"]').click()
    page.wait_for_timeout(150)
    assert "15/16" in (out_count.inner_text() or ""), f"Expected 15/16 after io-remove-output, got {out_count.inner_text()!r}"
    page.locator('[data-testid="io-add-output"]').click()
    page.wait_for_timeout(150)
    assert "16/16" in (out_count.inner_text() or ""), f"Expected 16/16 after io-add-output, got {out_count.inner_text()!r}"

    # Per-row input remove toggle (CH 01) + non-blocking undo without window.confirm
    page.locator('[data-testid="io-row-remove-0"]').click()
    page.wait_for_timeout(150)
    assert "23/24" in (in_count.inner_text() or ""), f"Expected 23/24 after io-row-remove-0, got {in_count.inner_text()!r}"
    undo_banner = page.locator('[data-testid="io-undo-banner"]')
    undo_btn = page.locator('[data-testid="io-undo-remove"]')
    undo_banner.wait_for(state="visible", timeout=5000)
    undo_btn.wait_for(state="visible", timeout=5000)
    undo_btn.click()
    page.wait_for_timeout(150)
    assert "24/24" in (in_count.inner_text() or ""), f"Expected 24/24 after io-undo-remove, got {in_count.inner_text()!r}"
    page.locator('[data-testid="io-input-row-0"]').wait_for(state="visible", timeout=5000)

    # Per-row output remove toggle (MTX2) + non-blocking undo
    page.get_by_role("button", name="Output Buses (16/16)", exact=True).click()
    page.locator('[data-testid="io-row-remove-MTX2"]').wait_for(state="visible", timeout=5000)
    page.locator('[data-testid="io-row-remove-MTX2"]').click()
    page.wait_for_timeout(150)
    assert "15/16" in (out_count.inner_text() or ""), f"Expected 15/16 after io-row-remove-MTX2, got {out_count.inner_text()!r}"
    undo_btn.wait_for(state="visible", timeout=5000)
    undo_btn.click()
    page.wait_for_timeout(150)
    assert "16/16" in (out_count.inner_text() or ""), f"Expected 16/16 after output undo, got {out_count.inner_text()!r}"
    page.get_by_role("button", name="Inputs (24/24)", exact=True).click()

    confirm_calls = int(page.evaluate("() => Number(window.__sfConfirmCalls || 0)"))
    assert confirm_calls == 0, f"Unexpected window.confirm() calls during I/O patch add/remove: {confirm_calls}"
    assert len(dialogs) == 0, f"Unexpected browser dialogs during I/O patch add/remove: {dialogs}"

    return {
        "hardwareStrips": hw_len,
        "faderDeckActiveAfterRemove": visible_strips,
        "restoredCounts": [in_count.inner_text().strip(), out_count.inner_text().strip()],
        "confirmCalls": confirm_calls,
    }


def check_7_prepost_fader_and_mix_assign(page: Any) -> Dict[str, Any]:
    page.locator('[data-testid="tab-console"]').click()
    page.locator('[data-testid="panel-console"]').wait_for(state="visible", timeout=8000)
    page.locator('[data-testid="channel-strip-1"]').get_by_role("button", name="SEL", exact=True).click()
    page.wait_for_timeout(150)

    # Expand all 15 SEND_BUS_KEYS in SuperStrip
    expand_btn = page.locator('[data-testid="send-expand-all-0"]')
    expand_btn.wait_for(state="visible", timeout=5000)
    expand_btn.click()
    page.wait_for_timeout(150)
    for bus_key in SEND_BUS_KEYS:
        page.locator(f'[data-testid="send-assign-{bus_key}-0"]').wait_for(state="visible", timeout=5000)
        page.locator(f'[data-testid="send-prepost-{bus_key}-0"]').wait_for(state="visible", timeout=5000)
        page.locator(f'[data-testid="send-level-{bus_key}-0"]').wait_for(state="visible", timeout=5000)

    # Toggle send-prepost-M1-0 and verify snapshot.strips[0].mixPrePost.M1 updates
    pre_before = bool(page.evaluate("() => window.SF.getCtx().snapshot.strips[0].mixPrePost.M1"))
    page.locator('[data-testid="send-prepost-M1-0"]').click()
    page.wait_for_timeout(120)
    pre_after_toggle = bool(page.evaluate("() => window.SF.getCtx().snapshot.strips[0].mixPrePost.M1"))
    assert pre_after_toggle != pre_before, f"send-prepost-M1-0 did not toggle snapshot mixPrePost.M1: {pre_before} -> {pre_after_toggle}"
    page.locator('[data-testid="send-prepost-M1-0"]').click()
    page.wait_for_timeout(120)
    pre_restored = bool(page.evaluate("() => window.SF.getCtx().snapshot.strips[0].mixPrePost.M1"))
    assert pre_restored == pre_before, f"send-prepost-M1-0 failed to restore: {pre_before} vs {pre_restored}"

    # Toggle send-assign-M1-0 and verify snapshot.strips[0].mixAssigns.M1 updates
    asgn_before = bool(page.evaluate("() => window.SF.getCtx().snapshot.strips[0].mixAssigns.M1"))
    page.locator('[data-testid="send-assign-M1-0"]').click()
    page.wait_for_timeout(120)
    asgn_after_toggle = bool(page.evaluate("() => window.SF.getCtx().snapshot.strips[0].mixAssigns.M1"))
    assert asgn_after_toggle != asgn_before, f"send-assign-M1-0 did not toggle snapshot mixAssigns.M1: {asgn_before} -> {asgn_after_toggle}"
    page.locator('[data-testid="send-assign-M1-0"]').click()
    page.wait_for_timeout(120)
    asgn_restored = bool(page.evaluate("() => window.SF.getCtx().snapshot.strips[0].mixAssigns.M1"))
    assert asgn_restored == asgn_before, f"send-assign-M1-0 failed to restore: {asgn_before} vs {asgn_restored}"

    # Collapse back to Quick 3
    expand_btn.click()

    # Verify engineHelpers.computeSendGainLin + acoustics.computeAcousticsV2 PRE/POST/assign/mute parity
    parity = page.evaluate(
        """() => {
            const ctx = window.SF.getCtx();
            const H = window.SF.engineHelpers;
            const A = window.SF.acoustics;
            if (!H || typeof H.computeSendGainLin !== "function") {
                throw new Error("SF.engineHelpers.computeSendGainLin missing");
            }
            if (!A || typeof A.computeAcousticsV2 !== "function") {
                throw new Error("SF.acoustics.computeAcousticsV2 missing");
            }
            function makeCase(opts) {
                const snap = JSON.parse(JSON.stringify(ctx.snapshot));
                for (let i = 0; i < snap.strips.length; i++) {
                    snap.strips[i].mute = i !== 0;
                    snap.strips[i].fader = -60;
                    snap.strips[i].sends.M1 = -60;
                }
                const s0 = snap.strips[0];
                s0.mute = Boolean(opts.mute);
                s0.fader = opts.fader;
                s0.gain = 28;
                s0.lrAssign = true;
                s0.sends.M1 = 0;
                s0.mixPrePost.M1 = Boolean(opts.pre);
                s0.mixAssigns.M1 = Boolean(opts.assigned);
                snap.busMasters.M1.mute = false;
                snap.busMasters.M1.fader = 0;
                snap.busMasters.LR.mute = false;
                snap.busMasters.LR.fader = 0;

                const scene = A.createDefaultAcousticScene("club", snap.strips);
                const m0Idx = scene.mics.findIndex(m => m && m.stripId === 0);
                const mic0 = {
                    id: "mic-0",
                    micId: "sm58",
                    stripId: 0,
                    pos: { x: 0, y: 1.5, z: -3.2 },
                    aim: { az: 180, el: 0 },
                    sourceDistM: 0.1
                };
                if (m0Idx >= 0) scene.mics[m0Idx] = mic0;
                else scene.mics.unshift(mic0);

                const gainLin = H.computeSendGainLin(s0, "M1", 0.14);
                const ac = A.computeAcousticsV2({
                    scene,
                    strips: snap.strips,
                    busMasters: snap.busMasters,
                    ringDrillActive: false
                });
                const m1Entries = (ac.feedbackMatrix && ac.feedbackMatrix.entries || []).filter(
                    e => e.stripId === 0 && e.bus === "M1"
                );
                return {
                    gainLin,
                    wedgeSpl: ac.wedgeSpl,
                    gbfDb: ac.gbfDb,
                    loopGain: ac.loopGain,
                    m1EntryCount: m1Entries.length,
                    m1HasPre: m1Entries.some(e => e.isPre === true),
                    m1HasPost: m1Entries.some(e => e.isPre === false),
                };
            }
            return {
                preFaderDown: makeCase({ pre: true, assigned: true, fader: -60, mute: false }),
                postFaderDown: makeCase({ pre: false, assigned: true, fader: -60, mute: false }),
                postFaderUp: makeCase({ pre: false, assigned: true, fader: 0, mute: false }),
                unassignedPre: makeCase({ pre: true, assigned: false, fader: 0, mute: false }),
                unassignedPost: makeCase({ pre: false, assigned: false, fader: 0, mute: false }),
                mutedPre: makeCase({ pre: true, assigned: true, fader: 0, mute: true }),
            };
        }"""
    )

    assert parity["preFaderDown"]["gainLin"] > 0.05, f"PRE @ -60 should stay active: {parity}"
    assert parity["preFaderDown"]["wedgeSpl"] > 55, f"PRE @ -60 should drive M1 wedge: {parity}"
    assert parity["preFaderDown"]["m1EntryCount"] > 0 and parity["preFaderDown"]["m1HasPre"], (
        f"PRE @ -60 should keep M1 feedback loop active: {parity}"
    )

    assert parity["postFaderDown"]["gainLin"] == 0, f"POST @ -60 should cut M1 send: {parity}"
    assert parity["postFaderDown"]["wedgeSpl"] == 55, f"POST @ -60 should drop wedge to floor 55: {parity}"
    assert parity["postFaderDown"]["m1EntryCount"] == 0, f"POST @ -60 should silence M1 feedback loop: {parity}"

    assert parity["postFaderUp"]["gainLin"] > 0.05 and parity["postFaderUp"]["wedgeSpl"] > 55, (
        f"POST @ 0 dB should be active: {parity}"
    )
    assert parity["unassignedPre"]["gainLin"] == 0 and parity["unassignedPre"]["wedgeSpl"] == 55 and parity["unassignedPre"]["m1EntryCount"] == 0, (
        f"mixAssigns.M1=false must silence PRE: {parity}"
    )
    assert parity["unassignedPost"]["gainLin"] == 0 and parity["unassignedPost"]["wedgeSpl"] == 55 and parity["unassignedPost"]["m1EntryCount"] == 0, (
        f"mixAssigns.M1=false must silence POST: {parity}"
    )
    assert parity["mutedPre"]["gainLin"] == 0 and parity["mutedPre"]["wedgeSpl"] == 55 and parity["mutedPre"]["m1EntryCount"] == 0, (
        f"Qu-24 Mute rule: muted CH1 must silence PRE send: {parity}"
    )

    return {
        "expandedBuses": len(SEND_BUS_KEYS),
        "preWedgeSpl": parity["preFaderDown"]["wedgeSpl"],
        "postDownWedgeSpl": parity["postFaderDown"]["wedgeSpl"],
        "unassignedPreWedgeSpl": parity["unassignedPre"]["wedgeSpl"],
        "preGainLin": round(parity["preFaderDown"]["gainLin"], 4),
    }


def check_8_shure_lav_mics(page: Any) -> Dict[str, Any]:
    # 1. I/O Patch strip-mic-select-0
    page.locator('[data-testid="tab-iopatch"]').click()
    page.locator('[data-testid="panel-iopatch"]').wait_for(state="visible", timeout=8000)
    io_sel = page.locator('[data-testid="strip-mic-select-0"]')
    io_sel.wait_for(state="visible", timeout=8000)
    io_vals = io_sel.evaluate("el => Array.from(el.options).map(o => o.value)")
    for mid in SHURE_CHECK_IDS:
        assert mid in io_vals, f"Shure lav {mid} missing in strip-mic-select-0"
        io_sel.select_option(mid)
        page.wait_for_timeout(80)
        cur_mid = page.evaluate(
            """() => {
                const m = window.SF.getCtx().acousticScene.mics.find(x => x && x.stripId === 0);
                return m ? { micId: m.micId, worn: m.worn } : null;
            }"""
        )
        assert cur_mid and cur_mid["micId"] == mid and cur_mid["worn"] is True, (
            f"I/O Patch failed to set {mid} as worn mic: {cur_mid}"
        )

    # 1b. Verify Shure Push-to-Talk Podium mics in strip-mic-select-0
    for pid in PODIUM_CHECK_IDS:
        assert pid in io_vals, f"Shure podium mic {pid} missing in strip-mic-select-0"
        io_sel.select_option(pid)
        page.wait_for_timeout(80)
        cur_podium = page.evaluate(
            """() => {
                const m = window.SF.getCtx().acousticScene.mics.find(x => x && x.stripId === 0);
                return m ? { micId: m.micId, pushToTalk: m.pushToTalk } : null;
            }"""
        )
        assert cur_podium and cur_podium["micId"] == pid, (
            f"I/O Patch failed to select podium mic {pid}: {cur_podium}"
        )

    # 2. Console SuperStrip superstrip-mic-select-0
    page.locator('[data-testid="tab-console"]').click()
    page.locator('[data-testid="panel-console"]').wait_for(state="visible", timeout=8000)
    page.locator('[data-testid="channel-strip-1"]').get_by_role("button", name="SEL", exact=True).click()
    ss_sel = page.locator('[data-testid="superstrip-mic-select-0"]')
    ss_sel.wait_for(state="visible", timeout=8000)
    ss_vals = ss_sel.evaluate("el => Array.from(el.options).map(o => o.value)")
    for mid in SHURE_CHECK_IDS:
        assert mid in ss_vals, f"Shure lav {mid} missing in superstrip-mic-select-0"
    ss_sel.select_option("shure_wl184")
    page.wait_for_timeout(120)
    ss_mid = page.evaluate(
        """() => {
            const m = window.SF.getCtx().acousticScene.mics.find(x => x && x.stripId === 0);
            return m ? m.micId : null;
        }"""
    )
    assert ss_mid == "shure_wl184", f"SuperStrip failed to update strip 0 mic to shure_wl184: {ss_mid}"

    # 3. Acoustic Lab acoustics-mic-select-0
    page.locator('[data-testid="tab-acoustics"]').click()
    page.locator('[data-testid="panel-acoustics"]').wait_for(state="visible", timeout=8000)
    ac_sel = page.locator('[data-testid="acoustics-mic-select-0"]')
    ac_sel.wait_for(state="visible", timeout=8000)
    ac_vals = ac_sel.evaluate("el => Array.from(el.options).map(o => o.value)")
    for mid in SHURE_CHECK_IDS:
        assert mid in ac_vals, f"Shure lav {mid} missing in acoustics-mic-select-0"
    for pid in PODIUM_CHECK_IDS:
        assert pid in ac_vals, f"Shure podium mic {pid} missing in acoustics-mic-select-0"
        ac_sel.select_option(pid)
        page.wait_for_timeout(80)
        ac_pid = page.evaluate(
            """() => {
                const m = window.SF.getCtx().acousticScene.mics.find(x => x && x.stripId === 0);
                return m ? m.micId : null;
            }"""
        )
        assert ac_pid == pid, f"Acoustic Lab failed to update strip 0 mic to {pid}: {ac_pid}"
    ac_sel.select_option("shure_mx150")
    page.wait_for_timeout(120)
    ac_mid = page.evaluate(
        """() => {
            const m = window.SF.getCtx().acousticScene.mics.find(x => x && x.stripId === 0);
            return m ? m.micId : null;
        }"""
    )
    assert ac_mid == "shure_mx150", f"Acoustic Lab failed to update strip 0 mic to shure_mx150: {ac_mid}"

    # 4. Transducer response, wornMicDefaults & podiumMicDefaults verification
    ac_data = page.evaluate(
        """(ids) => {
            const A = window.SF.acoustics;
            const out = {};
            for (const id of ids) {
                const wd = A.wornMicDefaults(id, { x: 0, y: 0, z: -3.5 });
                const rOn = A.micResponseDb(id, { angleDeg: 0, distanceM: wd.sourceDistM, freqsHz: [100, 1000, 4000] });
                const rOff = A.micResponseDb(id, { angleDeg: 180, distanceM: wd.sourceDistM, freqsHz: [100, 1000, 4000] });
                const rCollar = A.micResponseDb(id, { angleDeg: 0, distanceM: wd.sourceDistM, freqsHz: [100, 1000, 4000], wornPosition: "collar" });
                out[id] = {
                    worn: wd.worn,
                    wornPosition: wd.wornPosition,
                    sourceDistM: wd.sourceDistM,
                    clothingRustle: wd.clothingRustle,
                    rustleDbA: wd.rustleDbA,
                    hasPosAndAim: Boolean(wd.pos && wd.aim),
                    rOn,
                    rOff,
                    rCollar,
                };
            }
            const podium = typeof A.podiumMicDefaults === "function"
                ? A.podiumMicDefaults("shure_mx412d", { x: 1.5, y: 0, z: -4.0 })
                : null;
            return { worn: out, podium };
        }""",
        SHURE_CHECK_IDS,
    )
    worn_data = ac_data["worn"]
    for mid in SHURE_CHECK_IDS:
        info = worn_data[mid]
        assert info["worn"] is True and info["hasPosAndAim"] and info["sourceDistM"] > 0, (
            f"Invalid wornMicDefaults for {mid}: {info}"
        )
        assert info["clothingRustle"] > 0, f"Expected clothingRustle > 0 for {mid}: {info}"
        assert len(info["rOn"]) == 3 and all(math.isfinite(x) for x in info["rOn"]), (
            f"Non-finite micResponseDb for {mid}: {info}"
        )

    podium_def = ac_data["podium"]
    assert podium_def is not None and podium_def.get("pushToTalk") is True, (
        f"Expected SF.acoustics.podiumMicDefaults('shure_mx412d') pushToTalk: true, got {podium_def}"
    )
    p_pos = podium_def.get("pos") or {}
    p_aim = podium_def.get("aim") or {}
    assert (
        math.isfinite(float(p_pos.get("x", float("nan"))))
        and float(p_pos.get("y", 0)) > 1.0
        and math.isfinite(float(p_pos.get("z", float("nan"))))
        and math.isfinite(float(p_aim.get("az", float("nan"))))
        and float(podium_def.get("sourceDistM", 0)) > 0
    ), f"Invalid lectern coordinates from podiumMicDefaults('shure_mx412d'): {podium_def}"

    # Supercardioid WL184 must reject 180-deg off-axis energy far more than omni MX150
    wl184_rej = worn_data["shure_wl184"]["rOn"][1] - worn_data["shure_wl184"]["rOff"][1]
    mx150_rej = worn_data["shure_mx150"]["rOn"][1] - worn_data["shure_mx150"]["rOff"][1]
    assert wl184_rej > mx150_rej + 4.0, (
        f"Expected WL184 rear rejection > MX150 omni: wl184={wl184_rej}, mx150={mx150_rej}"
    )

    return {
        "verifiedIds": SHURE_CHECK_IDS,
        "podiumIds": PODIUM_CHECK_IDS,
        "podiumDefaults": {"pushToTalk": podium_def["pushToTalk"], "pos": p_pos, "sourceDistM": podium_def["sourceDistM"]},
        "wl184RearRejDb": round(wl184_rej, 2),
        "mx150RearRejDb": round(mx150_rej, 2),
        "tl47Rustle": worn_data["shure_tl47"]["clothingRustle"],
    }


def _run_show_template_e2e(
    page: Any,
    base_url: str,
    tpl_id: str,
    expected_in: int,
    expected_out: int,
    expected_cues: int,
    expected_sc_limit_sec: int,
    expected_mics: Optional[List[str]] = None,
    use_direct_mic_pill: bool = False,
) -> Dict[str, Any]:
    page.locator('[data-testid="show-tab"]').click()
    page.locator('[data-testid="panel-show"]').wait_for(state="visible", timeout=8000)

    sel = page.locator('[data-testid="show-template-select"]')
    sel.select_option(tpl_id)
    page.locator('[data-testid="show-load"]').click()
    page.wait_for_timeout(250)

    patch_state = page.evaluate("() => window.SF.patch.getState()")
    assert len(patch_state["activeInputs"]) == expected_in, (
        f"{tpl_id}: expected {expected_in} activeInputs, got {len(patch_state['activeInputs'])}"
    )
    assert len(patch_state["activeOutputs"]) == expected_out, (
        f"{tpl_id}: expected {expected_out} activeOutputs, got {len(patch_state['activeOutputs'])}"
    )

    # Confirm active patch counts reflect in I/O Patch tab
    page.locator('[data-testid="tab-iopatch"]').click()
    page.locator('[data-testid="panel-iopatch"]').wait_for(state="visible", timeout=8000)
    in_txt = (page.locator('[data-testid="io-inputs-count"]').inner_text() or "").strip()
    out_txt = (page.locator('[data-testid="io-outputs-count"]').inner_text() or "").strip()
    assert f"{expected_in}/24" in in_txt, f"{tpl_id}: expected {expected_in}/24 in I/O Patch, got {in_txt!r}"
    assert f"{expected_out}/16" in out_txt, f"{tpl_id}: expected {expected_out}/16 in I/O Patch, got {out_txt!r}"

    page.locator('[data-testid="show-tab"]').click()
    page.locator('[data-testid="panel-show"]').wait_for(state="visible", timeout=8000)
    patch_sum_txt = (page.locator('[data-testid="show-patch-summary"]').inner_text() or "").strip()
    assert f"({expected_in})" in patch_sum_txt and f"({expected_out})" in patch_sum_txt, (
        f"{tpl_id}: show-patch-summary missing counts: {patch_sum_txt!r}"
    )

    if expected_mics:
        scene_mics = page.evaluate("() => window.SF.getCtx().acousticScene.mics.map(m => m.micId)")
        for mid in expected_mics:
            assert mid in scene_mics, f"{tpl_id}: expected mic {mid} in acousticScene.mics, got {scene_mics}"
        fallback_count = int(
            page.evaluate(
                """(tid) => {
                    const tpl = window.SF.show.getTemplate(tid);
                    return tpl.inputs.filter(i => window.SF.show.resolveMicMeta(i.micId).usedFallback).length;
                }""",
                tpl_id,
            )
        )
        assert fallback_count == 0, f"{tpl_id}: expected 0 mic fallbacks, got {fallback_count}"

    tpl_meta = page.evaluate(
        """(tid) => {
            const tpl = window.SF.show.getTemplate(tid);
            return {
                cueIds: tpl.cues.map(c => c.id),
                cues: tpl.cues.map(c => ({
                    id: c.id,
                    phase: c.phase,
                    timeLimitSec: c.timeLimitSec,
                    ambienceProfile: c.ambienceProfile,
                })),
            };
        }""",
        tpl_id,
    )
    cue_ids = tpl_meta["cueIds"]
    cues_meta = tpl_meta["cues"]
    assert len(cue_ids) == expected_cues, f"{tpl_id}: expected {expected_cues} cues, got {cue_ids}"
    assert cues_meta[0]["id"] == "rig_placement" and cues_meta[0]["phase"] == "placement", (
        f"{tpl_id}: expected cue 0 'rig_placement' (phase='placement'), got {cues_meta[0]}"
    )
    assert cues_meta[0]["ambienceProfile"] == "hvac_empty", (
        f"{tpl_id}: expected rig_placement ambience 'hvac_empty', got {cues_meta[0]}"
    )
    assert cues_meta[1]["id"] == "soundcheck", f"{tpl_id}: expected cue 1 'soundcheck', got {cues_meta[1]}"
    assert cues_meta[1]["timeLimitSec"] == expected_sc_limit_sec, (
        f"{tpl_id}: expected soundcheck timeLimitSec={expected_sc_limit_sec}, got {cues_meta[1]}"
    )
    assert cues_meta[1]["ambienceProfile"] == "hvac_empty", (
        f"{tpl_id}: expected soundcheck ambience 'hvac_empty', got {cues_meta[1]}"
    )
    assert cues_meta[2]["id"] == "doors_walkin" and cues_meta[2]["ambienceProfile"] == "doors_murmur", (
        f"{tpl_id}: expected cue 2 doors_walkin/doors_murmur, got {cues_meta[2]}"
    )
    for cid in cue_ids:
        page.locator(f'[data-testid="show-cue-{cid}"]').wait_for(state="visible", timeout=5000)

    # Start cue 0 (Phase 0: Speaker & Mic Placement)
    go_btn = page.locator('[data-testid="show-go"]')
    go_btn.click()
    page.wait_for_timeout(180)

    place_panel = page.locator('[data-testid="show-placement-panel"]')
    place_panel.wait_for(state="visible", timeout=5000)
    place_init = page.evaluate(
        """() => {
            const st = window.SF.show.getRunner().getState();
            const cue = st.template && st.template.cues[st.currentIndex];
            return {
                cueId: cue ? cue.id : null,
                phase: st.phase,
                ambienceProfile: st.ambience && st.ambience.profile,
            };
        }"""
    )
    assert place_init["cueId"] == "rig_placement" and place_init["phase"] == "placement", (
        f"{tpl_id}: did not start on rig_placement (phase='placement'): {place_init}"
    )

    if tpl_id == "corporate_conference":
        spk_sel = page.locator('[data-testid="show-speaker-model-select"]')
        spk_sel.wait_for(state="visible", timeout=5000)
        spk_sel.select_option("jbl_srx815p")
        page.wait_for_timeout(120)
        page.locator('[data-testid="show-apply-placement"]').click()
        page.wait_for_timeout(180)
        place_done = page.evaluate(
            """() => {
                const st = window.SF.show.getRunner().getState();
                const pl = st.placement || {};
                const rpg = st.rpg || {};
                const spks = (window.SF.getCtx().acousticScene && window.SF.getCtx().acousticScene.speakers) || [];
                const lrSpkIds = spks.filter(s => s.bus === "LR").map(s => s.speakerId);
                return {
                    fohPlaced: Boolean(pl.fohPlaced),
                    wedgesPlaced: Boolean(pl.wedgesPlaced),
                    micsPlaced: Boolean(pl.micsPlaced),
                    fohSpeakerId: pl.fohSpeakerId,
                    lrSpkIds,
                    completedObjs: (rpg.objectives || []).filter(o => o && o.done).map(o => o.id),
                };
            }"""
        )
        assert place_done["fohPlaced"] and place_done["wedgesPlaced"] and place_done["micsPlaced"], (
            f"{tpl_id}: show-apply-placement did not complete all placement flags: {place_done}"
        )
        assert "jbl_srx815p" in place_done["lrSpkIds"], (
            f"{tpl_id}: acousticScene.speakers LR did not update to jbl_srx815p: {place_done}"
        )
        assert all(
            oid in place_done["completedObjs"]
            for oid in ("corp_place_foh", "corp_place_wedges", "corp_place_mics")
        ), f"{tpl_id}: placement objectives not completed: {place_done}"

    # Advance from Cue 0 (rig_placement) into Cue 1 (timed pre-doors soundcheck)
    go_btn.click()
    page.wait_for_timeout(180)

    page.locator('[data-testid="show-soundcheck-panel"]').wait_for(state="visible", timeout=5000)
    sc_init = page.evaluate(
        """() => {
            const st = window.SF.show.getRunner().getState();
            const sc = st.soundcheck || {};
            const micChs = Object.values(sc.channels || {}).filter(e => e && e.isMic).map(e => e.ch).sort((a, b) => a - b);
            return {
                cueId: st.template.cues[st.currentIndex] && st.template.cues[st.currentIndex].id,
                phase: st.phase,
                ambienceProfile: st.ambience && st.ambience.profile,
                active: Boolean(sc.active),
                remainingSec: Number(sc.remainingSec || 0),
                limitSec: Number(sc.limitSec || 0),
                totalMics: Number(sc.totalMics || 0),
                readMics: Number(sc.readMics || 0),
                micChs,
            };
        }"""
    )
    assert sc_init["cueId"] == "soundcheck", f"{tpl_id}: did not start on soundcheck: {sc_init}"
    assert sc_init["active"] is True and sc_init["remainingSec"] > 0, (
        f"{tpl_id}: expected active timed soundcheck with remainingSec > 0: {sc_init}"
    )
    assert sc_init["totalMics"] > 0, f"{tpl_id}: expected totalMics > 0: {sc_init}"
    assert sc_init["ambienceProfile"] == "hvac_empty", (
        f"{tpl_id}: expected ambience 'hvac_empty' during soundcheck: {sc_init}"
    )

    rpg_e2e_info: Optional[Dict[str, Any]] = None
    if tpl_id == "corporate_conference":
        for rtid in (
            "rpg-narrator-box",
            "rpg-status-hud",
            "rpg-objectives-list",
            "rpg-podium-ptt-btn",
            "rpg-objective-popup",
        ):
            page.locator(f'[data-testid="{rtid}"]').wait_for(state="visible", timeout=5000)

        # Switch to tab-console while show is running; global floating rpg-objective-popup must stay visible
        page.locator('[data-testid="tab-console"]').click()
        page.locator('[data-testid="panel-console"]').wait_for(state="visible", timeout=8000)
        page.locator('[data-testid="rpg-objective-popup"]').wait_for(state="visible", timeout=5000)

        toasts_before = int(
            page.evaluate("() => ((window.SF.show.getRunner().getState().rpg || {}).toastQueue || []).length")
        )
        page.locator('[data-testid="rpg-popup-dismiss"]').click()
        page.wait_for_timeout(140)
        toasts_after = int(
            page.evaluate("() => ((window.SF.show.getRunner().getState().rpg || {}).toastQueue || []).length")
        )
        if toasts_before > 0:
            assert toasts_after < toasts_before, (
                f"rpg-popup-dismiss did not dismiss toast: before={toasts_before}, after={toasts_after}"
            )

        # Return to show-tab and test rpg-podium-ptt-btn toggles Ch 1 (Podium) mute/unmute
        page.locator('[data-testid="show-tab"]').click()
        page.locator('[data-testid="panel-show"]').wait_for(state="visible", timeout=8000)
        ptt_btn = page.locator('[data-testid="rpg-podium-ptt-btn"]')
        ptt_btn.wait_for(state="visible", timeout=5000)

        before_ptt = page.evaluate(
            """() => {
                const st = window.SF.show.getRunner().getState();
                const snap = window.SF.getCtx().snapshot;
                const rpg = st.rpg || {};
                const ptt0 = (rpg.pttChannels || [])[0] || {};
                const pch = typeof ptt0.ch === "number" ? ptt0.ch : 1;
                return {
                    ch: pch,
                    name: ptt0.name || "",
                    chMute: Boolean(snap.strips[pch] && snap.strips[pch].mute),
                    keyed: Boolean(ptt0.keyed),
                    histLen: (rpg.narratorHistory || []).length,
                    xpEarned: Number(rpg.xpEarned || 0),
                };
            }"""
        )
        ptt_btn.click()
        page.wait_for_timeout(150)
        unmuted_ptt = page.evaluate(
            """() => {
                const st = window.SF.show.getRunner().getState();
                const snap = window.SF.getCtx().snapshot;
                const rpg = st.rpg || {};
                const ptt0 = (rpg.pttChannels || [])[0] || {};
                const pch = typeof ptt0.ch === "number" ? ptt0.ch : 1;
                return {
                    ch: pch,
                    chMute: Boolean(snap.strips[pch] && snap.strips[pch].mute),
                    keyed: Boolean(ptt0.keyed),
                    histLen: (rpg.narratorHistory || []).length,
                    xpEarned: Number(rpg.xpEarned || 0),
                };
            }"""
        )
        assert unmuted_ptt["chMute"] is False and unmuted_ptt["keyed"] is True, (
            f"rpg-podium-ptt-btn did not unmute/key Podium: before={before_ptt}, after={unmuted_ptt}"
        )
        assert unmuted_ptt["histLen"] > before_ptt["histLen"], (
            f"Expected rpg.narratorHistory to grow on PTT toggle: before={before_ptt}, after={unmuted_ptt}"
        )
        assert unmuted_ptt["xpEarned"] >= before_ptt["xpEarned"], (
            f"Expected rpg.xpEarned to stay >= baseline on PTT toggle: before={before_ptt}, after={unmuted_ptt}"
        )

        # Toggle PTT back to muted so soundcheck parks Podium cleanly
        ptt_btn.click()
        page.wait_for_timeout(150)
        remuted_ptt = page.evaluate(
            """() => {
                const st = window.SF.show.getRunner().getState();
                const snap = window.SF.getCtx().snapshot;
                const ptt0 = ((st.rpg || {}).pttChannels || [])[0] || {};
                const pch = typeof ptt0.ch === "number" ? ptt0.ch : 1;
                return {
                    ch: pch,
                    chMute: Boolean(snap.strips[pch] && snap.strips[pch].mute),
                    keyed: Boolean(ptt0.keyed),
                };
            }"""
        )
        assert remuted_ptt["chMute"] is True and remuted_ptt["keyed"] is False, (
            f"Second rpg-podium-ptt-btn click did not re-mute Podium: {remuted_ptt}"
        )
        rpg_e2e_info = {
            "toastsDismissed": [toasts_before, toasts_after],
            "pttHistLen": [before_ptt["histLen"], unmuted_ptt["histLen"]],
            "pttXp": [before_ptt["xpEarned"], unmuted_ptt["xpEarned"]],
        }

    # Exercise per-mic pill (corp) and/or show-read-next-mic repeatedly until allRead === true
    if use_direct_mic_pill and sc_init["micChs"]:
        first_ch = sc_init["micChs"][0]
        page.locator(f'[data-testid="show-read-mic-{first_ch}"]').click()
        page.wait_for_timeout(120)
        after_first = page.evaluate("() => window.SF.show.getRunner().getState().soundcheck")
        assert after_first["readMics"] >= 1, f"{tpl_id}: show-read-mic-{first_ch} did not increment readMics: {after_first}"

    read_next_btn = page.locator('[data-testid="show-read-next-mic"]')
    for _ in range(sc_init["totalMics"] + 2):
        cur_sc = page.evaluate("() => window.SF.show.getRunner().getState().soundcheck")
        if cur_sc["allRead"]:
            break
        read_next_btn.click()
        page.wait_for_timeout(80)

    sc_done = page.evaluate(
        """() => {
            const st = window.SF.show.getRunner().getState();
            const snap = window.SF.getCtx().snapshot;
            const sc = st.soundcheck || {};
            const unmutedMics = Object.values(sc.channels || {})
                .filter(e => e && e.isMic)
                .filter(e => !(snap.strips[e.ch] && snap.strips[e.ch].mute === true))
                .map(e => e.ch);
            return {
                allRead: Boolean(sc.allRead),
                readMics: Number(sc.readMics || 0),
                totalMics: Number(sc.totalMics || 0),
                lateMics: Number(sc.lateMics || 0),
                activeTestCh: sc.activeTestCh,
                unmutedMics,
            };
        }"""
    )
    assert sc_done["allRead"] is True and sc_done["readMics"] == sc_done["totalMics"], (
        f"{tpl_id}: expected all stage mics read before advancing: {sc_done}"
    )
    assert sc_done["unmutedMics"] == [], (
        f"{tpl_id}: expected all stage mics parked safely muted after soundcheck: {sc_done}"
    )

    observed_ambience_profiles: List[str] = [place_init["ambienceProfile"], sc_init["ambienceProfile"]]
    observed_cue_ids: List[str] = [place_init["cueId"], sc_init["cueId"]]

    # Advance through doors_walkin and remaining cues to completion
    for _step in range(2, expected_cues + 1):
        go_btn.click()
        page.wait_for_timeout(110)
        cur = page.evaluate(
            """() => {
                const st = window.SF.show.getRunner().getState();
                const cue = st.template && st.template.cues[st.currentIndex];
                return {
                    status: st.status,
                    cueId: cue ? cue.id : null,
                    ambienceProfile: st.ambience && st.ambience.profile,
                };
            }"""
        )
        if cur["cueId"]:
            observed_cue_ids.append(cur["cueId"])
            observed_ambience_profiles.append(cur["ambienceProfile"])

    assert observed_cue_ids[2] == "doors_walkin" and observed_ambience_profiles[2] == "doors_murmur", (
        f"{tpl_id}: expected cue 2 doors_walkin with 'doors_murmur', got {list(zip(observed_cue_ids, observed_ambience_profiles))}"
    )
    show_profiles = [p for p in observed_ambience_profiles[3:] if p in ("show_quiet", "show_lively")]
    assert len(show_profiles) > 0, (
        f"{tpl_id}: expected 'show_quiet' or 'show_lively' during show cues, got {observed_ambience_profiles}"
    )

    runner_state = page.evaluate(
        """() => {
            const st = window.SF.show.getRunner().getState();
            return {
                status: st.status,
                markerCount: (st.markers || []).length,
                markers: (st.markers || []).map(m => m.label),
                telemetryRunId: st.telemetryRunId,
                overallGrade: st.report && st.report.overallGrade,
                overallScore: st.report && st.report.overallScore,
                visitedCount: st.report && st.report.visitedCount,
                cueCount: st.report && st.report.cueCount,
                soundcheckSummary: st.report && st.report.soundcheckSummary,
                rpgSummary: st.report && st.report.rpgSummary,
            };
        }"""
    )
    assert runner_state["status"] == "completed", f"{tpl_id}: expected completed status, got {runner_state}"
    assert runner_state["markerCount"] == expected_cues, (
        f"{tpl_id}: expected {expected_cues} cue markers, got {runner_state}"
    )
    assert runner_state["visitedCount"] == expected_cues and runner_state["cueCount"] == expected_cues, (
        f"{tpl_id}: expected {expected_cues}/{expected_cues} visited cues: {runner_state}"
    )
    sc_sum = runner_state["soundcheckSummary"]
    assert sc_sum and sc_sum.get("allRead") is True and sc_sum.get("readMics") == sc_init["totalMics"], (
        f"{tpl_id}: expected complete soundcheckSummary in report: {sc_sum}"
    )
    rpg_sum = runner_state["rpgSummary"]
    assert rpg_sum and int(rpg_sum.get("objectivesTotal", 0)) > 0 and int(rpg_sum.get("level", 0)) >= 1, (
        f"{tpl_id}: expected rpgSummary in report: {rpg_sum}"
    )
    if tpl_id == "corporate_conference":
        assert int(rpg_sum.get("xpEarned", 0)) > 0, (
            f"{tpl_id}: expected positive rpgSummary.xpEarned in report: {rpg_sum}"
        )

    report_el = page.locator('[data-testid="show-report"]')
    report_el.wait_for(state="visible", timeout=5000)
    report_txt = (report_el.inner_text() or "").strip()
    assert re.search(r"OVERALL\s+[A-F][+-]?\s*\(\d+/100\)", report_txt), (
        f"{tpl_id}: show-report missing OVERALL grade: {report_txt[:400]}"
    )
    assert "Pre-Doors Sound Check:" in report_txt and f"{sc_init['totalMics']}/{sc_init['totalMics']} Read On Time" in report_txt, (
        f"{tpl_id}: show-report missing soundcheck readiness summary: {report_txt[:600]}"
    )

    # Verify telemetry cue markers persisted on server if telemetryRunId was created
    tel_run_id = runner_state["telemetryRunId"]
    server_markers = 0
    if tel_run_id:
        deadline = time.time() + 10.0
        while time.time() < deadline:
            st, _, body = http_request(f"{base_url}/api/telemetry/{tel_run_id}")
            if st == 200:
                payload = json.loads(body.decode("utf-8"))
                run_obj = payload.get("run", payload)
                events = run_obj.get("events") or []
                markers = [e for e in events if isinstance(e, dict) and e.get("kind") == "marker"]
                server_markers = len(markers)
                break
            time.sleep(0.2)
        assert server_markers >= expected_cues, (
            f"{tpl_id}: expected >= {expected_cues} markers in telemetry run {tel_run_id}, got {server_markers}"
        )

    out_summary: Dict[str, Any] = {
        "template": tpl_id,
        "patch": f"{expected_in}/{expected_out}",
        "cues": expected_cues,
        "soundcheckMics": f"{sc_done['readMics']}/{sc_done['totalMics']}",
        "ambienceProfiles": sorted(set(observed_ambience_profiles)),
        "markers": runner_state["markerCount"],
        "serverTelemetryMarkers": server_markers,
        "rpgSummary": rpg_sum,
        "grade": f"{runner_state['overallGrade']} {runner_state['overallScore']}",
    }
    if rpg_e2e_info is not None:
        out_summary["rpgE2E"] = rpg_e2e_info
    return out_summary


def _check_ambience_dsp_and_controls(page: Any) -> Dict[str, Any]:
    dsp = page.evaluate(
        """() => {
            const H = window.SF.engineHelpers;
            if (!H || typeof H.synthesizeAmbienceStereo !== "function") {
                throw new Error("SF.engineHelpers.synthesizeAmbienceStereo missing");
            }
            const profiles = ["hvac_empty", "doors_murmur", "show_quiet", "show_lively"];
            const eng = window.SF.getCtx().engine;
            const defaultAmb = eng && typeof eng.getAmbience === "function" ? eng.getAmbience() : null;
            const defaultLevelDb = -34;
            const gainLin = Math.pow(10, defaultLevelDb / 20);
            const results = {};
            for (const prof of profiles) {
                const buf = H.synthesizeAmbienceStereo(48000, 2.0, prof, 1337);
                if (!buf || !buf.left || !buf.right || buf.left.length === 0) {
                    throw new Error("Empty ambience buffer for " + prof);
                }
                let peak = 0, sumSq = 0;
                const len = Math.min(buf.left.length, buf.right.length);
                for (let i = 0; i < len; i++) {
                    const lv = buf.left[i], rv = buf.right[i];
                    if (!Number.isFinite(lv) || !Number.isFinite(rv)) {
                        throw new Error("Non-finite ambience sample for " + prof);
                    }
                    const a = Math.max(Math.abs(lv), Math.abs(rv));
                    if (a > peak) peak = a;
                    sumSq += 0.5 * (lv * lv + rv * rv);
                }
                const rms = Math.sqrt(sumSq / len);
                const scaledPeak = peak * gainLin;
                const peakDbfs = scaledPeak > 0 ? 20 * Math.log10(scaledPeak) : -Infinity;
                results[prof] = { len, rms: Number(rms.toFixed(5)), peakAtMinus34Dbfs: Number(peakDbfs.toFixed(2)) };
            }
            return { defaultAmb, results };
        }"""
    )
    assert dsp["defaultAmb"] is not None and dsp["defaultAmb"]["levelDb"] == -34, (
        f"Expected default engine ambience levelDb === -34: {dsp}"
    )
    for prof in ("hvac_empty", "doors_murmur", "show_quiet", "show_lively"):
        info = dsp["results"][prof]
        assert info["rms"] > 1e-4, f"Ambience profile {prof} is silent: {info}"
        assert info["peakAtMinus34Dbfs"] < -18.0, (
            f"Ambience profile {prof} peak too loud at -34 dB: {info}"
        )

    # Exercise show-ambience-toggle and show-ambience-level in ShowPanel
    page.locator('[data-testid="show-tab"]').click()
    page.locator('[data-testid="panel-show"]').wait_for(state="visible", timeout=8000)
    amb_toggle = page.locator('[data-testid="show-ambience-toggle"]')
    amb_level = page.locator('[data-testid="show-ambience-level"]')
    amb_toggle.wait_for(state="visible", timeout=5000)
    amb_level.wait_for(state="visible", timeout=5000)

    before = page.evaluate("() => window.SF.show.getRunner().getState().ambience")
    amb_toggle.click()
    page.wait_for_timeout(120)
    after_toggle = page.evaluate("() => window.SF.show.getRunner().getState().ambience")
    assert after_toggle["enabled"] is (not before["enabled"]), (
        f"show-ambience-toggle did not flip enabled: {before} -> {after_toggle}"
    )
    amb_level.fill("-28")
    amb_level.dispatch_event("input")
    page.wait_for_timeout(120)
    after_level = page.evaluate("() => window.SF.show.getRunner().getState().ambience")
    assert after_level["levelDb"] == -28, (
        f"show-ambience-level did not update levelDb to -28: {after_level}"
    )
    # Restore toggle OFF and default -34 dB
    if after_level["enabled"]:
        amb_toggle.click()
    amb_level.fill("-34")
    amb_level.dispatch_event("input")
    page.wait_for_timeout(100)

    return {
        "peaksAtMinus34Dbfs": {k: v["peakAtMinus34Dbfs"] for k, v in dsp["results"].items()},
        "uiToggledEnabled": after_toggle["enabled"],
        "uiLevelSetDb": after_level["levelDb"],
    }


def _check_rig_audit_and_build_from_rig(page: Any, base_url: str) -> Dict[str, Any]:
    # Reuse custom item created & persisted to disk in Check 2 (ensure assigned to CH 01 via I/O Patch)
    st, _, body = http_request(f"{base_url}/api/library")
    assert st == 200, f"GET /api/library failed: {st}"
    lib_items = json.loads(body.decode("utf-8")).get("items", [])
    custom_item = next(
        (it for it in lib_items if it.get("name") in ("E2E Formant Lead", "e2e_test_chord.wav", "e2e_test_chord") or "e2e_test_chord" in str(it.get("name", "")).lower()),
        None,
    )
    assert custom_item is not None, f"Expected Check 2 custom library item in /api/library: {lib_items}"
    custom_id = str(custom_item["id"])
    custom_name = str(custom_item["name"])

    page.locator('[data-testid="tab-iopatch"]').click()
    page.locator('[data-testid="panel-iopatch"]').wait_for(state="visible", timeout=8000)
    sel0 = page.locator('[data-testid="strip-source-select-0"]')
    sel0.wait_for(state="visible", timeout=8000)
    opt_info = sel0.evaluate("el => Array.from(el.options).map(o => ({ value: o.value, text: o.text }))")
    match_opt = next((o for o in opt_info if custom_id in o["value"] or custom_name.lower() in o["text"].lower()), None)
    assert match_opt is not None, f"Custom library item {custom_name} ({custom_id}) missing in strip-source-select-0"
    sel0.select_option(match_opt["value"])
    page.wait_for_timeout(150)

    # Set a custom acousticScene speaker rig (LR main + M1 wedge + MTX1 delay speaker)
    custom_speakers = page.evaluate(
        """() => {
            const ctx = window.SF.getCtx();
            const customSpks = [
                { id: "Custom-Main-L", name: "Custom Main L", speakerId: "line_array_10", bus: "LR", pos: { x: -4.2, y: 4.5, z: -6.0 }, aim: { az: 4, el: -10 }, powerW: 40, gainDb: 0 },
                { id: "Custom-Main-R", name: "Custom Main R", speakerId: "line_array_10", bus: "LR", pos: { x: 4.2, y: 4.5, z: -6.0 }, aim: { az: -4, el: -10 }, powerW: 40, gainDb: 0 },
                { id: "Custom-M1-Wedge", name: "Custom M1 Wedge", speakerId: "wedge_horn15", bus: "M1", pos: { x: 0.0, y: 0.75, z: -4.2 }, aim: { az: 180, el: 38 }, powerW: 25, gainDb: 0 },
                { id: "Custom-MTX1-Delay", name: "Custom MTX1 Delay", speakerId: "delay_tower_10", bus: "MTX1", pos: { x: 3.5, y: 3.8, z: 4.5 }, aim: { az: 0, el: -12 }, powerW: 18, gainDb: 0 },
            ];
            ctx.setAcousticScene((prev) => ({
                ...prev,
                speakers: customSpks,
            }));
            return customSpks.map(s => s.id);
        }"""
    )
    page.wait_for_timeout(180)

    page.locator('[data-testid="show-tab"]').click()
    page.locator('[data-testid="panel-show"]').wait_for(state="visible", timeout=8000)
    page.locator('[data-testid="show-rig-audit"]').get_by_role("button", name="Refresh Audit").click()
    page.wait_for_timeout(180)

    audit_txt = (page.locator('[data-testid="show-rig-audit"]').inner_text() or "").strip()
    assert "M1" in audit_txt and "MTX1" in audit_txt, f"show-rig-audit missing M1/MTX1 buses: {audit_txt}"
    assert re.search(r"[1-9]\d*\s+custom", audit_txt), f"show-rig-audit did not report custom library source: {audit_txt}"

    # Build Show Around Current Rig
    page.locator('[data-testid="show-build-from-rig"]').click()
    page.wait_for_timeout(250)

    built_info = page.evaluate(
        """() => {
            const st = window.SF.show.getRunner().getState();
            const ctx = window.SF.getCtx();
            const spkIds = (ctx.acousticScene.speakers || []).map(s => s.id);
            const src0 = ctx.stripSources && ctx.stripSources[0];
            return {
                templateId: st.templateId,
                cueIds: (st.template && st.template.cues || []).map(c => c.id),
                spkIds,
                src0Id: src0 ? (src0.id || src0.libraryId || src0.name || "") : "",
                src0Name: src0 ? (src0.name || "") : "",
                customLibraryCount: st.rigInspection && st.rigInspection.sources ? st.rigInspection.sources.customLibraryCount : 0,
            };
        }"""
    )
    assert built_info["templateId"] == "current_rig_custom", f"Expected current_rig_custom, got {built_info}"
    assert built_info["spkIds"] == custom_speakers, (
        f"Custom speakers were not preserved after build-from-rig: expected {custom_speakers}, got {built_info['spkIds']}"
    )
    assert built_info["customLibraryCount"] >= 1 and (
        custom_id in str(built_info["src0Id"]) or custom_name.lower() in str(built_info["src0Name"]).lower()
    ), f"Custom strip 0 source was not preserved after build-from-rig: {built_info}"
    assert built_info["cueIds"][0] == "rig_placement" and built_info["cueIds"][1] == "soundcheck" and built_info["cueIds"][2] == "doors_walkin", (
        f"Built show missing rig_placement->soundcheck->doors_walkin opening: {built_info['cueIds']}"
    )

    # Run dynamically built show from soundcheck through doors_walkin to completion
    go_btn = page.locator('[data-testid="show-go"]')
    for _step in range(len(built_info["cueIds"]) + 1):
        go_btn.click()
        page.wait_for_timeout(110)

    final_st = page.evaluate(
        """() => {
            const st = window.SF.show.getRunner().getState();
            return {
                status: st.status,
                visitedCount: st.report && st.report.visitedCount,
                cueCount: st.report && st.report.cueCount,
                spkIds: (window.SF.getCtx().acousticScene.speakers || []).map(s => s.id),
            };
        }"""
    )
    assert final_st["status"] == "completed", f"current_rig_custom did not complete cleanly: {final_st}"
    assert final_st["visitedCount"] == len(built_info["cueIds"]), f"current_rig_custom visited mismatch: {final_st}"
    assert final_st["spkIds"] == custom_speakers, f"Custom speakers altered during built show run: {final_st}"

    return {
        "customItem": custom_name,
        "preservedSpeakers": built_info["spkIds"],
        "customLibraryCount": built_info["customLibraryCount"],
        "builtCues": len(built_info["cueIds"]),
        "status": final_st["status"],
    }


def _check_venue3d_show_immersion(page: Any) -> Dict[str, Any]:
    page.locator('[data-testid="show-tab"]').click()
    page.locator('[data-testid="panel-show"]').wait_for(state="visible", timeout=8000)
    page.locator('[data-testid="show-open-venue3d"]').click()
    page.locator('[data-testid="panel-venue"]').wait_for(state="visible", timeout=8000)
    page.locator('[data-testid="venue-show-hud"]').wait_for(state="visible", timeout=8000)
    page.wait_for_timeout(300)

    gl_info = page.locator('[data-testid="venue-3d-mount"] canvas').evaluate(
        """c => {
            const r = c.getBoundingClientRect();
            const ctx = c.getContext("webgl2") || c.getContext("webgl");
            return {
                width: c.width,
                height: c.height,
                rectW: r.width,
                rectH: r.height,
                contextLost: ctx ? Boolean(ctx.isContextLost()) : false,
            };
        }"""
    )
    assert gl_info["width"] > 0 and gl_info["height"] > 0 and not gl_info["contextLost"], (
        f"Venue3D WebGL canvas invalid: {gl_info}"
    )

    page.locator('[data-testid="venue-show-template-select"]').select_option("corporate_conference")
    page.locator('[data-testid="venue-load-show"]').click()
    page.wait_for_timeout(220)

    # Start Cue 0 (rig_placement) then advance to Cue 1 (soundcheck) in 3D HUD
    page.locator('[data-testid="venue-show-go"]').click()
    page.wait_for_timeout(180)
    page.locator('[data-testid="venue-show-go"]').click()
    page.wait_for_timeout(220)
    sc_hud_txt = (page.locator('[data-testid="venue-show-hud"]').inner_text() or "").strip()
    assert "SOUND CHECK" in sc_hud_txt, f"Expected 'SOUND CHECK' badge in venue-show-hud: {sc_hud_txt}"

    before_sc = page.evaluate("() => window.SF.show.getRunner().getState().soundcheck")
    page.locator('[data-testid="venue-read-next-mic"]').click()
    page.wait_for_timeout(160)
    after_sc = page.evaluate("() => window.SF.show.getRunner().getState().soundcheck")
    assert int(after_sc["readMics"]) == int(before_sc["readMics"]) + 1, (
        f"venue-read-next-mic did not increment readMics: {before_sc} -> {after_sc}"
    )

    # Toggle ambience in 3D HUD
    amb_before = page.evaluate("() => window.SF.show.getRunner().getState().ambience.enabled")
    page.locator('[data-testid="venue-ambience-toggle"]').click()
    page.wait_for_timeout(150)
    amb_after = page.evaluate("() => window.SF.show.getRunner().getState().ambience.enabled")
    assert amb_after is (not amb_before), f"venue-ambience-toggle did not flip enabled: {amb_before} -> {amb_after}"

    # Advance to doors_walkin (DOORS OPEN)
    page.locator('[data-testid="venue-show-go"]').click()
    page.wait_for_timeout(220)
    doors_hud_txt = (page.locator('[data-testid="venue-show-hud"]').inner_text() or "").strip()
    doors_state = page.evaluate(
        """() => {
            const st = window.SF.show.getRunner().getState();
            const cue = st.template && st.template.cues[st.currentIndex];
            return {
                phase: st.phase,
                cueId: cue ? cue.id : null,
                ambienceProfile: st.ambience && st.ambience.profile,
            };
        }"""
    )
    assert doors_state["cueId"] == "doors_walkin" and doors_state["phase"] == "doors", (
        f"Expected doors_walkin phase='doors' in Venue3D: {doors_state}"
    )
    assert "DOORS OPEN" in doors_hud_txt, f"Expected 'DOORS OPEN' in venue-show-hud: {doors_hud_txt}"
    assert doors_state["ambienceProfile"] == "doors_murmur", (
        f"Expected doors_murmur ambience on doors_walkin: {doors_state}"
    )

    # Clean up ambience toggle back to initial state
    page.locator('[data-testid="venue-ambience-toggle"]').click()
    page.wait_for_timeout(80)

    return {
        "canvas": [gl_info["width"], gl_info["height"]],
        "readMicsStep": [before_sc["readMics"], after_sc["readMics"]],
        "ambienceToggled": [amb_before, amb_after],
        "doorsPhase": doors_state["phase"],
        "doorsAmbience": doors_state["ambienceProfile"],
    }


def check_9_show_templates_run_of_show(page: Any, base_url: str) -> Dict[str, Any]:
    with without_phase_countdown(page):
        corp = _run_show_template_e2e(
            page,
            base_url,
            tpl_id="corporate_conference",
            expected_in=12,
            expected_out=10,
            expected_cues=10,
            expected_sc_limit_sec=75,
            expected_mics=["shure_mx412d", "shure_mx150", "shure_mx153", "shure_wl185", "shure_wl184", "shure_tl47", "shure_wl93"],
            use_direct_mic_pill=True,
        )
        music = _run_show_template_e2e(
            page,
            base_url,
            tpl_id="music_performance",
            expected_in=16,
            expected_out=13,
            expected_cues=10,
            expected_sc_limit_sec=90,
            expected_mics=None,
            use_direct_mic_pill=False,
        )
        ambience = _check_ambience_dsp_and_controls(page)
        custom_rig = _check_rig_audit_and_build_from_rig(page, base_url)
        venue3d_hud = _check_venue3d_show_immersion(page)
    return {
        "corporate_conference": corp,
        "music_performance": music,
        "ambience": ambience,
        "custom_rig": custom_rig,
        "venue3d_hud": venue3d_hud,
    }


def check_11_v25_wave9(page: Any, scratch_tmp: Path) -> Dict[str, Any]:
    # (a) Gain Staging & PAFL Room-Bypass in real browser OfflineAudioContext
    dsp_res = page.evaluate(
        """async () => {
            const H = window.SF.engineHelpers;
            const ctx = window.SF.getCtx();
            const eng = ctx.engine;
            const A = window.SF.acoustics;
            if (!H || typeof H.computePreampGainLin !== "function" || typeof H.computeStripGainLin !== "function") {
                throw new Error("SF.engineHelpers preamp/strip gain functions missing");
            }
            const pre28 = H.computePreampGainLin({ gain: 28 });
            const pre34 = H.computePreampGainLin({ gain: 34 });
            const stripAtPre28 = H.computeStripGainLin({ gain: 28, fader: 0, mute: false, lrAssign: true }, false, 1.0);
            const stripAtPre40 = H.computeStripGainLin({ gain: 40, fader: 0, mute: false, lrAssign: true }, false, 1.0);

            const sr = 44100;
            const tmpCtx = new OfflineAudioContext(2, Math.floor(sr * 0.6), sr);
            const toneBuf = tmpCtx.createBuffer(2, Math.floor(sr * 0.6), sr);
            const ch0 = toneBuf.getChannelData(0);
            const ch1 = toneBuf.getChannelData(1);
            for (let i = 0; i < ch0.length; i++) {
                const env = i < sr * 0.25 ? 1.0 : 0.0;
                const val = env * 0.4 * Math.sin(2 * Math.PI * 440 * i / sr);
                ch0[i] = val;
                ch1[i] = val;
            }
            const bufSpec = { 0: { kind: "buffer", name: "e2e_pafl", buffer: toneBuf, gainDb: 0, rate: 1 } };
            const cathedralScene = A.createDefaultAcousticScene("cathedral", ctx.snapshot.strips);

            const snapPafl = JSON.parse(JSON.stringify(ctx.snapshot));
            for (let i = 0; i < snapPafl.strips.length; i++) {
                snapPafl.strips[i].mute = i !== 0;
                snapPafl.strips[i].lrAssign = i === 0;
                snapPafl.strips[i].pafl = i === 0;
                snapPafl.strips[i].fader = i === 0 ? 0 : -60;
                snapPafl.strips[i].gain = 28;
            }
            if (snapPafl.busMasters && snapPafl.busMasters.LR) {
                snapPafl.busMasters.LR.mute = false;
                snapPafl.busMasters.LR.fader = 0;
            }

            const rDry = await eng.renderOffline({
                durationSec: 0.6, sampleRate: sr, scene: cathedralScene, snapshot: snapPafl,
                stripSources: bufSpec, roomSimEnabled: false, seed: 77
            });
            const rWet = await eng.renderOffline({
                durationSec: 0.6, sampleRate: sr, scene: cathedralScene, snapshot: snapPafl,
                stripSources: bufSpec, roomSimEnabled: true, seed: 77
            });
            let maxDiff = 0;
            let rms = 0;
            const len = Math.min(rDry.left.length, rWet.left.length);
            for (let i = 0; i < len; i++) {
                const dl = Math.abs(rDry.left[i] - rWet.left[i]);
                const dr = Math.abs(rDry.right[i] - rWet.right[i]);
                if (dl > maxDiff) maxDiff = dl;
                if (dr > maxDiff) maxDiff = dr;
                rms += 0.5 * (rDry.left[i] * rDry.left[i] + rDry.right[i] * rDry.right[i]);
            }
            rms = Math.sqrt(rms / Math.max(1, len));
            return {
                pre28,
                pre34,
                stripAtPre28,
                stripAtPre40,
                dryMeta: rDry.meta,
                wetMeta: rWet.meta,
                maxDiff,
                rms,
            };
        }"""
    )
    assert abs(dsp_res["pre28"] - 1.0) < 1e-6, f"Expected computePreampGainLin(gain=28) === 1.0, got {dsp_res}"
    assert dsp_res["pre34"] > 1.9, f"Expected +6 dB preamp gain > 1.9x, got {dsp_res}"
    assert abs(dsp_res["stripAtPre28"] - dsp_res["stripAtPre40"]) < 1e-6, (
        f"computeStripGainLin must be independent of preamp gain: {dsp_res}"
    )
    assert dsp_res["wetMeta"].get("paflActive") is True, f"Expected paflActive===true: {dsp_res['wetMeta']}"
    assert dsp_res["wetMeta"].get("roomBypassedByPafl") is True, (
        f"Expected roomBypassedByPafl===true: {dsp_res['wetMeta']}"
    )
    assert dsp_res["rms"] > 1e-4 and dsp_res["maxDiff"] < 1e-5, (
        f"Expected PAFL output identical regardless of roomSimEnabled: {dsp_res}"
    )

    # (b) First-Person Mini Console HUD & 3D Roaming/Scenario Visuals
    page.locator('[data-testid="tab-venue"]').click()
    page.locator('[data-testid="panel-venue"]').wait_for(state="visible", timeout=8000)
    page.locator('[data-testid="panel-venue"]').get_by_role("button", name="FOH", exact=True).click()
    page.wait_for_timeout(200)

    fp_console = page.locator('[data-testid="venue-fp-console"]')
    fp_console.wait_for(state="visible", timeout=8000)
    first_strip = page.locator('[data-testid^="venue-fp-strip-"]').first
    first_strip.wait_for(state="visible", timeout=8000)
    first_testid = first_strip.get_attribute("data-testid") or "venue-fp-strip-0"
    ch_idx = int(first_testid.rsplit("-", 1)[-1])

    page.evaluate(
        """(ch) => {
            window.SF.applyControl({ control: "fader", ch: ch, db: -9 }, "ui");
        }""",
        ch_idx,
    )
    page.wait_for_timeout(150)
    strip_txt = (first_strip.inner_text() or "").strip()
    assert "-9" in strip_txt, f"Expected mini console strip {first_testid} to reflect -9 dB, got {strip_txt!r}"

    page.evaluate("() => window.SF.show.getRunner().triggerScenario('feedback_wedge_ring')")
    page.wait_for_timeout(200)
    alert_el = page.locator('[data-testid="venue-scenario-alert"]')
    alert_el.wait_for(state="visible", timeout=8000)
    alert_txt = (alert_el.inner_text() or "").strip()
    assert len(alert_txt) > 0, "venue-scenario-alert rendered empty text"

    # (c) Scene Layout Builder, Song Stems & Scenarios in ShowPanel
    page.locator('[data-testid="show-tab"]').click()
    page.locator('[data-testid="panel-show"]').wait_for(state="visible", timeout=8000)

    scen_panel = page.locator('[data-testid="show-scenario-panel"]')
    scen_panel.wait_for(state="visible", timeout=8000)
    page.locator('[data-testid="show-scenario-select"]').select_option("gain_staging_clip")
    page.locator('[data-testid="show-trigger-scenario"]').click()
    page.wait_for_timeout(150)
    scen_txt = (scen_panel.inner_text() or "").strip()
    assert "Gain" in scen_txt or "Clip" in scen_txt or "CH" in scen_txt, (
        f"Expected triggered scenario in show-scenario-panel: {scen_txt[:300]}"
    )

    builder = page.locator('[data-testid="show-scene-builder"]')
    builder.wait_for(state="visible", timeout=8000)
    stem_input = page.locator('[data-testid="show-stem-file-input"]')
    if stem_input.count() == 0:
        builder.locator("button").first.click()
        page.wait_for_timeout(150)

    stem_wav = synthesize_stereo_wav(scratch_tmp / "e2e_stem_pad.wav", duration_sec=0.5, sr=44100)
    stem_input.set_input_files(str(stem_wav))
    page.wait_for_timeout(250)

    bounce_btn = page.locator('[data-testid="show-stem-bounce"]')
    bounce_btn.wait_for(state="visible", timeout=5000)
    bounce_btn.click()
    page.wait_for_timeout(500)

    # Clear active scenarios cleanly
    page.evaluate("() => { const r = window.SF.show.getRunner(); if (r && r.stop) r.stop(); }")

    return {
        "pre28": dsp_res["pre28"],
        "paflMaxDiff": dsp_res["maxDiff"],
        "fpStripCh": ch_idx,
        "venueAlert": alert_txt,
        "stemUploaded": stem_wav.name,
    }


def check_12_v28_wave15(page: Any) -> Dict[str, Any]:
    # Reset show runner to idle so ShowRpgOverlay toast/HUD from earlier checks does not overlap flow-wizard-bar
    page.evaluate(
        """() => {
            window.scrollTo(0, 0);
            const r = window.SF && window.SF.show && window.SF.show.getRunner && window.SF.show.getRunner();
            if (r && r.load) {
                r.load("corporate_conference");
            }
        }"""
    )
    page.wait_for_timeout(150)
    # (a) 6-Step Guided Production Flow Wizard
    wizard_bar = page.locator('[data-testid="flow-wizard-bar"]')
    wizard_bar.wait_for(state="visible", timeout=8000)
    for step_idx in range(1, 7):
        page.locator(f'[data-testid="flow-step-{step_idx}"]').wait_for(state="visible", timeout=5000)

    page.locator('[data-testid="flow-step-1"]').click()
    page.locator('[data-testid="panel-iopatch"]').wait_for(state="visible", timeout=5000)

    expected_tabs = ["iopatch", "acoustics", "venue", "show", "library", "venue"]
    for idx, exp_tab in enumerate(expected_tabs[1:], start=2):
        page.evaluate("() => window.scrollTo(0, 0)")
        page.locator('[data-testid="flow-next-step"]').click()
        page.locator(f'[data-testid="panel-{exp_tab}"]').wait_for(state="visible", timeout=5000)
        cur_step = page.evaluate("() => window.SF.getCtx().flow && window.SF.getCtx().flow.step")
        assert cur_step == idx, f"Expected flow.step === {idx} after flow-next-step, got {cur_step}"

    # Step 6 locks fullscreen; exit then test flow-lock-fullscreen explicitly
    page.locator('[data-testid="venue-sim-root"].sf-v3d-fullscreen').wait_for(state="visible", timeout=5000)
    page.locator('[data-testid="venue-fullscreen-btn"]').click()
    page.wait_for_timeout(150)
    is_fs_after_exit = page.evaluate("() => Boolean(window.SF.getCtx().flow && window.SF.getCtx().flow.fullscreenShow)")
    assert not is_fs_after_exit, "Expected fullscreenShow === false after clicking venue-fullscreen-btn"

    page.evaluate("() => window.scrollTo(0, 0)")
    page.locator('[data-testid="flow-lock-fullscreen"]').click()
    page.locator('[data-testid="venue-sim-root"].sf-v3d-fullscreen').wait_for(state="visible", timeout=5000)
    page.locator('[data-testid="venue-fullscreen-btn"]').click()
    page.wait_for_timeout(150)

    # (b) 3D Drag-and-Drop Placement & Hands-Free SoftKeys
    page.locator('[data-testid="tab-venue"]').click()
    page.locator('[data-testid="panel-venue"]').wait_for(state="visible", timeout=5000)

    drag_btn = page.locator('[data-testid="venue-drag-mode"]')
    drag_btn.wait_for(state="visible", timeout=5000)
    if "is-on" not in (drag_btn.get_attribute("class") or ""):
        drag_btn.click()
        page.wait_for_timeout(120)
    page.locator('[data-testid="venue-drag-status"]').wait_for(state="visible", timeout=5000)
    page.locator('[data-testid="venue-fullscreen-btn"]').wait_for(state="visible", timeout=5000)

    softkey_bar = page.locator('[data-testid="venue-softkey-bar"]')
    softkey_bar.wait_for(state="visible", timeout=5000)
    for sk_idx in range(1, 7):
        page.locator(f'[data-testid="venue-softkey-{sk_idx}"]').wait_for(state="visible", timeout=5000)

    # Load corporate_conference and start so runner enters phase === "placement"
    with without_phase_countdown(page):
        page.evaluate(
            """() => {
                const r = window.SF.show.getRunner();
                r.load("corporate_conference");
                r.go();
            }"""
        )
        page.wait_for_timeout(150)
        phase_init = page.evaluate("() => window.SF.show.getRunner().getState().phase")
        assert phase_init == "placement", f"Expected initial phase 'placement', got {phase_init!r}"

        phases_seen = [phase_init]
        for exp_phase in ("soundcheck", "doors", "show"):
            page.locator('[data-testid="venue-softkey-2"]').click()
            page.wait_for_timeout(150)
            cur_phase = page.evaluate("() => window.SF.show.getRunner().getState().phase")
            assert cur_phase == exp_phase, f"Expected SK2 Next Phase -> {exp_phase!r}, got {cur_phase!r}"
            phases_seen.append(cur_phase)

        # Bus emit show:softkey -> outro, and toggle_fullscreen via applyControl
        page.evaluate(
            """() => {
                window.SF.bus.emit("show:softkey", { control: "softkey", key: 2, action: "next_phase", pressed: true });
            }"""
        )
        page.wait_for_timeout(150)
        phase_bus = page.evaluate("() => window.SF.show.getRunner().getState().phase")
        assert phase_bus == "outro", f"Expected SF.bus.emit('show:softkey') next_phase -> 'outro', got {phase_bus!r}"
        phases_seen.append(phase_bus)

    page.evaluate(
        """() => {
            window.SF.applyControl({ control: "softkey", key: 10, action: "toggle_fullscreen", pressed: true }, "ui");
        }"""
    )
    page.locator('[data-testid="venue-sim-root"].sf-v3d-fullscreen').wait_for(state="visible", timeout=5000)
    page.evaluate(
        """() => {
            window.SF.applyControl({ control: "softkey", key: 10, action: "toggle_fullscreen", pressed: true }, "ui");
        }"""
    )
    page.wait_for_timeout(120)

    # Verify Python QuMidiStreamParser decodes MMC SysEx & SoftKey Note On
    import importlib.util
    spec = importlib.util.spec_from_file_location("sonicforge_qu_desktop_e2e", str(SERVER_SCRIPT))
    assert spec is not None and spec.loader is not None
    desk_mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(desk_mod)
    py_parser = desk_mod.QuMidiStreamParser("classic", 0)
    mmc_events = py_parser.feed(bytes([0xF0, 0x7F, 0x7F, 0x06, 0x02, 0xF7, 0xF0, 0x7F, 0x7F, 0x06, 0x04, 0xF7]))
    assert any(ev.get("control") == "softkey" and ev.get("action") == "go_next" for ev, _ in mmc_events), (
        f"Expected Python QuMidiStreamParser MMC 0x02 -> go_next, got {mmc_events}"
    )
    assert any(ev.get("control") == "softkey" and ev.get("action") == "next_phase" for ev, _ in mmc_events), (
        f"Expected Python QuMidiStreamParser MMC 0x04 -> next_phase, got {mmc_events}"
    )

    # Reset runner cleanly to idle
    page.evaluate('() => { const r = window.SF.show.getRunner(); if (r && r.load) r.load("corporate_conference"); }')

    # (c) First-Person Small Processing Rectangle + Faders (Channel -> Mix M1)
    page.locator('[data-testid="panel-venue"]').get_by_role("button", name="FOH", exact=True).click()
    page.wait_for_timeout(200)
    page.evaluate('() => window.SF.applyControl({ control: "sel", ch: 0 }, "ui")')
    page.wait_for_timeout(150)

    proc_rect = page.locator('[data-testid="venue-fp-processing-rect"]')
    proc_rect.wait_for(state="visible", timeout=5000)
    ch_proc_txt = (proc_rect.inner_text() or "").strip()
    assert "CH 01" in ch_proc_txt, f"Expected CH 01 processing in venue-fp-processing-rect, got {ch_proc_txt!r}"

    page.evaluate('() => window.SF.applyControl({ control: "bus_fader", bus: "M1", db: -6 }, "ui")')
    page.wait_for_timeout(180)
    bus_proc_txt = (proc_rect.inner_text() or "").strip()
    assert "BUS M1" in bus_proc_txt and "-6" in bus_proc_txt, (
        f"Expected BUS M1 (-6 dB) in venue-fp-processing-rect after bus_fader, got {bus_proc_txt!r}"
    )
    bus_master = page.locator('[data-testid="venue-fp-bus-master"]')
    bus_master.wait_for(state="visible", timeout=5000)
    bus_master_txt = (bus_master.inner_text() or "").strip()
    assert "M1" in bus_master_txt and "-6" in bus_master_txt, (
        f"Expected M1 (-6) in venue-fp-bus-master, got {bus_master_txt!r}"
    )

    # (d) Real-world 1:1 dB preamp gain & -20 dB pad physics
    gain28 = page.evaluate("() => window.SF.engineHelpers.computePreampGainLin({ gain: 28, pad: false })")
    gain40 = page.evaluate("() => window.SF.engineHelpers.computePreampGainLin({ gain: 40, pad: false })")
    gain_pad = page.evaluate("() => window.SF.engineHelpers.computePreampGainLin({ gain: 28, pad: true })")
    assert abs(gain28 - 1.0) < 1e-6, f"Expected computePreampGainLin({{gain: 28, pad: false}}) === 1.0, got {gain28}"
    assert 3.9 < gain40 < 4.05, f"Expected computePreampGainLin({{gain: 40, pad: false}}) in (3.9, 4.05) (~+12 dB = 3.981), got {gain40}"
    assert 0.099 < gain_pad < 0.101, f"Expected computePreampGainLin({{gain: 28, pad: true}}) in (0.099, 0.101) (-20 dB = 0.10), got {gain_pad}"

    return {
        "flowStepsVerified": 6,
        "phasesAdvanced": phases_seen,
        "chProcPreview": ch_proc_txt[:48],
        "busProcPreview": bus_proc_txt[:48],
        "preampGain28": round(float(gain28), 6),
        "preampGain40": round(float(gain40), 3),
        "preampGainPad": round(float(gain_pad), 4),
    }


def check_13_v29_procedural(page: Any) -> Dict[str, Any]:
    # 1. Open Show tab and confirm procedural panel is visible
    page.evaluate("() => window.scrollTo(0, 0)")
    page.locator('[data-testid="show-tab"]').click()
    page.locator('[data-testid="panel-show"]').wait_for(state="visible", timeout=8000)
    proc_panel = page.locator('[data-testid="show-procedural-panel"]')
    proc_panel.wait_for(state="visible", timeout=8000)

    # 2. Generate deterministic Club Band Night (Pro, seed 4242)
    page.locator('[data-testid="proc-archetype-select"]').select_option("club_band_night")
    page.locator('[data-testid="proc-difficulty-select"]').select_option("pro")
    page.locator('[data-testid="proc-seed-input"]').fill("4242")
    page.locator('[data-testid="proc-generate-show"]').click()
    page.wait_for_timeout(250)

    # 3. Validate generated template metadata, schema validation, and 5 phases
    tpl_check = page.evaluate(
        """() => {
            const st = window.SF.show.getRunner().getState();
            const tpl = st && st.template;
            if (!tpl) return { ok: false, reason: "no_template" };
            const val = window.SF.show.validateTemplate(tpl);
            const phases = Array.from(new Set((tpl.cues || []).map(c => c.phase)));
            return {
                ok: true,
                id: tpl.id,
                name: tpl.name,
                procedural: tpl.procedural,
                seed: tpl.seed,
                archetype: tpl.archetype,
                difficulty: tpl.difficulty,
                valid: val && val.valid,
                errors: (val && val.errors) || [],
                warnings: (val && val.warnings) || [],
                phases,
                cueCount: (tpl.cues || []).length,
                inputCount: (tpl.inputs || []).length,
                scenarioSpecCount: (tpl.proceduralScenarios || []).length,
            };
        }"""
    )
    assert tpl_check.get("ok"), f"Procedural show template missing after generate: {tpl_check}"
    assert tpl_check["procedural"] is True, f"Expected template.procedural === true: {tpl_check}"
    assert tpl_check["seed"] == "4242", f"Expected template.seed === '4242': {tpl_check}"
    assert tpl_check["archetype"] == "club_band_night", f"Expected archetype 'club_band_night': {tpl_check}"
    assert tpl_check["difficulty"] == "pro", f"Expected difficulty 'pro': {tpl_check}"
    assert tpl_check["valid"] is True and len(tpl_check["errors"]) == 0, (
        f"Generated procedural template failed validateTemplate: {tpl_check}"
    )
    for req_phase in ("placement", "soundcheck", "doors", "show", "outro"):
        assert req_phase in tpl_check["phases"], f"Missing phase {req_phase!r} in generated show: {tpl_check['phases']}"

    proc_badge = page.locator('[data-testid="show-procedural-badge"]')
    seed_badge = page.locator('[data-testid="show-procedural-seed-badge"]')
    proc_badge.wait_for(state="visible", timeout=5000)
    seed_badge.wait_for(state="visible", timeout=5000)
    seed_badge_txt = (seed_badge.inner_text() or "").strip()
    assert "4242" in seed_badge_txt, f"Expected seed '4242' in show-procedural-seed-badge, got {seed_badge_txt!r}"

    # 4. Roll a procedural scenario from Show tab
    page.locator('[data-testid="proc-roll-scenario"]').click()
    page.wait_for_timeout(200)
    scen_after_show = page.evaluate(
        """() => {
            const st = window.SF.show.getRunner().getState();
            const active = (st && st.scenarios && st.scenarios.active) || [];
            const defs = active.map(a => {
                const d = (window.SF.show.SCENARIOS && window.SF.show.SCENARIOS[a.id]) || null;
                return { id: a.id, title: a.title || (d && d.title), procedural: Boolean(d && d.procedural), faultType: d && d.faultType };
            });
            return { count: active.length, active: defs };
        }"""
    )
    assert scen_after_show["count"] >= 1, f"Expected >= 1 active scenario after proc-roll-scenario: {scen_after_show}"
    assert scen_after_show["active"][0]["procedural"] is True, (
        f"Expected active[0] in SF.show.SCENARIOS to have procedural === true: {scen_after_show}"
    )
    first_ids = {item["id"] for item in scen_after_show["active"]}

    # 5. Switch to Venue 3D tab, verify alert + Roll Fault button, roll another scenario
    page.evaluate("() => window.scrollTo(0, 0)")
    page.locator('[data-testid="tab-venue"]').click()
    page.locator('[data-testid="panel-venue"]').wait_for(state="visible", timeout=8000)
    venue_alert = page.locator('[data-testid="venue-scenario-alert"]')
    venue_roll = page.locator('[data-testid="venue-roll-procedural-scenario"]')
    venue_alert.wait_for(state="visible", timeout=8000)
    venue_roll.wait_for(state="visible", timeout=8000)
    alert_before_txt = (venue_alert.inner_text() or "").strip()
    assert len(alert_before_txt) > 0, "venue-scenario-alert rendered empty text for procedural scenario"

    venue_roll.click()
    page.wait_for_timeout(200)
    scen_after_venue = page.evaluate(
        """() => {
            const st = window.SF.show.getRunner().getState();
            const active = (st && st.scenarios && st.scenarios.active) || [];
            const defs = active.map(a => {
                const d = (window.SF.show.SCENARIOS && window.SF.show.SCENARIOS[a.id]) || null;
                return { id: a.id, title: a.title || (d && d.title), procedural: Boolean(d && d.procedural), faultType: d && d.faultType };
            });
            return { count: active.length, active: defs };
        }"""
    )
    assert scen_after_venue["count"] >= 1, f"Expected >= 1 active scenario after venue roll: {scen_after_venue}"
    assert any(item["procedural"] for item in scen_after_venue["active"]), (
        f"Expected at least one procedural scenario active after venue roll: {scen_after_venue}"
    )
    second_ids = {item["id"] for item in scen_after_venue["active"]}
    assert (
        scen_after_venue["count"] > scen_after_show["count"]
        or bool(second_ids - first_ids)
    ), f"Expected venue roll to add a procedural scenario or new id: before={scen_after_show}, after={scen_after_venue}"

    # Clean up runner cleanly before Check 10 error audit
    page.evaluate("() => { const r = window.SF.show.getRunner(); if (r && r.stop) r.stop(); }")

    return {
        "templateId": tpl_check["id"],
        "seed": tpl_check["seed"],
        "archetype": tpl_check["archetype"],
        "phases": tpl_check["phases"],
        "cueCount": tpl_check["cueCount"],
        "scenarioSpecs": tpl_check["scenarioSpecCount"],
        "showRolledCount": scen_after_show["count"],
        "venueRolledCount": scen_after_venue["count"],
        "venueAlertPreview": alert_before_txt[:60],
    }


def check_14_v30_gain_feedback_fp_screen(page: Any, errors: ErrorCollector, dialogs: List[str]) -> Dict[str, Any]:
    # 1. Ensure we are in tab-venue and click FOH First-Person POV
    page.evaluate("() => window.scrollTo(0, 0)")
    page.locator('[data-testid="tab-venue"]').click()
    page.locator('[data-testid="panel-venue"]').wait_for(state="visible", timeout=8000)
    page.locator('[data-testid="panel-venue"]').get_by_role("button", name="FOH", exact=True).click()
    page.wait_for_timeout(200)

    # Ensure a channel (not a bus left selected from Check 12) is active so channel processing & PEQ SVG render
    page.locator('[data-testid="venue-fp-sel-0"]').wait_for(state="visible", timeout=5000)
    page.locator('[data-testid="venue-fp-sel-0"]').click()
    page.wait_for_timeout(150)

    # 2. Assert key FP mini console elements are visible
    for tid in (
        "venue-fp-console",
        "venue-fp-fader-bank",
        "venue-fp-processing-rect",
        "venue-fp-sel-0",
        "venue-fp-sel-3",
        "venue-fp-bus-sel",
        "venue-fp-peq-svg",
        "venue-fp-gbf-badge",
    ):
        page.locator(f'[data-testid="{tid}"]').wait_for(state="visible", timeout=5000)

    # 3. Verify side-by-side layout (fader bank sits to the left of virtual processing screen)
    fader_bank_box = page.locator('[data-testid="venue-fp-fader-bank"]').bounding_box()
    proc_rect_box = page.locator('[data-testid="venue-fp-processing-rect"]').bounding_box()
    assert fader_bank_box is not None and proc_rect_box is not None, (
        f"Missing bounding boxes: fader_bank={fader_bank_box}, proc_rect={proc_rect_box}"
    )
    assert fader_bank_box["x"] < proc_rect_box["x"], (
        f"Expected side-by-side layout with fader bank left of processing screen: "
        f"fader_bank={fader_bank_box}, proc_rect={proc_rect_box}"
    )

    # 4. Select CH 04 via SEL button and cycle screen tabs cleanly (PEQ -> Overview)
    proc_rect = page.locator('[data-testid="venue-fp-processing-rect"]')
    page.locator('[data-testid="venue-fp-sel-3"]').click()
    page.wait_for_timeout(150)
    ch4_txt = (proc_rect.inner_text() or "").strip()
    assert "CH 04" in ch4_txt, f"Expected 'CH 04' in venue-fp-processing-rect after clicking sel-3, got {ch4_txt!r}"

    page.locator('[data-testid="venue-fp-screen-tab-peq"]').click()
    page.locator('[data-testid="venue-fp-peq-svg"]').wait_for(state="visible", timeout=5000)
    page.locator('[data-testid="venue-fp-screen-tab-overview"]').click()
    page.locator('[data-testid="venue-fp-peq-svg"]').wait_for(state="visible", timeout=5000)

    # 5. Any-control auto-selection (PAFL, Fader, Mute)
    page.evaluate('() => window.SF.applyControl({ control: "pafl", ch: 1, value: true }, "ui")')
    page.wait_for_timeout(150)
    pafl_txt = (proc_rect.inner_text() or "").strip()
    assert "CH 02" in pafl_txt, f"Expected 'CH 02' after pafl ch=1, got {pafl_txt!r}"
    page.evaluate('() => window.SF.applyControl({ control: "pafl", ch: 1, value: false }, "ui")')
    page.wait_for_timeout(100)

    page.evaluate('() => window.SF.applyControl({ control: "fader", ch: 2, db: -3 }, "ui")')
    page.wait_for_timeout(150)
    fader_txt = (proc_rect.inner_text() or "").strip()
    strip2_txt = (page.locator('[data-testid="venue-fp-strip-2"]').inner_text() or "").strip()
    assert "CH 03" in fader_txt, f"Expected 'CH 03' after fader ch=2, got {fader_txt!r}"
    assert "-3" in strip2_txt, f"Expected '-3' in venue-fp-strip-2 after fader ch=2 db=-3, got {strip2_txt!r}"

    page.evaluate('() => window.SF.applyControl({ control: "mute", ch: 4, mute: true }, "ui")')
    page.wait_for_timeout(150)
    mute_txt = (proc_rect.inner_text() or "").strip()
    assert "CH 05" in mute_txt, f"Expected 'CH 05' after mute ch=4, got {mute_txt!r}"

    # Read live GBF badge text as a sanity check
    gbf_badge_txt = (page.locator('[data-testid="venue-fp-gbf-badge"]').inner_text() or "").strip()
    assert len(gbf_badge_txt) > 0, "Expected non-empty venue-fp-gbf-badge text"

    # 6. Preamp Gain -> Wall-Reflection Feedback Loop (pure computeAcousticsV2 evaluation using real concrete_bare material)
    fb_res = page.evaluate(
        """() => {
            const A = window.SF.acoustics;
            const room = {
                ...A.ROOM_PRESETS.club,
                surfaces: {
                    floor: "concrete_bare",
                    ceiling: "concrete_bare",
                    front: "concrete_bare",
                    back: "concrete_bare",
                    left: "concrete_bare",
                    right: "concrete_bare",
                },
            };
            const makeStrips = (gain, pad) => Array.from({ length: 24 }, (_, i) => {
                if (i === 3) {
                    return {
                        id: 3,
                        name: "CH 04",
                        mute: false,
                        fader: 0,
                        gain,
                        pad,
                        lrAssign: true,
                        sends: { M1: -10 },
                        mixAssigns: { M1: true },
                        mixPrePost: { M1: true },
                        hpf: false,
                        peqEnabled: false,
                        peqBands: [],
                    };
                }
                return {
                    id: i,
                    name: `CH ${i + 1}`,
                    mute: true,
                    fader: -60,
                    gain: 28,
                    pad: false,
                    lrAssign: true,
                    sends: { M1: -60 },
                    mixAssigns: { M1: true },
                    mixPrePost: { M1: true },
                };
            });
            const busMasters = {
                LR: { mute: false, fader: 0, geqEnabled: false, geqCuts: {} },
                M1: { mute: false, fader: 0, geqEnabled: false, geqCuts: {} },
            };
            const evalAt = (gain, pad) => {
                const strips = makeStrips(gain, pad);
                const scene = A.createDefaultAcousticScene(room, strips);
                const m = A.computeAcousticsV2({ scene, strips, busMasters, ringDrillActive: false });
                return {
                    gbfDb: m.gbfDb,
                    worstLoopDb: m.feedbackMatrix.worstLoopDb,
                    ringAlert: m.ringAlert,
                    wallReflectionSharePct: m.wallReflectionSharePct,
                    worstFeedbackHz: m.worstFeedbackHz,
                };
            };
            return {
                m24: evalAt(24, false),
                m52: evalAt(52, false),
                mPad: evalAt(52, true),
            };
        }"""
    )
    m24, m52, m_pad = fb_res["m24"], fb_res["m52"], fb_res["mPad"]
    assert m52["gbfDb"] < m24["gbfDb"] - 15, (
        f"Expected gain=52 GBF ({m52['gbfDb']}) < gain=24 GBF ({m24['gbfDb']}) - 15"
    )
    assert m52["ringAlert"] is True, f"Expected ringAlert=true at gain=52 in bare-concrete room, got {m52}"
    assert m52["wallReflectionSharePct"] > 0, (
        f"Expected wallReflectionSharePct > 0 in bare-concrete room, got {m52}"
    )
    assert m_pad["gbfDb"] > m52["gbfDb"] + 15, (
        f"Expected pad=true GBF ({m_pad['gbfDb']}) > unpadded gain=52 GBF ({m52['gbfDb']}) + 15"
    )
    assert abs((m52["worstLoopDb"] - m24["worstLoopDb"]) - 28.0) < 0.2, (
        f"Expected +28 dB worstLoopDb jump (24->52), got {m24['worstLoopDb']} -> {m52['worstLoopDb']}"
    )
    assert abs((m52["worstLoopDb"] - m_pad["worstLoopDb"]) - 20.0) < 0.2, (
        f"Expected -20 dB worstLoopDb drop with pad, got {m52['worstLoopDb']} -> {m_pad['worstLoopDb']}"
    )

    # 7. Python QuMidiStreamParser decodes Qu-24 Custom Layer DAW Strip SEL (channel N+1, Note On 0x23)
    import importlib.util
    spec = importlib.util.spec_from_file_location("sonicforge_qu_desktop_e2e_v30", str(SERVER_SCRIPT))
    assert spec is not None and spec.loader is not None
    desk_mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(desk_mod)
    daw_parser = desk_mod.QuMidiStreamParser("classic", 0, accept_daw_strips=True, known_qu_midi_ch=0)
    daw_events = daw_parser.feed(bytes([0x91, 0x23, 0x7F]))
    assert any(
        ev.get("control") == "sel" and ev.get("ch") == 3 and ev.get("source") == "daw_strip"
        for ev, _ in daw_events
    ), f"Expected DAW strip SEL ch=3 source='daw_strip', got {daw_events}"

    # 8. Confirm zero console/page/local-HTTP errors and zero dialogs so far
    errors.assert_clean()
    assert len(dialogs) == 0, f"Unexpected dialogs in Check 14: {dialogs}"

    return {
        "sideBySide": {"faderBankX": round(fader_bank_box["x"], 1), "procRectX": round(proc_rect_box["x"], 1)},
        "gbfBadge": gbf_badge_txt,
        "feedbackLoop": fb_res,
        "dawSelDecoded": True,
    }


def check_15_v31_closed_loop_foh_countdown_manual(
    page: Any,
    errors: ErrorCollector,
    dialogs: List[str],
) -> Dict[str, Any]:
    # Load corporate_conference first so SF.patch includes CH 01..12 (incl. CH 04 sm58 & CH 11 Laptop direct_line)
    page.evaluate(
        """() => {
            window.scrollTo(0, 0);
            const r = window.SF && window.SF.show && window.SF.show.getRunner && window.SF.show.getRunner();
            if (r && r.load) r.load("corporate_conference");
        }"""
    )
    page.wait_for_timeout(180)

    # 1. Closed-Loop Laptop/DI Feedback Immunity (concrete_bare room, all 6 surfaces)
    cl_res = page.evaluate(
        """() => {
            const A = window.SF.acoustics;
            if (!A || typeof A.computeAcousticsV2 !== "function" || typeof A.isClosedLoopInput !== "function") {
                throw new Error("SF.acoustics closed-loop APIs missing");
            }
            const room = {
                ...A.ROOM_PRESETS.club,
                surfaces: {
                    floor: "concrete_bare",
                    ceiling: "concrete_bare",
                    front: "concrete_bare",
                    back: "concrete_bare",
                    left: "concrete_bare",
                    right: "concrete_bare",
                },
            };
            const makeStrips = (withLaptop, withSm58) => Array.from({ length: 24 }, (_, i) => {
                if (i === 10 && withLaptop) {
                    return {
                        id: 10,
                        name: "Laptop",
                        micId: "direct_line",
                        inputType: "line",
                        closedLoop: true,
                        mute: false,
                        fader: 10,
                        gain: 60,
                        pad: false,
                        lrAssign: true,
                        sends: { M1: 10 },
                        mixAssigns: { M1: true },
                        mixPrePost: { M1: true },
                        hpf: false,
                        peqEnabled: false,
                        peqBands: [],
                    };
                }
                if (i === 3 && withSm58) {
                    return {
                        id: 3,
                        name: "CH 04",
                        micId: "sm58",
                        mute: false,
                        fader: 0,
                        gain: 52,
                        pad: false,
                        lrAssign: true,
                        sends: { M1: -10 },
                        mixAssigns: { M1: true },
                        mixPrePost: { M1: true },
                        hpf: false,
                        peqEnabled: false,
                        peqBands: [],
                    };
                }
                return {
                    id: i,
                    name: `CH ${i + 1}`,
                    mute: true,
                    fader: -60,
                    gain: 28,
                    pad: false,
                    lrAssign: true,
                    sends: { M1: -60 },
                    mixAssigns: { M1: true },
                    mixPrePost: { M1: true },
                };
            });
            const busMasters = {
                LR: { mute: false, fader: 0, geqEnabled: false, geqCuts: {} },
                M1: { mute: false, fader: 0, geqEnabled: false, geqCuts: {} },
            };
            const evalCase = (withLaptop, withSm58) => {
                const strips = makeStrips(withLaptop, withSm58);
                const scene = A.createDefaultAcousticScene(room, strips);
                if (scene.mics && scene.mics[10]) {
                    scene.mics[10] = {
                        ...scene.mics[10],
                        stripId: 10,
                        micId: "direct_line",
                        acousticPickup: false,
                    };
                }
                if (scene.mics && scene.mics[3]) {
                    scene.mics[3] = {
                        ...scene.mics[3],
                        stripId: 3,
                        micId: "sm58",
                    };
                }
                const m = A.computeAcousticsV2({ scene, strips, busMasters, ringDrillActive: false });
                const pm10 = (m.perMic && (m.perMic.find(p => p && p.stripId === 10) || m.perMic[10])) || null;
                return {
                    ringAlert: m.ringAlert,
                    entryCount: (m.feedbackMatrix && m.feedbackMatrix.entries || []).length,
                    laptopEntries: (m.feedbackMatrix && m.feedbackMatrix.entries || []).filter(e => e.stripId === 10).length,
                    nom: m.feedbackMatrix ? m.feedbackMatrix.nom : null,
                    pm10ClosedLoop: Boolean(pm10 && pm10.closedLoop),
                    pm10FeedbackImmune: Boolean(pm10 && pm10.feedbackImmune),
                    worstLoopDb: m.feedbackMatrix ? m.feedbackMatrix.worstLoopDb : null,
                };
            };
            return {
                isDirectLineClosed: A.isClosedLoopInput("direct_line"),
                isSm58Closed: A.isClosedLoopInput("sm58"),
                laptopOnly: evalCase(true, false),
                sm58Only: evalCase(false, true),
                both: evalCase(true, true),
            };
        }"""
    )
    assert cl_res["isDirectLineClosed"] is True and cl_res["isSm58Closed"] is False, cl_res
    lap = cl_res["laptopOnly"]
    sm = cl_res["sm58Only"]
    both = cl_res["both"]
    assert lap["ringAlert"] is False, f"Expected direct_line Laptop ringAlert === false, got {lap}"
    assert lap["entryCount"] == 0, f"Expected 0 feedback entries for direct_line Laptop, got {lap}"
    assert lap["pm10ClosedLoop"] is True and lap["pm10FeedbackImmune"] is True, (
        f"Expected perMic[10] closedLoop & feedbackImmune true, got {lap}"
    )
    assert sm["ringAlert"] is True, f"Expected sm58 vocal mic ringAlert === true, got {sm}"
    assert both["nom"] == sm["nom"] and both["laptopEntries"] == 0, (
        f"Expected closed-loop Laptop excluded from NOM and feedback entries: sm58={sm}, both={both}"
    )

    # 2. FOH Objectives Pop-Up (Windowed + Fullscreen) & Closed-Loop Badge
    page.locator('[data-testid="tab-venue"]').click()
    page.locator('[data-testid="panel-venue"]').wait_for(state="visible", timeout=8000)
    page.locator('[data-testid="panel-venue"]').get_by_role("button", name="FOH", exact=True).click()
    page.wait_for_timeout(200)

    page.evaluate("() => window.SF.show.getRunner().go()")
    page.wait_for_timeout(200)

    fp_obj = page.locator('[data-testid="venue-fp-objectives-popup"]')
    fp_narr = page.locator('[data-testid="venue-fp-narrator-line"]')
    fp_obj.wait_for(state="visible", timeout=5000)
    fp_narr.wait_for(state="visible", timeout=5000)
    narr_init_txt = (fp_narr.inner_text() or "").strip()
    assert len(narr_init_txt) > 0, "Expected non-empty venue-fp-narrator-line"

    sel10 = page.locator('[data-testid="venue-fp-sel-10"]')
    sel10.wait_for(state="visible", timeout=5000)
    sel10.click()
    page.wait_for_timeout(150)
    gbf_laptop_txt = (page.locator('[data-testid="venue-fp-gbf-badge"]').inner_text() or "").strip()
    assert "NO FEEDBACK" in gbf_laptop_txt.upper(), (
        f"Expected 'NO FEEDBACK' badge on CH 11 Laptop direct_line, got {gbf_laptop_txt!r}"
    )

    # Enter Fullscreen Lock: venue-fp-objectives-popup stays visible; global rpg-objective-popup yields
    fs_btn = page.locator('[data-testid="venue-fullscreen-btn"]')
    fs_btn.click()
    page.locator('[data-testid="venue-sim-root"].sf-v3d-fullscreen').wait_for(state="visible", timeout=5000)
    fp_obj.wait_for(state="visible", timeout=5000)
    assert page.locator('[data-testid="rpg-objective-popup"]').count() == 0 or not page.locator(
        '[data-testid="rpg-objective-popup"]'
    ).is_visible(), "Expected global rpg-objective-popup to yield/hide inside fullscreen FOH POV"
    fs_btn.click()
    page.wait_for_timeout(150)
    is_fs_exit = page.evaluate("() => Boolean(window.SF.getCtx().flow && window.SF.getCtx().flow.fullscreenShow)")
    assert not is_fs_exit, "Expected fullscreenShow === false after exiting fullscreen"

    # 3. Visual & Audible Phase Countdown + Manual Faders Preserved
    audio_cue_res = page.evaluate(
        """() => {
            window.SF.applyControl({ control: "fader", ch: 10, db: -25 }, "ui");
            window.SF.applyControl({ control: "fader", ch: 0, db: -18 }, "ui");
            const r = window.SF.show.getRunner();
            r.setPhaseCountdownConfig({ enabled: true, seconds: 2, audioEnabled: true });
            r.setManualMixMode(true);
            const hasPlayCue = Boolean(window.SF.audio && typeof window.SF.audio.playCountdownCue === "function");
            const cueOut = hasPlayCue ? window.SF.audio.playCountdownCue(0, "GO") : null;
            return { hasPlayCue, cueOut };
        }"""
    )
    assert audio_cue_res["hasPlayCue"] is True, f"Missing window.SF.audio.playCountdownCue: {audio_cue_res}"
    assert audio_cue_res["cueOut"] and audio_cue_res["cueOut"].get("mode") == "go", (
        f"Unexpected playCountdownCue(0) return value: {audio_cue_res}"
    )

    try:
        # placement -> soundcheck via SoftKey 2 (triggers countdown overlay)
        page.locator('[data-testid="venue-softkey-2"]').click()
        cd_overlay = page.locator('[data-testid="venue-phase-countdown"]')
        cd_num = page.locator('[data-testid="venue-countdown-number"]')
        cd_prep = page.locator('[data-testid="venue-countdown-prep"]')
        cd_skip = page.locator('[data-testid="venue-countdown-skip"]')
        cd_overlay.wait_for(state="visible", timeout=5000)
        cd_num.wait_for(state="visible", timeout=5000)
        cd_prep.wait_for(state="visible", timeout=5000)
        prep_txt = (cd_prep.inner_text() or "").strip()
        assert len(prep_txt) > 0, "Expected non-empty narrator prep guidance in venue-countdown-prep"

        cd_skip.click()
        page.wait_for_timeout(150)
        phase_sc = page.evaluate("() => window.SF.show.getRunner().getState().phase")
        assert phase_sc == "soundcheck", f"Expected phase 'soundcheck' after GO Now skip, got {phase_sc!r}"

        # soundcheck -> doors via SoftKey 2 countdown + GO Now skip
        page.locator('[data-testid="venue-softkey-2"]').click()
        cd_overlay.wait_for(state="visible", timeout=5000)
        cd_skip.wait_for(state="visible", timeout=5000)
        cd_skip.click()
        page.wait_for_timeout(180)

        after_doors = page.evaluate(
            """() => {
                const st = window.SF.show.getRunner().getState();
                const snap = window.SF.getCtx().snapshot;
                const hist = (st.rpg && st.rpg.narratorHistory) || [];
                const doorsCueEntry = [...hist].reverse().find(h => h && h.phase === "doors" && h.kind === "cue") || null;
                const doorsCueNarr = doorsCueEntry ? String(doorsCueEntry.text || "") : "";
                return {
                    phase: st.phase,
                    manualMixMode: st.manualMixMode,
                    ch11Fader: snap.strips[10] ? snap.strips[10].fader : null,
                    ch01Fader: snap.strips[0] ? snap.strips[0].fader : null,
                    doorsCueNarr,
                    nextPrepSummary: String((st.rpg && st.rpg.nextPrepSummary) || ""),
                    nextPrepCount: ((st.rpg && st.rpg.nextPrepSteps) || []).length,
                };
            }"""
        )
        assert after_doors["phase"] == "doors", f"Expected phase 'doors', got {after_doors}"
        assert after_doors["manualMixMode"] is True, f"Expected manualMixMode === true: {after_doors}"
        assert abs(float(after_doors["ch11Fader"]) - (-25.0)) < 0.1, (
            f"Expected CH 11 user fader preserved at -25 dB, got {after_doors}"
        )
        assert abs(float(after_doors["ch01Fader"]) - (-18.0)) < 0.1, (
            f"Expected CH 01 user fader preserved at -18 dB, got {after_doors}"
        )
        fp_obj_txt = (fp_obj.inner_text() or "").strip()
        assert "manual faders" in after_doors["doorsCueNarr"].lower(), (
            f"Expected doors cue narrator entry to include manual prep instructions: {after_doors}"
        )
        assert len(after_doors["nextPrepSummary"]) > 0 or after_doors["nextPrepCount"] > 0, (
            f"Expected non-empty nextPrepSummary/nextPrepSteps at doors: {after_doors}"
        )
        assert "manual faders" in fp_obj_txt.lower(), (
            f"Expected venue-fp-objectives-popup to display Manual Faders guidance: {fp_obj_txt!r}"
        )
    finally:
        page.evaluate(
            """() => {
                const r = window.SF && window.SF.show && window.SF.show.getRunner && window.SF.show.getRunner();
                if (r && typeof r.setPhaseCountdownConfig === "function") {
                    r.setPhaseCountdownConfig({ enabled: true, seconds: 3, audioEnabled: true });
                }
                if (r && typeof r.stop === "function") r.stop();
            }"""
        )

    # 4. Zero console/page/local-HTTP errors and zero dialogs
    errors.assert_clean()
    assert len(dialogs) == 0, f"Unexpected dialogs in Check 15: {dialogs}"

    return {
        "laptopClosedLoop": {"ringAlert": lap["ringAlert"], "entries": lap["entryCount"], "nom": lap["nom"]},
        "sm58Contrast": {"ringAlert": sm["ringAlert"], "nom": sm["nom"], "bothNom": both["nom"]},
        "gbfLaptopBadge": gbf_laptop_txt,
        "countdownPrepPreview": prep_txt[:60],
        "preservedFaders": [after_doors["ch01Fader"], after_doors["ch11Fader"]],
    }


def main() -> int:
    scratch_tmp = Path(tempfile.mkdtemp(prefix="sf_e2e_tmp_"))
    data_dir = Path(tempfile.mkdtemp(prefix="sf_e2e_data_"))
    port = pick_free_port()
    base_url = f"http://127.0.0.1:{port}"
    env = os.environ.copy()
    env["TMPDIR"] = str(scratch_tmp)
    env["TEMP"] = str(scratch_tmp)
    env["TMP"] = str(scratch_tmp)
    os.environ["TMPDIR"] = str(scratch_tmp)
    tempfile.tempdir = str(scratch_tmp)

    server_log_path = scratch_tmp / "server.log"
    server_log_fh = open(server_log_path, "w", encoding="utf-8")
    proc: Optional[subprocess.Popen] = None
    results: Dict[str, Any] = {}
    errors = ErrorCollector(base_url)
    dialogs: List[str] = []

    try:
        proc = subprocess.Popen(
            [
                sys.executable,
                str(SERVER_SCRIPT),
                "--port",
                str(port),
                "--no-browser",
                "--data-dir",
                str(data_dir),
            ],
            cwd=str(PROJECT_ROOT),
            env=env,
            stdout=server_log_fh,
            stderr=subprocess.STDOUT,
        )
        info = wait_for_server(base_url, proc)
        print(f"[setup] Ephemeral server ready on {base_url} (dataDir={info.get('dataDir')})")

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=CHROMIUM_ARGS)
            try:
                context = browser.new_context(viewport={"width": 1440, "height": 900})
                context.add_init_script(
                    """() => {
                        window.__sfConfirmCalls = 0;
                        const origConfirm = window.confirm;
                        window.confirm = function (...args) {
                            window.__sfConfirmCalls = (window.__sfConfirmCalls || 0) + 1;
                            return origConfirm ? origConfirm.apply(this, args) : false;
                        };
                    }"""
                )
                page = context.new_page()
                errors.attach(page, "main")

                def on_dialog(dlg: Any) -> None:
                    dialogs.append(f"{dlg.type}: {dlg.message}")
                    dlg.dismiss()

                page.on("dialog", on_dialog)

                results["check1_mount_tabs"] = check_1_mount_and_tabs(page, base_url)
                print(f"[PASS] Check 1 — Mount & 10 Tabs: {results['check1_mount_tabs']['tabsChecked']} tabs")

                results["check2_library_audio"] = check_2_library_and_offline_audio(page, base_url, scratch_tmp)
                print(f"[PASS] Check 2 — Library & OfflineAudioContext: {results['check2_library_audio']}")

                results["check3_acoustics_venue3d"] = check_3_acoustics_and_venue3d(page)
                print(f"[PASS] Check 3 — Acoustic Lab & Venue3D: rt60={results['check3_acoustics_venue3d']['rt60ByPreset']}, autoNotch={results['check3_acoustics_venue3d']['autoNotchGbf']}")

                results["check4_telemetry_share"] = check_4_telemetry_scorecard_and_share(page, context, base_url, errors)
                print(f"[PASS] Check 4 — Telemetry, Scorecard & XSS-Safe Share: {results['check4_telemetry_share']}")

                results["check5_coach_persist"] = check_5_coach_and_persistence(page, base_url)
                print(f"[PASS] Check 5 — Coach, Guards, Ring-Out & Persistence: {results['check5_coach_persist']}")

                results["check6_io_patch_add_subtract"] = check_6_io_patch_add_subtract(page, dialogs)
                print(f"[PASS] Check 6 — I/O Patch Add/Subtract & Undo: {results['check6_io_patch_add_subtract']}")

                results["check7_prepost_mix_assign"] = check_7_prepost_fader_and_mix_assign(page)
                print(f"[PASS] Check 7 — Pre/Post Fader & Mix Assign: {results['check7_prepost_mix_assign']}")

                results["check8_shure_lavs"] = check_8_shure_lav_mics(page)
                print(f"[PASS] Check 8 — Shure Lav Mics: {results['check8_shure_lavs']}")

                results["check9_show_templates"] = check_9_show_templates_run_of_show(page, base_url)
                print(f"[PASS] Check 9 — Show Templates & Run of Show: {results['check9_show_templates']}")

                results["check11_v25_wave9"] = check_11_v25_wave9(page, scratch_tmp)
                print(f"[PASS] Check 11 — v2.5 Gain/PAFL, Venue3D Mini Console & Show Builder/Stems/Scenarios: {results['check11_v25_wave9']}")

                results["check12_v28_wave15"] = check_12_v28_wave15(page)
                print(f"[PASS] Check 12 — v2.8 Flow Wizard, 3D Drag/Fullscreen/SoftKeys, FP Proc Rect & 1:1 dB Gain: {results['check12_v28_wave15']}")

                results["check13_v29_procedural"] = check_13_v29_procedural(page)
                print(f"[PASS] Check 13 — v2.9 Procedural Show & Scenario Generator: {results['check13_v29_procedural']}")

                results["check14_v30_gain_feedback_fp_screen"] = check_14_v30_gain_feedback_fp_screen(page, errors, dialogs)
                print(f"[PASS] Check 14 — v3.0 Preamp Gain/Wall-Reflection Feedback, FP Qu-24 Screen & DAW SEL: {results['check14_v30_gain_feedback_fp_screen']}")

                results["check15_v31_closed_loop_foh_countdown_manual"] = check_15_v31_closed_loop_foh_countdown_manual(page, errors, dialogs)
                print(f"[PASS] Check 15 — v3.1 Closed-Loop Feedback Immunity, FOH Objectives Pop-Up, Countdown & Manual Faders: {results['check15_v31_closed_loop_foh_countdown_manual']}")

                errors.assert_clean()
                results["check10_zero_errors"] = {
                    "consoleErrors": 0,
                    "pageErrors": 0,
                    "localHttpErrors": 0,
                    "dialogs": len(dialogs),
                    "ignoredFontWarnings": len(errors.ignored_warnings),
                }
                assert len(dialogs) == 0, f"Unexpected dialogs across session: {dialogs}"
                print(f"[PASS] Check 10 — Zero console/page/local-HTTP errors (ignored font warnings: {len(errors.ignored_warnings)})")
                if errors.ignored_warnings:
                    for w in errors.ignored_warnings[:5]:
                        print(f"       {w}")
            finally:
                browser.close()

        print("[ALL PASS] 15/15 E2E checks passed.")
        return 0
    except Exception as exc:
        import traceback
        traceback.print_exc(file=sys.stderr)
        print(f"[FAIL] {exc}", file=sys.stderr)
        if errors.console_errors or errors.page_errors or errors.http_errors:
            print("Collected errors:", file=sys.stderr)
            for item in errors.page_errors + errors.console_errors + errors.http_errors:
                print(f"  - {item}", file=sys.stderr)
        server_log_fh.flush()
        try:
            log_tail = server_log_path.read_text(encoding="utf-8", errors="replace")[-2000:]
            if log_tail.strip():
                print("--- Server log tail ---\n" + log_tail, file=sys.stderr)
        except OSError:
            pass
        return 1
    finally:
        if proc is not None and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=5.0)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=3.0)
        try:
            server_log_fh.close()
        except OSError:
            pass
        shutil.rmtree(data_dir, ignore_errors=True)
        shutil.rmtree(scratch_tmp, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
