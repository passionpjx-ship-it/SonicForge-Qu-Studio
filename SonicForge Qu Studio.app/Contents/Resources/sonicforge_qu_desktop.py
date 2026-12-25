#!/usr/bin/env python3
"""
SonicForge Qu Studio — Standalone Local Desktop Host & Allen & Heath Qu-Net Server
Zero external Python dependencies required (Python 3.8+ standard library only).

Implements the official Allen & Heath Qu Mixer MIDI Protocol Firmware V1.9+ (ISS.2)
over TCP port 51325 (with Qu-5/6/7 `qu96` compatibility branch), plus built-in
Virtual Qu-24 Hardware Simulator and RFC 6455 WebSocket bridge on `/ws/qu`.

Usage:
    python3 sonicforge_qu_desktop.py [--port 3000] [--no-browser]
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import collections
import copy
import hashlib
import io
import json
import math
import mimetypes
import os
import shutil
import socket
import stat
import struct
import subprocess
import sys
import tarfile
import time
import traceback
import urllib.parse
import webbrowser
import zipfile
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Set, Tuple, Union

_THIS_RESOURCE_DIR = str(Path(__file__).resolve().parent)
if _THIS_RESOURCE_DIR not in sys.path:
    sys.path.insert(0, _THIS_RESOURCE_DIR)

from sonicforge_store import (
    MAX_BLOB_BYTES,
    MAX_JSON_BYTES,
    SonicForgeStore,
    StoreError,
    parse_range_header,
)

# ---------------- Official Allen & Heath Qu V1.9+ (ISS.2) Constants ----------------

QU_CLASSIC_INPUT_BASE = 0x20
QU_CLASSIC_INPUT_COUNT = 24
QU_CLASSIC_INPUT_MAX_BYTE = 0x3F  # Accept 0x20..0x3F on RX (Qu-32), ignore idx >= 24

QU_BUS_BYTE: Dict[str, int] = {
    "LR": 0x67,
    "M1": 0x60,
    "M2": 0x61,
    "M3": 0x62,
    "M4": 0x63,
    "M5_6": 0x64,
    "M7_8": 0x65,
    "M9_10": 0x66,
    "GRP1": 0x68,
    "GRP2": 0x69,
    "MTX1": 0x6C,
    "MTX2": 0x6D,
    "FX1": 0x00,
    "FX2": 0x01,
    "FX3": 0x02,
    "FX4": 0x03,
}
QU_BYTE_TO_BUS: Dict[int, str] = {v: k for k, v in QU_BUS_BYTE.items()}

# Separate Send / Mix Assign / Pre-Post destination index (CC 38 / VX)
QU_SEND_VX: Dict[str, int] = {
    "M1": 0x00,
    "M2": 0x01,
    "M3": 0x02,
    "M4": 0x03,
    "M5_6": 0x04,
    "M7_8": 0x05,
    "M9_10": 0x06,
    "LR": 0x07,
    "GRP1": 0x08,
    "GRP2": 0x09,
    "MTX1": 0x0C,
    "MTX2": 0x0D,
    "FX1": 0x10,
    "FX2": 0x11,
    "FX3": 0x12,
    "FX4": 0x13,
}
QU_VX_TO_BUS: Dict[int, str] = {v: k for k, v in QU_SEND_VX.items()}

QU_STEREO_PAN_BUSES: Set[str] = {"M5_6", "M7_8", "M9_10", "LR", "GRP1", "GRP2", "MTX1", "MTX2"}

QU_STFX_CODES: List[str] = [
    "ST1", "ST2", "ST3",
    "FX1", "FX2", "FX3", "FX4",
    "DCA1", "DCA2", "DCA3", "DCA4",
    "MTX3",
]
QU_STFX_BYTES: List[int] = [
    0x40, 0x41, 0x42,
    0x08, 0x09, 0x0A, 0x0B,
    0x10, 0x11, 0x12, 0x13,
    0x6D,
]
QU_MUTE_GROUP_BYTES: List[int] = [0x50, 0x51, 0x52, 0x53]
QU_LR_VX = 0x07

QU_MODEL_BY_BOX_ID: Dict[int, str] = {
    1: "Qu-16",
    2: "Qu-24",
    3: "Qu-32",
    4: "Qu-Pac",
    5: "Qu-SB",
}

QU_SOFTKEY_ACTIONS: Dict[int, str] = {
    1: "go_next",
    2: "next_phase",
    3: "prev_cue",
    4: "toggle_pause",
    5: "check_next",
    6: "toggle_ptt",
    7: "cycle_pov",
    8: "toggle_pafl",
    9: "apply_placement",
    10: "toggle_fullscreen",
}

QU_MMC_SOFTKEY_MAP: Dict[int, Tuple[int, str]] = {
    0x02: (1, "go_next"),
    0x04: (2, "next_phase"),
    0x05: (3, "prev_cue"),
    0x01: (4, "toggle_pause"),
    0x06: (5, "check_next"),
}

QU_NAME_QUERY_CH_BYTES: List[int] = (
    list(range(0x20, 0x38))
    + [0x60, 0x61, 0x62, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6C, 0x6D]
    + [0x40, 0x41, 0x42, 0x08, 0x09, 0x0A, 0x0B, 0x10, 0x11, 0x12, 0x13]
)

MIX_BUS_KEYS: List[str] = [
    "LR", "M1", "M2", "M3", "M4", "M5_6", "M7_8", "M9_10",
    "FX1", "FX2", "FX3", "FX4", "GRP1", "GRP2", "MTX1", "MTX2",
]
SEND_BUS_KEYS: List[str] = [k for k in MIX_BUS_KEYS if k != "LR"]

GEQ_FREQS: List[int] = [
    31, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630,
    800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000,
]

PEQ_BAND_BASES: List[int] = [0x01, 0x05, 0x09, 0x0D]
PEQ_BW_WIDE = 1.5
PEQ_BW_NARROW = 1.0 / 9.0

# Official 13-point fader / send taper (0.0 dB === 0x62 / 98)
QU_FADER_TAPER: List[Tuple[float, int]] = [
    (-60.0, 0x00),
    (-45.0, 0x0C),
    (-40.0, 0x10),
    (-35.0, 0x17),
    (-30.0, 0x1F),
    (-25.0, 0x27),
    (-20.0, 0x2F),
    (-15.0, 0x36),
    (-10.0, 0x3F),
    (-5.0, 0x4F),
    (0.0, 0x62),
    (5.0, 0x72),
    (10.0, 0x7F),
]

# Official V1.9+ NRPN Parameter IDs (CC 98) — NEVER emit 0x5F (Remote Shutdown!)
QU_PARAM: Dict[str, int] = {
    "PEQ_LF_GAIN": 0x01,
    "PEQ_LF_FREQ": 0x02,
    "PEQ_LF_WIDTH": 0x03,
    "PEQ_LF_TYPE": 0x04,
    "PEQ_LM_GAIN": 0x05,
    "PEQ_LM_FREQ": 0x06,
    "PEQ_LM_WIDTH": 0x07,
    "PEQ_HM_GAIN": 0x09,
    "PEQ_HM_FREQ": 0x0A,
    "PEQ_HM_WIDTH": 0x0B,
    "PEQ_HF_GAIN": 0x0D,
    "PEQ_HF_FREQ": 0x0E,
    "PEQ_HF_WIDTH": 0x0F,
    "PEQ_HF_TYPE": 0x10,
    "PEQ_IN": 0x11,
    "HPF_FREQ": 0x13,
    "HPF_IN": 0x14,
    "PAN": 0x16,
    "FADER": 0x17,
    "LR_ASSIGN": 0x18,
    "PREAMP_GAIN": 0x19,
    "SEND_LEVEL": 0x20,
    "GATE_ATTACK": 0x41,
    "GATE_RELEASE": 0x42,
    "GATE_HOLD": 0x43,
    "GATE_THRESH": 0x44,
    "GATE_DEPTH": 0x45,
    "GATE_IN": 0x46,
    "MIX_PRE_POST": 0x50,
    "PAFL": 0x51,
    "USB_TRIM": 0x52,
    "ST_TRIM": 0x54,
    "MIX_ASSIGN": 0x55,
    "PREAMP_SOURCE": 0x57,
    "DSNAKE_GAIN": 0x58,
    "DSNAKE_PAD": 0x59,
    "DSNAKE_48V": 0x5A,
    "DSNAKE_PATCH": 0x5D,
    "COMP_TYPE": 0x61,
    "COMP_ATTACK": 0x62,
    "COMP_RELEASE": 0x63,
    "COMP_KNEE": 0x64,
    "COMP_RATIO": 0x65,
    "COMP_THRESH": 0x66,
    "COMP_MAKEUP": 0x67,
    "COMP_IN": 0x68,
    "PHANTOM_48V": 0x69,
    "POLARITY": 0x6A,
    "DELAY_TIME": 0x6C,
    "DELAY_IN": 0x6D,
    "GEQ_GAIN": 0x70,
    "GEQ_IN": 0x71,
}

# Discrete / switch parameter IDs that must stay strictly FIFO (never coalesced)
DISCRETE_NRPN_PARAMS: Set[int] = {
    QU_PARAM["PEQ_LF_TYPE"],
    QU_PARAM["PEQ_HF_TYPE"],
    QU_PARAM["PEQ_IN"],
    QU_PARAM["HPF_IN"],
    QU_PARAM["LR_ASSIGN"],
    QU_PARAM["GATE_IN"],
    QU_PARAM["MIX_PRE_POST"],
    QU_PARAM["PAFL"],
    QU_PARAM["MIX_ASSIGN"],
    QU_PARAM["PREAMP_SOURCE"],
    QU_PARAM["DSNAKE_PAD"],
    QU_PARAM["DSNAKE_48V"],
    QU_PARAM["DSNAKE_PATCH"],
    QU_PARAM["COMP_TYPE"],
    QU_PARAM["COMP_KNEE"],
    QU_PARAM["COMP_IN"],
    QU_PARAM["PHANTOM_48V"],
    QU_PARAM["POLARITY"],
    QU_PARAM["DELAY_IN"],
    QU_PARAM["GEQ_IN"],
}

CONTINUOUS_CONTROLS: Set[str] = {
    "fader", "bus_fader", "stfx_fader", "send", "pan",
    "preamp_gain", "usb_trim", "st_trim", "hpf_freq",
    "peq_freq", "peq_gain", "peq_q",
    "gate_thresh", "gate_depth", "gate_attack", "gate_hold", "gate_release",
    "comp_thresh", "comp_ratio", "comp_attack", "comp_release", "comp_makeup",
    "delay_time", "geq_band",
}


# ---------------- Scaling & Conversion Helpers ----------------

def clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def round_half(val: float) -> float:
    return round(val * 2.0) / 2.0


def db_to_qu7(db: float) -> int:
    c = clamp(float(db), -60.0, 10.0)
    if c <= -59.9:
        return 0x00
    for i in range(len(QU_FADER_TAPER) - 1):
        db0, v0 = QU_FADER_TAPER[i]
        db1, v1 = QU_FADER_TAPER[i + 1]
        if c <= db1:
            t = (c - db0) / (db1 - db0)
            return int(clamp(round(v0 + t * (v1 - v0)), 0, 127))
    return 0x7F


def qu7_to_db(v7: int) -> float:
    v = int(clamp(round(v7), 0, 127))
    if v <= 0:
        return -60.0
    for i in range(len(QU_FADER_TAPER) - 1):
        db0, v0 = QU_FADER_TAPER[i]
        db1, v1 = QU_FADER_TAPER[i + 1]
        if v <= v1:
            t = (v - v0) / float(v1 - v0)
            return round_half(db0 + t * (db1 - db0))
    return 10.0


def db_to_qu14(db: float) -> int:
    c = clamp(float(db), -60.0, 10.0)
    if c <= -59.9:
        return 0
    if c >= 0.0:
        return int(clamp(round(13750 + (c / 10.0) * (16383 - 13750)), 13750, 16383))
    return int(clamp(round(((c + 60.0) / 60.0) * 13750), 0, 13750))


def qu14_to_db(v14: int) -> float:
    v = int(clamp(v14, 0, 16383))
    if v == 0:
        return -60.0
    if v >= 13750:
        return round_half(((v - 13750) / (16383 - 13750)) * 10.0)
    return round_half((v / 13750.0) * 60.0 - 60.0)


def lin_to_7(val: float, lo: float, hi: float) -> int:
    t = clamp((float(val) - lo) / (hi - lo), 0.0, 1.0)
    return int(clamp(round(t * 127.0), 0, 127))


def seven_to_lin(v7: int, lo: float, hi: float, step: float = 0.5) -> float:
    t = clamp(v7, 0, 127) / 127.0
    raw = lo + t * (hi - lo)
    return round(raw / step) * step


def log_to_7(val: float, lo: float, hi: float) -> int:
    c = clamp(float(val), lo, hi)
    t = math.log(c / lo) / math.log(hi / lo)
    return int(clamp(round(t * 127.0), 0, 127))


def seven_to_log(v7: int, lo: float, hi: float) -> float:
    t = clamp(v7, 0, 127) / 127.0
    return lo * math.pow(hi / lo, t)


def centered_db_to_7(db: float, half_span: float) -> int:
    c = clamp(float(db), -half_span, half_span)
    if c <= 0.0:
        return int(clamp(round(((c + half_span) / half_span) * 64.0), 0, 64))
    return int(clamp(round(64.0 + (c / half_span) * 63.0), 64, 127))


def seven_to_centered_db(va: int, half_span: float, step: float = 0.5) -> float:
    v = int(clamp(va, 0, 127))
    if v <= 64:
        raw = -half_span + (v / 64.0) * half_span
    else:
        raw = ((v - 64) / 63.0) * half_span
    return round(raw / step) * step


def q_to_qu7(q: float) -> int:
    qc = clamp(float(q), 0.9, 13.0)
    bw = (2.0 / math.log(2.0)) * math.asinh(1.0 / (2.0 * qc))
    bw_c = clamp(bw, PEQ_BW_NARROW, PEQ_BW_WIDE)
    t = math.log(bw_c / PEQ_BW_WIDE) / math.log(PEQ_BW_NARROW / PEQ_BW_WIDE)
    return int(clamp(round(t * 127.0), 0, 127))


def qu7_to_q(va: int) -> float:
    t = clamp(va, 0, 127) / 127.0
    bw = PEQ_BW_WIDE * math.pow(PEQ_BW_NARROW / PEQ_BW_WIDE, t)
    q = 1.0 / (2.0 * math.sinh((math.log(2.0) / 2.0) * bw))
    return round(clamp(q, 0.9, 13.0), 2)


def pan_to_qu7(pan: float) -> int:
    c = clamp(float(pan), -100.0, 100.0)
    if c <= 0.0:
        return int(clamp(round(((c + 100.0) / 100.0) * 37.0), 0, 37))
    return int(clamp(37 + round((c / 100.0) * 37.0), 37, 74))


def qu7_to_pan(va: int) -> int:
    v = int(clamp(va, 0, 74))
    if v <= 37:
        return int(round((v / 37.0) * 100.0 - 100.0))
    return int(round(((v - 37) / 37.0) * 100.0))


def ratio_to_qu7(ratio: float) -> int:
    c = clamp(float(ratio), 1.0, 20.0)
    if c <= 2.6:
        return int(clamp(round(((c - 1.0) / 1.6) * 80.0), 0, 80))
    return int(clamp(round(80.0 + ((c - 2.6) / 17.4) * 47.0), 80, 127))


def qu7_to_ratio(va: int) -> float:
    v = int(clamp(va, 0, 127))
    if v <= 80:
        raw = 1.0 + (v / 80.0) * 1.6
    else:
        raw = 2.6 + ((v - 80) / 47.0) * 17.4
    return round(raw, 1)


def delay_ms_to_qu7(ms: float, is_bus: bool) -> int:
    if is_bus:
        return lin_to_7(ms, 0.0, 170.0)
    c = clamp(float(ms), 0.0, 85.0)
    return int(clamp(round((c / 85.0) * 64.0), 0, 64))


def qu7_to_delay_ms(va: int, is_bus: bool) -> float:
    if is_bus:
        return round((clamp(va, 0, 127) / 127.0) * 170.0, 1)
    return round((clamp(va, 0, 64) / 64.0) * 85.0, 1)


# ---------------- SysEx Builders & 7-Bit Meter Unpacker ----------------

def _sysex_family_byte(family: str = "classic") -> int:
    return 0x14 if family == "qu96" else 0x11


def build_sysex_state_request(ipad_flag: int = 1, family: str = "classic") -> List[int]:
    """Official All-Call 0x7F System State Request (12 bytes)."""
    return [
        0xF0, 0x00, 0x00, 0x1A, 0x50, _sysex_family_byte(family),
        0x01, 0x00, 0x7F, 0x10, 0x01 if ipad_flag else 0x00, 0xF7,
    ]


def build_sysex_get_name(midi_ch: int, ch_byte: int, family: str = "classic") -> List[int]:
    return [
        0xF0, 0x00, 0x00, 0x1A, 0x50, _sysex_family_byte(family),
        0x01, 0x00, midi_ch & 0x0F, 0x01, ch_byte & 0x7F, 0xF7,
    ]


def build_sysex_set_name(midi_ch: int, ch_byte: int, name: str, family: str = "classic") -> List[int]:
    cleaned = [ord(ch) for ch in str(name) if 32 <= ord(ch) <= 126][:6]
    return [
        0xF0, 0x00, 0x00, 0x1A, 0x50, _sysex_family_byte(family),
        0x01, 0x00, midi_ch & 0x0F, 0x03, ch_byte & 0x7F, *cleaned, 0xF7,
    ]


def build_sysex_meters_request(midi_ch: int, enabled: bool, family: str = "classic") -> List[int]:
    return [
        0xF0, 0x00, 0x00, 0x1A, 0x50, _sysex_family_byte(family),
        0x01, 0x00, midi_ch & 0x0F, 0x12, 0x01 if enabled else 0x00, 0xF7,
    ]


def unpack_7bit_sysex_bytes(packed: List[int]) -> bytes:
    """Unpack A&H 7-bit-ized groups (1 MSB header byte + up to 7 data bytes)."""
    out = bytearray()
    i = 0
    total = len(packed)
    while i < total:
        hdr = packed[i] & 0x7F
        grp = packed[i + 1 : i + 8]
        for k, val in enumerate(grp):
            out.append(((hdr << (k + 1)) & 0x80) | (val & 0x7F))
        i += 8
    return bytes(out)


def pack_7bit_sysex_bytes(raw: bytes) -> List[int]:
    """Inverse of unpack_7bit_sysex_bytes (for simulation / tests)."""
    out: List[int] = []
    i = 0
    total = len(raw)
    while i < total:
        grp = raw[i : i + 7]
        hdr = 0
        for k, b in enumerate(grp):
            if b & 0x80:
                hdr |= (0x40 >> k)
        out.append(hdr)
        for b in grp:
            out.append(b & 0x7F)
        i += 7
    return out


def decode_qu_meters_payload(packed: List[int], box_id: int = 2) -> Dict[str, Any]:
    """Decode SysEx 0x13 7Q8 offset-0x8000 meter payload safely for Qu-16/24/32/Pac/SB."""
    raw = unpack_7bit_sysex_bytes(packed)
    num_meters = len(raw) // 2
    vals: List[float] = []
    for idx in range(num_meters):
        u16 = (raw[idx * 2] << 8) | raw[idx * 2 + 1]
        db = (u16 - 0x8000) / 256.0
        if db < -128.0:
            db = -128.0
        elif db > 20.0:
            db = 20.0
        vals.append(round(db, 1))

    def get_m(offset: int) -> float:
        if 0 <= offset < len(vals):
            return vals[offset]
        return -128.0

    # Offsets from Official A&H Qu V1.9+ ISS.2 page 12:
    # Mono input block (10 meters): [0]=Post Preamp, [8]=Comp Gain Reduction
    # Stereo mix block (20 meters): [5]=Post Fader L, [15]=Post Fader R; LR is block index 3
    if box_id == 1:  # Qu-16
        mono_count = 16
        st_mix_base = 16 * 10 + 80 + 3 * 20 + 20 + 4 * 10  # 360
    elif box_id in (3, 4, 5):  # Qu-32 / Qu-Pac / Qu-SB
        mono_count = 24
        st_mix_base = 24 * 10 + 3 * 20 + 20 + 8 * 10 + 4 * 10  # 440
    else:  # Qu-24 (boxId == 2)
        mono_count = 24
        st_mix_base = 24 * 10 + 3 * 20 + 180 + 4 * 10  # 520

    strips = [get_m(i * 10 + 0) if i < mono_count else -128.0 for i in range(24)]
    gr = [get_m(i * 10 + 8) if i < mono_count else 0.0 for i in range(24)]
    lr_block = st_mix_base + 3 * 20
    master_l = get_m(lr_block + 5)
    master_r = get_m(lr_block + 15)
    return {
        "control": "sysex_meters",
        "boxId": box_id,
        "strips": strips,
        "gr": gr,
        "masterL": master_l,
        "masterR": master_r,
    }


def _resolve_event_ch_byte(ev: Dict[str, Any], family: str = "classic") -> Optional[int]:
    if isinstance(ev.get("chByte"), int):
        return int(ev["chByte"]) & 0x7F
    if isinstance(ev.get("bus"), str) and ev["bus"] in QU_BUS_BYTE:
        return QU_BUS_BYTE[ev["bus"]]
    if isinstance(ev.get("stripId"), int):
        idx = int(ev["stripId"]) - 24
        if 0 <= idx < len(QU_STFX_BYTES):
            return QU_STFX_BYTES[idx]
        return None
    if isinstance(ev.get("ch"), int):
        ch = int(ev["ch"])
        if family == "qu96":
            return ch & 0x7F
        if 0 <= ch < QU_CLASSIC_INPUT_COUNT:
            return (QU_CLASSIC_INPUT_BASE + ch) & 0x7F
    return None


def _strip_dsnake_info(ev: Dict[str, Any], ch: int, desk_state: Optional[Dict[str, Any]]) -> Tuple[bool, int]:
    strip: Optional[Dict[str, Any]] = None
    if desk_state and isinstance(desk_state.get("strips"), list) and 0 <= ch < len(desk_state["strips"]):
        strip = desk_state["strips"][ch]
    src = ev.get("source")
    if src == "dsnake":
        is_dsnake = True
    elif src == "local":
        is_dsnake = False
    else:
        is_dsnake = bool(strip and strip.get("preampSource") == "dsnake")
    if "socket" in ev and ev["socket"] is not None:
        sock = int(clamp(int(ev["socket"]), 0, 39))
    elif strip is not None:
        sock = int(clamp(int(strip.get("dsnakeSocket", ch)), 0, 39))
    else:
        sock = int(clamp(ch, 0, 39))
    return is_dsnake, sock


def _bool_val(ev: Dict[str, Any], *keys: str) -> bool:
    for k in keys:
        if k in ev:
            return bool(ev[k])
    return False


def nrpn4(midi_ch: int, ch_byte: int, param_id: int, va: int, vx: int) -> List[int]:
    bn = 0xB0 | (midi_ch & 0x0F)
    return [
        bn, 0x63, ch_byte & 0x7F,
        bn, 0x62, param_id & 0x7F,
        bn, 0x06, va & 0x7F,
        bn, 0x26, vx & 0x7F,
    ]


def encode_qu_control(
    ev: Dict[str, Any],
    midi_ch: int = 0,
    family: str = "classic",
    desk_state: Optional[Dict[str, Any]] = None,
) -> List[int]:
    """Encode a semantic mixer event into official Qu V1.9+ MIDI bytes (or qu96 branch)."""
    n = midi_ch & 0x0F
    c = ev.get("control")

    def ch_byte(ch_idx: int) -> int:
        return (ch_idx & 0x7F) if family == "qu96" else ((QU_CLASSIC_INPUT_BASE + ch_idx) & 0x7F)

    if c == "fader":
        ch = int(ev["ch"])
        db = float(ev["db"])
        if family == "qu96":
            v14 = db_to_qu14(db)
            return nrpn4(n, ch_byte(ch), QU_PARAM["FADER"], (v14 >> 7) & 0x7F, v14 & 0x7F)
        return nrpn4(n, ch_byte(ch), QU_PARAM["FADER"], db_to_qu7(db), QU_LR_VX)

    if c == "mute":
        note = ch_byte(int(ev["ch"]))
        vel = 0x7F if ev.get("mute") else 0x3F
        return [0x90 | n, note, vel, 0x90 | n, note, 0x00]

    if c == "pafl":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["PAFL"], 1 if _bool_val(ev, "value", "enabled") else 0, QU_LR_VX)

    if c == "sel":
        # Classic V1.9+ has no audio-core SEL NRPN (0x5E is read-only Group Mode, 0x5F is Remote Shutdown!)
        return []

    if c == "lr_assign":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["LR_ASSIGN"], 1 if _bool_val(ev, "value", "enabled") else 0, QU_LR_VX)

    if c == "mix_assign":
        bus = str(ev.get("bus", "M1"))
        if bus not in QU_SEND_VX:
            return []
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["MIX_ASSIGN"], 1 if _bool_val(ev, "value", "enabled") else 0, QU_SEND_VX[bus])

    if c == "mix_pre_post":
        bus = str(ev.get("bus", "M1"))
        if bus not in QU_SEND_VX:
            return []
        is_pre = _bool_val(ev, "pre", "value")
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["MIX_PRE_POST"], 1 if is_pre else 0, QU_SEND_VX[bus])

    if c == "preamp_source":
        is_ds = ev.get("source") == "dsnake" or bool(ev.get("value")) if "source" in ev or "value" in ev else False
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["PREAMP_SOURCE"], 1 if is_ds else 0, 0x00)

    if c == "dsnake_patch":
        sock = int(clamp(int(ev.get("socket", 0)), 0, 39))
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["DSNAKE_PATCH"], sock, 0x00)

    if c == "pad":
        ch = int(ev["ch"])
        _, sock = _strip_dsnake_info(ev, ch, desk_state)
        return nrpn4(n, ch_byte(ch), QU_PARAM["DSNAKE_PAD"], 1 if _bool_val(ev, "value", "enabled") else 0, sock)

    if c == "preamp_gain":
        ch = int(ev["ch"])
        gain_db = float(ev.get("gainDb", 0.0))
        is_ds, sock = _strip_dsnake_info(ev, ch, desk_state)
        if is_ds:
            return nrpn4(n, ch_byte(ch), QU_PARAM["DSNAKE_GAIN"], lin_to_7(gain_db, 5.0, 60.0), sock)
        return nrpn4(n, ch_byte(ch), QU_PARAM["PREAMP_GAIN"], lin_to_7(gain_db, -5.0, 60.0), QU_LR_VX)

    if c == "phantom":
        ch = int(ev["ch"])
        on = 1 if _bool_val(ev, "value", "enabled") else 0
        is_ds, sock = _strip_dsnake_info(ev, ch, desk_state)
        if is_ds:
            return nrpn4(n, ch_byte(ch), QU_PARAM["DSNAKE_48V"], on, sock)
        return nrpn4(n, ch_byte(ch), QU_PARAM["PHANTOM_48V"], on, QU_LR_VX)

    if c == "usb_trim":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["USB_TRIM"], centered_db_to_7(float(ev.get("trimDb", ev.get("db", 0.0))), 24.0), QU_LR_VX)

    if c == "st_trim":
        target = _resolve_event_ch_byte(ev, family)
        if target is None:
            return []
        return nrpn4(n, target, QU_PARAM["ST_TRIM"], centered_db_to_7(float(ev.get("trimDb", ev.get("db", 0.0))), 24.0), QU_LR_VX)

    if c == "polarity":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["POLARITY"], 1 if _bool_val(ev, "value", "enabled") else 0, QU_LR_VX)

    if c == "hpf_in":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["HPF_IN"], 1 if _bool_val(ev, "value", "enabled") else 0, 0x00)

    if c == "hpf_freq":
        hz = float(ev.get("hz", ev.get("freq", 80.0)))
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["HPF_FREQ"], log_to_7(hz, 20.0, 20000.0), QU_LR_VX)

    if c == "pan":
        vx = QU_LR_VX
        bus = ev.get("bus")
        if isinstance(bus, str) and bus in QU_STEREO_PAN_BUSES and bus in QU_SEND_VX:
            vx = QU_SEND_VX[bus]
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["PAN"], pan_to_qu7(float(ev.get("pan", 0.0))), vx)

    if c == "peq_in":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["PEQ_IN"], 1 if _bool_val(ev, "enabled", "value") else 0, 0x00)

    if c == "peq_gain":
        b = int(clamp(int(ev["band"]), 0, 3))
        return nrpn4(n, ch_byte(int(ev["ch"])), PEQ_BAND_BASES[b] + 0, centered_db_to_7(float(ev["gain"]), 15.0), QU_LR_VX)

    if c == "peq_freq":
        b = int(clamp(int(ev["band"]), 0, 3))
        freq = float(ev.get("freq", ev.get("hz", 1000.0)))
        return nrpn4(n, ch_byte(int(ev["ch"])), PEQ_BAND_BASES[b] + 1, log_to_7(freq, 20.0, 20000.0), QU_LR_VX)

    if c == "peq_q":
        b = int(clamp(int(ev["band"]), 0, 3))
        return nrpn4(n, ch_byte(int(ev["ch"])), PEQ_BAND_BASES[b] + 2, q_to_qu7(float(ev["q"])), QU_LR_VX)

    if c == "peq_type":
        b = int(clamp(int(ev["band"]), 0, 3))
        if b == 0:
            pid = QU_PARAM["PEQ_LF_TYPE"]
        elif b == 3:
            pid = QU_PARAM["PEQ_HF_TYPE"]
        else:
            return []  # Bands 1 & 2 (LM/HM) have NO Type NRPN in Qu V1.9+
        ft = str(ev.get("filterType", "peaking")).lower()
        va = 0x06 if ft in ("lowshelf", "highshelf", "shelf") else 0x00
        return nrpn4(n, ch_byte(int(ev["ch"])), pid, va, QU_LR_VX)

    if c == "gate_in":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["GATE_IN"], 1 if _bool_val(ev, "enabled", "value") else 0, 0x00)

    if c == "gate_attack":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["GATE_ATTACK"], log_to_7(float(ev.get("attackMs", 5.0)), 0.05, 300.0), QU_LR_VX)

    if c == "gate_release":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["GATE_RELEASE"], log_to_7(float(ev.get("releaseMs", 200.0)), 10.0, 1000.0), QU_LR_VX)

    if c == "gate_hold":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["GATE_HOLD"], log_to_7(float(ev.get("holdMs", 50.0)), 10.0, 5000.0), QU_LR_VX)

    if c == "gate_thresh":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["GATE_THRESH"], lin_to_7(float(ev.get("threshold", -40.0)), -72.0, 18.0), QU_LR_VX)

    if c == "gate_depth":
        depth = float(ev.get("depth", ev.get("depthDb", 20.0)))
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["GATE_DEPTH"], lin_to_7(depth, 0.0, 60.0), QU_LR_VX)

    if c == "comp_in":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["COMP_IN"], 1 if _bool_val(ev, "enabled", "value") else 0, 0x00)

    if c == "comp_type":
        raw_t = ev.get("compType", ev.get("value", ev.get("type", 0)))
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["COMP_TYPE"], int(clamp(int(raw_t), 0, 3)), QU_LR_VX)

    if c == "comp_knee":
        raw_k = ev.get("knee", ev.get("value", 0))
        va = 1 if (raw_k is True or str(raw_k).lower() == "soft" or raw_k == 1) else 0
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["COMP_KNEE"], va, QU_LR_VX)

    if c == "comp_thresh":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["COMP_THRESH"], lin_to_7(float(ev["threshold"]), -46.0, 18.0), QU_LR_VX)

    if c == "comp_ratio":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["COMP_RATIO"], ratio_to_qu7(float(ev["ratio"])), QU_LR_VX)

    if c == "comp_attack":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["COMP_ATTACK"], log_to_7(float(ev["attackMs"]), 0.3, 300.0), QU_LR_VX)

    if c == "comp_release":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["COMP_RELEASE"], log_to_7(float(ev["releaseMs"]), 100.0, 2000.0), QU_LR_VX)

    if c == "comp_makeup":
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["COMP_MAKEUP"], lin_to_7(float(ev["makeupDb"]), 0.0, 18.0), QU_LR_VX)

    if c == "delay_in":
        target = _resolve_event_ch_byte(ev, family)
        if target is None:
            return []
        return nrpn4(n, target, QU_PARAM["DELAY_IN"], 1 if _bool_val(ev, "enabled", "value") else 0, 0x00)

    if c == "delay_time":
        is_bus = isinstance(ev.get("bus"), str) and ev["bus"] in QU_BUS_BYTE
        target = QU_BUS_BYTE[ev["bus"]] if is_bus else _resolve_event_ch_byte(ev, family)
        if target is None:
            return []
        ms = float(ev.get("delayMs", ev.get("ms", 0.0)))
        return nrpn4(n, target, QU_PARAM["DELAY_TIME"], delay_ms_to_qu7(ms, is_bus), QU_LR_VX)

    if c == "send":
        bus = str(ev.get("bus", "M1"))
        if bus not in QU_SEND_VX:
            return []
        return nrpn4(n, ch_byte(int(ev["ch"])), QU_PARAM["SEND_LEVEL"], db_to_qu7(float(ev["db"])), QU_SEND_VX[bus])

    if c == "geq_band":
        b_idx = int(clamp(int(ev["bandIdx"]), 0, 27))
        bus_byte = QU_BUS_BYTE.get(str(ev.get("bus", "LR")), QU_BUS_BYTE["LR"])
        return nrpn4(n, bus_byte, QU_PARAM["GEQ_GAIN"], centered_db_to_7(float(ev["db"]), 12.0), b_idx)

    if c == "geq_in":
        bus_byte = QU_BUS_BYTE.get(str(ev.get("bus", "LR")), QU_BUS_BYTE["LR"])
        return nrpn4(n, bus_byte, QU_PARAM["GEQ_IN"], 1 if _bool_val(ev, "enabled", "value") else 0, 0x00)

    if c == "bus_fader":
        bus = str(ev.get("bus", "LR"))
        if bus not in QU_BUS_BYTE:
            return []
        bus_byte = QU_BUS_BYTE[bus]
        if family == "qu96":
            v14 = db_to_qu14(float(ev["db"]))
            return nrpn4(n, bus_byte, QU_PARAM["FADER"], (v14 >> 7) & 0x7F, v14 & 0x7F)
        return nrpn4(n, bus_byte, QU_PARAM["FADER"], db_to_qu7(float(ev["db"])), QU_LR_VX)

    if c == "bus_mute":
        bus = str(ev.get("bus", "LR"))
        if bus not in QU_BUS_BYTE:
            return []
        bus_byte = QU_BUS_BYTE[bus]
        vel = 0x7F if ev.get("mute") else 0x3F
        return [0x90 | n, bus_byte, vel, 0x90 | n, bus_byte, 0x00]

    if c == "bus_pafl":
        bus = str(ev.get("bus", "LR"))
        if bus not in QU_BUS_BYTE:
            return []
        bus_byte = QU_BUS_BYTE[bus]
        return nrpn4(n, bus_byte, QU_PARAM["PAFL"], 1 if _bool_val(ev, "value", "enabled") else 0, QU_LR_VX)

    if c == "stfx_fader":
        idx = int(ev["stripId"]) - 24
        if idx < 0 or idx >= len(QU_STFX_BYTES):
            return []
        return nrpn4(n, QU_STFX_BYTES[idx], QU_PARAM["FADER"], db_to_qu7(float(ev["db"])), QU_LR_VX)

    if c == "stfx_mute":
        idx = int(ev["stripId"]) - 24
        if idx < 0 or idx >= len(QU_STFX_BYTES):
            return []
        note = QU_STFX_BYTES[idx]
        vel = 0x7F if ev.get("mute") else 0x3F
        return [0x90 | n, note, vel, 0x90 | n, note, 0x00]

    if c in ("channel_name", "bus_name", "stfx_name"):
        target = _resolve_event_ch_byte(ev, family)
        if target is None:
            return []
        return build_sysex_set_name(n, target, str(ev.get("name", "")), family)

    if c == "scene_recall":
        if "scene" in ev:
            ss = int(clamp(int(ev["scene"]), 0, 99))
        else:
            ss = int(clamp(int(ev.get("sceneNumber", 1)) - 1, 0, 99))
        bn = 0xB0 | n
        return [bn, 0x00, 0x00, bn, 0x20, 0x00, 0xC0 | n, ss]

    if c == "sysex_state_request":
        ipad_flag = int(ev.get("ipadFlag", 1))
        return build_sysex_state_request(ipad_flag, str(ev.get("family", family)))

    if c == "sysex_get_name":
        target = _resolve_event_ch_byte(ev, family)
        if target is None:
            return []
        return build_sysex_get_name(n, target, family)

    if c == "sysex_meters_toggle":
        return build_sysex_meters_request(n, _bool_val(ev, "enabled", "value"), family)

    return []


def coalesce_key_for_raw_or_event(
    raw: List[int],
    ev: Optional[Dict[str, Any]] = None,
    family: str = "classic",
    desk_state: Optional[Dict[str, Any]] = None,
) -> Optional[Tuple[int, int, int]]:
    """Return (ch_byte, param_id, index_key) for continuous NRPNs, else None (strict FIFO)."""
    if ev is not None:
        c = ev.get("control")
        if c not in CONTINUOUS_CONTROLS:
            return None
    if len(raw) == 12 and (raw[0] & 0xF0) == 0xB0 and raw[1] == 0x63 and raw[4] == 0x62 and raw[7] == 0x06 and raw[10] == 0x26:
        ch_b = raw[2] & 0x7F
        param_id = raw[5] & 0x7F
        vx = raw[11] & 0x7F
        if param_id in DISCRETE_NRPN_PARAMS:
            return None
        return (ch_b, param_id, vx)
    return None


# ---------------- Per-MIDI-Channel Latching MIDI Stream Parser ----------------

def _new_ch_state() -> Dict[str, Any]:
    return {
        "nrpn_msb": -1,
        "nrpn_lsb": -1,
        "nrpn_data_msb": -1,
        "nrpn_trace": [],
        "bank_msb": -1,
        "bank_lsb": -1,
        "rpn_msb": -1,
        "rpn_lsb": -1,
    }


class QuMidiStreamParser:
    """Stateful MIDI 1.0 Running-Status + Per-Channel Latching NRPN + SysEx parser."""

    def __init__(
        self,
        family: str = "classic",
        filter_midi_channel: Optional[int] = 0,
        accept_daw_strips: bool = False,
        known_qu_midi_ch: Optional[int] = None,
        box_id: int = 2,
    ):
        self.family = family
        self.filter_midi_channel = filter_midi_channel
        self.accept_daw_strips = accept_daw_strips
        self.known_qu_midi_ch = known_qu_midi_ch
        self.box_id = box_id
        self.running_status = 0
        self.in_sysex = False
        self.sysex_buf: List[int] = []
        self.data_buf: List[int] = []
        self.expected_len = 0
        self._ch_state: Dict[int, Dict[str, Any]] = {ch: _new_ch_state() for ch in range(16)}
        self.active_sense_count = 0
        self.last_detected_midi_channel: Optional[int] = None

    def reset(self) -> None:
        self.running_status = 0
        self.in_sysex = False
        self.sysex_buf = []
        self.data_buf = []
        self.expected_len = 0
        self._ch_state = {ch: _new_ch_state() for ch in range(16)}
        self.last_detected_midi_channel = None

    def set_config(
        self,
        family: str,
        filter_midi_channel: Optional[int],
        accept_daw_strips: Optional[bool] = None,
        known_qu_midi_ch: Optional[int] = None,
    ) -> None:
        self.family = family
        self.filter_midi_channel = filter_midi_channel
        if accept_daw_strips is not None:
            self.accept_daw_strips = accept_daw_strips
        if known_qu_midi_ch is not None:
            self.known_qu_midi_ch = known_qu_midi_ch & 0x0F

    def feed(self, chunk: Union[bytes, List[int]]) -> List[Tuple[Dict[str, Any], List[int]]]:
        out: List[Tuple[Dict[str, Any], List[int]]] = []
        for raw_b in chunk:
            b = raw_b & 0xFF
            if b >= 0xF8:
                if b == 0xFE:
                    self.active_sense_count += 1
                continue
            if b == 0xF0:
                self.in_sysex = True
                self.sysex_buf = [0xF0]
                self.running_status = 0
                self.data_buf = []
                continue
            if b == 0xF7:
                if self.in_sysex:
                    self.sysex_buf.append(0xF7)
                    ev = self._decode_sysex(self.sysex_buf)
                    if ev:
                        out.append((ev, list(self.sysex_buf)))
                    self.in_sysex = False
                    self.sysex_buf = []
                continue
            if self.in_sysex:
                if b & 0x80:
                    self.in_sysex = False
                    self.sysex_buf = []
                    # fall through to handle the new status byte
                else:
                    self.sysex_buf.append(b)
                    continue
            if b & 0x80:
                if b >= 0xF0:
                    self.running_status = 0
                    self.data_buf = []
                    self.expected_len = 0
                else:
                    self.running_status = b
                    self.data_buf = []
                    hi = b & 0xF0
                    self.expected_len = 1 if hi in (0xC0, 0xD0) else 2
                continue
            if self.running_status == 0 or self.expected_len == 0:
                continue
            self.data_buf.append(b)
            if len(self.data_buf) == self.expected_len:
                st = self.running_status
                d1 = self.data_buf[0]
                d2 = self.data_buf[1] if self.expected_len == 2 else 0
                self.data_buf = []
                ch = st & 0x0F
                # Check DAW strip channel (N+1) before filtering audio core MIDI channel N
                if (
                    self.accept_daw_strips
                    and self.known_qu_midi_ch is not None
                    and ch == ((self.known_qu_midi_ch + 1) & 0x0F)
                ):
                    daw_res = self._handle_daw_strip_msg(st, d1, d2, ch)
                    if daw_res:
                        out.append(daw_res)
                        continue
                    if self.filter_midi_channel is not None or self._is_daw_strip_msg_range(st, d1, ch):
                        continue
                if self.filter_midi_channel is not None and ch != self.filter_midi_channel:
                    continue
                res = self._handle_msg(st, d1, d2, ch)
                if res:
                    ev, _ = res
                    if ev.get("source") != "daw_strip":
                        self.last_detected_midi_channel = ch
                    out.append(res)
        return out

    def _decode_sysex(self, buf: List[int]) -> Optional[Dict[str, Any]]:
        if len(buf) >= 6 and buf[1] == 0x7F and buf[3] == 0x06:
            mmc_cmd = buf[4] & 0x7F
            mmc_entry = QU_MMC_SOFTKEY_MAP.get(mmc_cmd)
            if mmc_entry is not None:
                return {"control": "softkey", "key": mmc_entry[0], "action": mmc_entry[1], "mmcCmd": mmc_cmd}
            return None
        if len(buf) < 11 or buf[1:5] != [0x00, 0x00, 0x1A, 0x50]:
            return None
        fam = buf[5]
        if fam not in (0x11, 0x14):
            return None
        midi_ch = buf[8] & 0x0F
        cmd = buf[9]
        if cmd == 0x10:
            return {"control": "sysex_state_request", "midiCh": buf[8] & 0x7F, "ipadFlag": buf[10] if len(buf) >= 12 else 0}
        if cmd == 0x11 and len(buf) >= 14:
            box_id = buf[10]
            self.box_id = box_id
            model = QU_MODEL_BY_BOX_ID.get(box_id, f"Qu({box_id})")
            version = f"{buf[11]}.{buf[12]}"
            self.last_detected_midi_channel = midi_ch
            return {
                "control": "sysex_firmware",
                "midiCh": midi_ch,
                "boxId": box_id,
                "model": model,
                "modelName": model,
                "version": version,
            }
        if cmd == 0x14:
            self.last_detected_midi_channel = midi_ch
            return {"control": "sysex_sync_complete", "midiCh": midi_ch}
        if cmd == 0x02 and len(buf) >= 12:
            ch_b = buf[10] & 0x7F
            name = "".join(chr(x) for x in buf[11:-1] if 32 <= x <= 126).rstrip("\x00").strip()
            if ch_b in QU_BYTE_TO_BUS:
                return {"control": "bus_name", "bus": QU_BYTE_TO_BUS[ch_b], "name": name, "chByte": ch_b}
            if ch_b in QU_STFX_BYTES:
                idx = QU_STFX_BYTES.index(ch_b)
                return {"control": "stfx_name", "stripId": 24 + idx, "name": name, "chByte": ch_b}
            ch_idx = self._resolve_input_ch(ch_b)
            if ch_idx is not None:
                return {"control": "channel_name", "ch": ch_idx, "name": name, "chByte": ch_b}
            return None
        if cmd == 0x13 and len(buf) >= 12:
            return decode_qu_meters_payload(buf[10:-1], self.box_id)
        if cmd == 0x01 and len(buf) >= 12:
            return {"control": "sysex_get_name", "midiCh": midi_ch, "chByte": buf[10] & 0x7F}
        if cmd == 0x12 and len(buf) >= 12:
            return {"control": "sysex_meters_toggle", "midiCh": midi_ch, "enabled": buf[10] >= 1}
        return None

    def _is_daw_strip_msg_range(self, st: int, d1: int, ch: int) -> bool:
        hi = st & 0xF0
        st_c = self._ch_state[ch]
        if hi == 0x90:
            note = d1 & 0x7F
            return (
                0x00 <= note <= 0x17
                or 0x20 <= note <= 0x37
                or 0x40 <= note <= 0x57
                or 0x60 <= note <= 0x69
            )
        if hi == 0xB0:
            return st_c["nrpn_msb"] < 0 and st_c["nrpn_lsb"] < 0 and 0x00 <= d1 <= 0x17
        return False

    def _handle_daw_strip_msg(self, st: int, d1: int, d2: int, ch: int) -> Optional[Tuple[Dict[str, Any], List[int]]]:
        hi = st & 0xF0
        st_c = self._ch_state[ch]
        if hi == 0x80:
            return None
        if hi == 0x90:
            if d2 == 0x00:
                return None
            note = d1 & 0x7F
            if 0x00 <= note <= 0x17:
                return ({"control": "mute", "ch": note, "mute": d2 >= 0x40, "source": "daw_strip"}, [st, d1, d2])
            if 0x20 <= note <= 0x37:
                if d2 >= 0x40:
                    return ({"control": "sel", "ch": note - 0x20, "source": "daw_strip"}, [st, d1, d2])
                return None
            if 0x40 <= note <= 0x57:
                return ({"control": "pafl", "ch": note - 0x40, "value": d2 >= 0x40, "source": "daw_strip"}, [st, d1, d2])
            if 0x60 <= note <= 0x69:
                if d2 >= 0x40:
                    key = (note - 0x60) + 1
                    return ({"control": "softkey", "key": key, "action": QU_SOFTKEY_ACTIONS[key], "source": "daw_strip"}, [st, d1, d2])
                return None
            return None
        if hi == 0xB0 and st_c["nrpn_msb"] < 0 and st_c["nrpn_lsb"] < 0 and 0x00 <= d1 <= 0x17:
            return ({"control": "fader", "ch": d1, "db": qu7_to_db(d2), "raw7": d2, "source": "daw_strip"}, [st, d1, d2])
        return None

    def _handle_msg(self, st: int, d1: int, d2: int, ch: int) -> Optional[Tuple[Dict[str, Any], List[int]]]:
        hi = st & 0xF0
        st_c = self._ch_state[ch]
        if hi == 0x80:
            return None  # Ignore trailing Note Off release so mutes never bounce back
        if hi == 0x90:
            if d2 == 0x00:
                return None
            mute = d2 >= 0x40
            note = d1 & 0x7F
            # Check QU_BYTE_TO_BUS before QU_STFX_BYTES so 0x6D maps cleanly to MTX2
            if note in QU_BYTE_TO_BUS:
                return ({"control": "bus_mute", "bus": QU_BYTE_TO_BUS[note], "mute": mute}, [st, d1, d2])
            if note in QU_STFX_BYTES:
                idx = QU_STFX_BYTES.index(note)
                return ({"control": "stfx_mute", "stripId": 24 + idx, "mute": mute}, [st, d1, d2])
            ch_idx = self._resolve_input_ch(note)
            if ch_idx is not None:
                return ({"control": "mute", "ch": ch_idx, "mute": mute}, [st, d1, d2])
            if 0x70 <= note <= 0x79:
                if d2 >= 0x40:
                    key = (note - 0x70) + 1
                    return ({"control": "softkey", "key": key, "action": QU_SOFTKEY_ACTIONS[key]}, [st, d1, d2])
                return None
            return None
        if hi == 0xC0:
            ss = d1 & 0x7F
            if st_c["bank_msb"] == 0 and st_c["bank_lsb"] == 0 and 0 <= ss <= 99:
                st_c["bank_msb"] = -1
                st_c["bank_lsb"] = -1
                return ({"control": "scene_recall", "scene": ss, "sceneNumber": ss + 1}, [st, d1])
            return None
        if hi == 0xB0:
            if d1 == 0x00:
                st_c["bank_msb"] = d2 & 0x7F
                return None
            if d1 == 0x20:
                st_c["bank_lsb"] = d2 & 0x7F
                return None
            if d1 == 99:  # NRPN MSB (CH) — keep nrpn_lsb latched
                st_c["nrpn_msb"] = d2 & 0x7F
                st_c["nrpn_data_msb"] = -1
                st_c["rpn_msb"] = -1
                st_c["rpn_lsb"] = -1
                st_c["nrpn_trace"] = [st, d1, d2]
                if st_c["nrpn_msb"] == 127 and st_c["nrpn_lsb"] == 127:
                    st_c["nrpn_msb"] = -1
                    st_c["nrpn_lsb"] = -1
                    st_c["nrpn_trace"] = []
                return None
            if d1 == 98:  # NRPN LSB (PARAM ID) — keep nrpn_msb latched!
                st_c["nrpn_lsb"] = d2 & 0x7F
                st_c["nrpn_data_msb"] = -1
                st_c["rpn_msb"] = -1
                st_c["rpn_lsb"] = -1
                if not st_c["nrpn_trace"]:
                    st_c["nrpn_trace"] = [st, d1, d2]
                else:
                    st_c["nrpn_trace"].extend([st, d1, d2])
                if st_c["nrpn_msb"] == 127 and st_c["nrpn_lsb"] == 127:
                    st_c["nrpn_msb"] = -1
                    st_c["nrpn_lsb"] = -1
                    st_c["nrpn_trace"] = []
                return None
            if d1 == 101:  # RPN MSB
                st_c["rpn_msb"] = d2 & 0x7F
                if st_c["rpn_msb"] == 127 and st_c["rpn_lsb"] == 127:
                    st_c["nrpn_msb"] = -1
                    st_c["nrpn_lsb"] = -1
                    st_c["nrpn_data_msb"] = -1
                    st_c["nrpn_trace"] = []
                return None
            if d1 == 100:  # RPN LSB
                st_c["rpn_lsb"] = d2 & 0x7F
                if st_c["rpn_msb"] == 127 and st_c["rpn_lsb"] == 127:
                    st_c["nrpn_msb"] = -1
                    st_c["nrpn_lsb"] = -1
                    st_c["nrpn_data_msb"] = -1
                    st_c["nrpn_trace"] = []
                return None
            if d1 == 6:  # Data Entry MSB (VA)
                st_c["nrpn_data_msb"] = d2 & 0x7F
                if not st_c["nrpn_trace"]:
                    st_c["nrpn_trace"] = [st, d1, d2]
                else:
                    st_c["nrpn_trace"].extend([st, d1, d2])
                return None
            if d1 == 38:  # Data Entry LSB (VX) — emit & keep MSB/LSB latched!
                if st_c["nrpn_msb"] < 0 or st_c["nrpn_lsb"] < 0 or st_c["nrpn_data_msb"] < 0:
                    return None
                vx = d2 & 0x7F
                trace = list(st_c["nrpn_trace"]) + [st, d1, d2]
                ev = self._decode_nrpn(st_c["nrpn_msb"], st_c["nrpn_lsb"], st_c["nrpn_data_msb"], vx)
                # Reset ONLY nrpn_data_msb — keep msb & lsb latched for continuous sweeps!
                st_c["nrpn_data_msb"] = -1
                st_c["nrpn_trace"] = []
                if ev:
                    ev["midiCh"] = ch
                    return (ev, trace)
        return None

    def _resolve_input_ch(self, ch_byte: int) -> Optional[int]:
        if self.family == "qu96":
            return ch_byte if 0 <= ch_byte < QU_CLASSIC_INPUT_COUNT else None
        if QU_CLASSIC_INPUT_BASE <= ch_byte <= QU_CLASSIC_INPUT_MAX_BYTE:
            idx = ch_byte - QU_CLASSIC_INPUT_BASE
            return idx if idx < QU_CLASSIC_INPUT_COUNT else None
        return None

    def _decode_nrpn(self, ch_byte: int, param: int, va: int, vx: int) -> Optional[Dict[str, Any]]:
        # Bus targets (check QU_BYTE_TO_BUS before QU_STFX_BYTES so 0x6D -> MTX2)
        if ch_byte in QU_BYTE_TO_BUS:
            bus = QU_BYTE_TO_BUS[ch_byte]
            if param == QU_PARAM["GEQ_GAIN"] and 0 <= vx < 28:
                return {
                    "control": "geq_band",
                    "bus": bus,
                    "bandIdx": vx,
                    "hz": GEQ_FREQS[vx],
                    "db": seven_to_centered_db(va, 12.0, 0.5),
                }
            if param == QU_PARAM["GEQ_IN"]:
                on = va >= 1
                return {"control": "geq_in", "bus": bus, "enabled": on, "value": on}
            if param == QU_PARAM["FADER"]:
                db = qu14_to_db((va << 7) | vx) if self.family == "qu96" else qu7_to_db(va)
                return {"control": "bus_fader", "bus": bus, "db": db}
            if param == QU_PARAM["PAFL"]:
                return {"control": "bus_pafl", "bus": bus, "value": va >= 1}
            if param == QU_PARAM["DELAY_TIME"]:
                return {"control": "delay_time", "bus": bus, "delayMs": qu7_to_delay_ms(va, True)}
            if param == QU_PARAM["DELAY_IN"]:
                on = va >= 1
                return {"control": "delay_in", "bus": bus, "enabled": on, "value": on}
            return None

        # Stereo inputs (ST1..ST3), FX Ret (1..4), DCA (1..4)
        if ch_byte in QU_STFX_BYTES:
            idx = QU_STFX_BYTES.index(ch_byte)
            if param == QU_PARAM["FADER"]:
                return {"control": "stfx_fader", "stripId": 24 + idx, "db": qu7_to_db(va)}
            if param == QU_PARAM["ST_TRIM"]:
                return {"control": "st_trim", "stripId": 24 + idx, "trimDb": seven_to_centered_db(va, 24.0, 0.5)}
            if param == QU_PARAM["DELAY_TIME"]:
                return {"control": "delay_time", "stripId": 24 + idx, "delayMs": qu7_to_delay_ms(va, False)}
            if param == QU_PARAM["DELAY_IN"]:
                on = va >= 1
                return {"control": "delay_in", "stripId": 24 + idx, "enabled": on, "value": on}
            return None

        ch = self._resolve_input_ch(ch_byte)
        if ch is None:
            return None

        # 4-Band PEQ (LF=0x01..0x04, LM=0x05..0x07, HM=0x09..0x0B, HF=0x0D..0x10)
        if param == QU_PARAM["PEQ_IN"]:
            return {"control": "peq_in", "ch": ch, "enabled": va >= 1}
        if param == QU_PARAM["PEQ_LF_TYPE"]:
            return {"control": "peq_type", "ch": ch, "band": 0, "filterType": "lowshelf" if va >= 1 else "peaking"}
        if param == QU_PARAM["PEQ_HF_TYPE"]:
            return {"control": "peq_type", "ch": ch, "band": 3, "filterType": "highshelf" if va >= 1 else "peaking"}
        for band, base in enumerate(PEQ_BAND_BASES):
            if param == base:
                return {"control": "peq_gain", "ch": ch, "band": band, "gain": seven_to_centered_db(va, 15.0, 0.5)}
            if param == base + 1:
                return {"control": "peq_freq", "ch": ch, "band": band, "freq": round(seven_to_log(va, 20.0, 20000.0))}
            if param == base + 2:
                return {"control": "peq_q", "ch": ch, "band": band, "q": qu7_to_q(va)}

        # HPF
        if param == QU_PARAM["HPF_FREQ"]:
            return {"control": "hpf_freq", "ch": ch, "hz": round(seven_to_log(va, 20.0, 20000.0))}
        if param == QU_PARAM["HPF_IN"]:
            return {"control": "hpf_in", "ch": ch, "value": va >= 1}

        # Pan / Fader / LR Assign / Local Preamp / Send
        if param == QU_PARAM["PAN"]:
            ev: Dict[str, Any] = {"control": "pan", "ch": ch, "pan": qu7_to_pan(va)}
            bus = QU_VX_TO_BUS.get(vx)
            if bus and bus in QU_STEREO_PAN_BUSES and bus != "LR":
                ev["bus"] = bus
            return ev
        if param == QU_PARAM["FADER"]:
            if self.family == "qu96":
                v14 = (va << 7) | vx
                return {"control": "fader", "ch": ch, "db": qu14_to_db(v14), "raw7": va, "raw14": v14}
            return {"control": "fader", "ch": ch, "db": qu7_to_db(va), "raw7": va}
        if param == QU_PARAM["LR_ASSIGN"]:
            return {"control": "lr_assign", "ch": ch, "value": va >= 1}
        if param == QU_PARAM["PREAMP_GAIN"]:
            return {"control": "preamp_gain", "ch": ch, "gainDb": round(seven_to_lin(va, -5.0, 60.0, 1.0)), "source": "local"}
        if param == QU_PARAM["SEND_LEVEL"]:
            bus = QU_VX_TO_BUS.get(vx)
            if not bus:
                return None
            if bus == "LR":
                return {"control": "fader", "ch": ch, "db": qu7_to_db(va), "raw7": va}
            return {"control": "send", "ch": ch, "bus": bus, "db": qu7_to_db(va)}

        # Noise Gate
        if param == QU_PARAM["GATE_ATTACK"]:
            return {"control": "gate_attack", "ch": ch, "attackMs": round(seven_to_log(va, 0.05, 300.0), 2)}
        if param == QU_PARAM["GATE_RELEASE"]:
            return {"control": "gate_release", "ch": ch, "releaseMs": round(seven_to_log(va, 10.0, 1000.0))}
        if param == QU_PARAM["GATE_HOLD"]:
            return {"control": "gate_hold", "ch": ch, "holdMs": round(seven_to_log(va, 10.0, 5000.0))}
        if param == QU_PARAM["GATE_THRESH"]:
            return {"control": "gate_thresh", "ch": ch, "threshold": round(seven_to_lin(va, -72.0, 18.0, 1.0))}
        if param == QU_PARAM["GATE_DEPTH"]:
            d = round(seven_to_lin(va, 0.0, 60.0, 1.0))
            return {"control": "gate_depth", "ch": ch, "depth": d, "depthDb": d}
        if param == QU_PARAM["GATE_IN"]:
            return {"control": "gate_in", "ch": ch, "enabled": va >= 1}

        # Routing / PAFL / Trims / dSNAKE
        if param == QU_PARAM["MIX_PRE_POST"]:
            bus = QU_VX_TO_BUS.get(vx)
            if not bus:
                return None
            is_pre = va >= 1
            return {"control": "mix_pre_post", "ch": ch, "bus": bus, "pre": is_pre, "value": is_pre}
        if param == QU_PARAM["PAFL"]:
            return {"control": "pafl", "ch": ch, "value": va >= 1}
        if param == QU_PARAM["USB_TRIM"]:
            return {"control": "usb_trim", "ch": ch, "trimDb": seven_to_centered_db(va, 24.0, 0.5)}
        if param == QU_PARAM["ST_TRIM"]:
            return {"control": "st_trim", "ch": ch, "trimDb": seven_to_centered_db(va, 24.0, 0.5)}
        if param == QU_PARAM["MIX_ASSIGN"]:
            bus = QU_VX_TO_BUS.get(vx)
            if not bus:
                return None
            return {"control": "mix_assign", "ch": ch, "bus": bus, "value": va >= 1}
        if param == QU_PARAM["PREAMP_SOURCE"]:
            is_ds = va >= 1
            return {"control": "preamp_source", "ch": ch, "source": "dsnake" if is_ds else "local", "value": is_ds}
        if param == QU_PARAM["DSNAKE_GAIN"]:
            return {"control": "preamp_gain", "ch": ch, "gainDb": round(seven_to_lin(va, 5.0, 60.0, 1.0)), "source": "dsnake", "socket": vx}
        if param == QU_PARAM["DSNAKE_PAD"]:
            return {"control": "pad", "ch": ch, "value": va >= 1, "source": "dsnake", "socket": vx}
        if param == QU_PARAM["DSNAKE_48V"]:
            return {"control": "phantom", "ch": ch, "value": va >= 1, "source": "dsnake", "socket": vx}
        if param == QU_PARAM["DSNAKE_PATCH"]:
            return {"control": "dsnake_patch", "ch": ch, "socket": va}

        # Compressor
        if param == QU_PARAM["COMP_TYPE"]:
            return {"control": "comp_type", "ch": ch, "compType": int(clamp(va, 0, 3)), "value": int(clamp(va, 0, 3))}
        if param == QU_PARAM["COMP_ATTACK"]:
            return {"control": "comp_attack", "ch": ch, "attackMs": round(seven_to_log(va, 0.3, 300.0), 1)}
        if param == QU_PARAM["COMP_RELEASE"]:
            return {"control": "comp_release", "ch": ch, "releaseMs": round(seven_to_log(va, 100.0, 2000.0))}
        if param == QU_PARAM["COMP_KNEE"]:
            k = 1 if va >= 1 else 0
            return {"control": "comp_knee", "ch": ch, "knee": k, "value": k}
        if param == QU_PARAM["COMP_RATIO"]:
            return {"control": "comp_ratio", "ch": ch, "ratio": qu7_to_ratio(va)}
        if param == QU_PARAM["COMP_THRESH"]:
            return {"control": "comp_thresh", "ch": ch, "threshold": round(seven_to_lin(va, -46.0, 18.0, 1.0))}
        if param == QU_PARAM["COMP_MAKEUP"]:
            return {"control": "comp_makeup", "ch": ch, "makeupDb": round_half(seven_to_lin(va, 0.0, 18.0, 0.5))}
        if param == QU_PARAM["COMP_IN"]:
            return {"control": "comp_in", "ch": ch, "enabled": va >= 1}

        # Local +48V, Polarity, Delay
        if param == QU_PARAM["PHANTOM_48V"]:
            return {"control": "phantom", "ch": ch, "value": va >= 1, "source": "local"}
        if param == QU_PARAM["POLARITY"]:
            return {"control": "polarity", "ch": ch, "value": va >= 1}
        if param == QU_PARAM["DELAY_TIME"]:
            return {"control": "delay_time", "ch": ch, "delayMs": qu7_to_delay_ms(va, False)}
        if param == QU_PARAM["DELAY_IN"]:
            on = va >= 1
            return {"control": "delay_in", "ch": ch, "enabled": on, "value": on}

        return None


# ---------------- Snapshot State Model ----------------

def create_default_snapshot() -> Dict[str, Any]:
    strips: List[Dict[str, Any]] = []
    for i in range(24):
        strips.append({
            "id": i,
            "name": "",
            "sourceNote": "",
            "cat": "none",
            "baseHz": 110 + i * 28,
            "fader": -60.0,
            "pan": 0,
            "lrAssign": True,
            "preampSource": "local",
            "dsnakeSocket": i,
            "pad": False,
            "sends": {k: -60.0 for k in SEND_BUS_KEYS},
            "mixAssigns": {k: False for k in SEND_BUS_KEYS},
            "mixPrePost": {k: True for k in SEND_BUS_KEYS},
            "gain": 0,
            "pafl": False,
            "phantom": False,
            "polarity": False,
            "hpf": False,
            "hpfHz": 80,
            "peqEnabled": False,
            "peqBands": [
                {"freq": 100, "gain": 0.0, "q": 1.0, "type": "lowshelf"},
                {"freq": 400, "gain": 0.0, "q": 1.0, "type": "peaking"},
                {"freq": 2000, "gain": 0.0, "q": 1.0, "type": "peaking"},
                {"freq": 8000, "gain": 0.0, "q": 1.0, "type": "highshelf"},
            ],
            "gateEnabled": False,
            "gateThresh": -40.0,
            "gateDepth": 20.0,
            "gateAttackMs": 5.0,
            "gateHoldMs": 50.0,
            "gateReleaseMs": 200.0,
            "compEnabled": False,
            "compType": 0,
            "compKnee": 0,
            "compThresh": 0,
            "compRatio": 2.0,
            "compAttackMs": 10,
            "compReleaseMs": 200,
            "compMakeupDb": 0.0,
            "delayEnabled": False,
            "delayMs": 0.0,
            "mute": False,
            "stageX": round(((i % 8) - 3.5) * 1.4, 1),
            "stageZ": round(-3.8 + (i // 8) * 1.1, 1),
        })

    stfx_strips = [
        {
            "id": 24 + idx,
            "code": code,
            "name": "",
            "cat": "none",
            "quChannelByte": QU_STFX_BYTES[idx],
            "fader": -60.0,
            "mute": False,
            "pafl": False,
        }
        for idx, code in enumerate(QU_STFX_CODES)
    ]
    bus_masters = {
        k: {
            "fader": -60.0,
            "mute": False,
            "pafl": False,
            "label": "",
            "roleNote": "",
            "geqEnabled": False,
            "geqCuts": {str(hz): 0.0 for hz in GEQ_FREQS},
            "delayEnabled": False,
            "delayMs": 0.0,
        }
        for k in MIX_BUS_KEYS
    }
    geq_cuts = {str(hz): 0.0 for hz in GEQ_FREQS}
    return {
        "strips": strips,
        "stFxStrips": stfx_strips,
        "busMasters": bus_masters,
        "geqCuts": geq_cuts,
    }


def apply_event_to_snapshot(snap: Dict[str, Any], ev: Dict[str, Any]) -> None:
    c = ev.get("control")
    strips = snap["strips"]
    ch = ev.get("ch")

    if isinstance(ch, int) and 0 <= ch < len(strips):
        s = strips[ch]
        if c == "fader":
            s["fader"] = ev["db"]
        elif c == "mute":
            s["mute"] = bool(ev["mute"])
        elif c == "pafl":
            s["pafl"] = bool(_bool_val(ev, "value", "enabled"))
        elif c == "lr_assign":
            s["lrAssign"] = bool(_bool_val(ev, "value", "enabled"))
        elif c == "mix_assign":
            bus = str(ev.get("bus", ""))
            if bus == "LR":
                s["lrAssign"] = bool(_bool_val(ev, "value", "enabled"))
            elif bus in s.setdefault("mixAssigns", {}):
                s["mixAssigns"][bus] = bool(_bool_val(ev, "value", "enabled"))
        elif c == "mix_pre_post":
            bus = str(ev.get("bus", ""))
            if bus in s.setdefault("mixPrePost", {}):
                s["mixPrePost"][bus] = bool(_bool_val(ev, "pre", "value"))
        elif c == "preamp_source":
            s["preampSource"] = "dsnake" if (ev.get("source") == "dsnake" or ev.get("value")) else "local"
        elif c == "dsnake_patch":
            s["dsnakeSocket"] = int(clamp(int(ev.get("socket", 0)), 0, 39))
        elif c == "pad":
            s["pad"] = bool(_bool_val(ev, "value", "enabled"))
            if "socket" in ev and ev["socket"] is not None:
                s["dsnakeSocket"] = int(clamp(int(ev["socket"]), 0, 39))
        elif c == "preamp_gain":
            if ev.get("source") == "dsnake":
                if "socket" in ev and ev["socket"] is not None:
                    s["dsnakeSocket"] = int(clamp(int(ev["socket"]), 0, 39))
                if s.get("preampSource") == "dsnake":
                    s["gain"] = ev["gainDb"]
            else:
                s["gain"] = ev["gainDb"]
        elif c == "phantom":
            val = bool(_bool_val(ev, "value", "enabled"))
            if ev.get("source") == "dsnake":
                if "socket" in ev and ev["socket"] is not None:
                    s["dsnakeSocket"] = int(clamp(int(ev["socket"]), 0, 39))
                if s.get("preampSource") == "dsnake":
                    s["phantom"] = val
            else:
                s["phantom"] = val
        elif c == "polarity":
            s["polarity"] = bool(_bool_val(ev, "value", "enabled"))
        elif c == "hpf_in":
            s["hpf"] = bool(_bool_val(ev, "value", "enabled"))
        elif c == "hpf_freq":
            s["hpfHz"] = ev.get("hz", ev.get("freq", s["hpfHz"]))
        elif c == "pan":
            s["pan"] = ev["pan"]
        elif c == "peq_in":
            s["peqEnabled"] = bool(_bool_val(ev, "enabled", "value"))
        elif c == "peq_freq":
            s["peqBands"][int(clamp(int(ev["band"]), 0, 3))]["freq"] = ev["freq"]
        elif c == "peq_gain":
            s["peqBands"][int(clamp(int(ev["band"]), 0, 3))]["gain"] = ev["gain"]
        elif c == "peq_q":
            s["peqBands"][int(clamp(int(ev["band"]), 0, 3))]["q"] = ev["q"]
        elif c == "peq_type":
            b = int(clamp(int(ev["band"]), 0, 3))
            if b in (0, 3):
                s["peqBands"][b]["type"] = ev["filterType"]
        elif c == "gate_in":
            s["gateEnabled"] = bool(_bool_val(ev, "enabled", "value"))
        elif c == "gate_thresh":
            s["gateThresh"] = ev["threshold"]
        elif c == "gate_depth":
            s["gateDepth"] = ev.get("depth", ev.get("depthDb", s["gateDepth"]))
        elif c == "gate_attack":
            s["gateAttackMs"] = ev["attackMs"]
        elif c == "gate_hold":
            s["gateHoldMs"] = ev["holdMs"]
        elif c == "gate_release":
            s["gateReleaseMs"] = ev["releaseMs"]
        elif c == "comp_in":
            s["compEnabled"] = bool(_bool_val(ev, "enabled", "value"))
        elif c == "comp_type":
            s["compType"] = int(clamp(int(ev.get("compType", ev.get("value", 0))), 0, 3))
        elif c == "comp_knee":
            raw_k = ev.get("knee", ev.get("value", 0))
            s["compKnee"] = 1 if (raw_k is True or str(raw_k).lower() == "soft" or raw_k == 1) else 0
        elif c == "comp_thresh":
            s["compThresh"] = ev["threshold"]
        elif c == "comp_ratio":
            s["compRatio"] = ev["ratio"]
        elif c == "comp_attack":
            s["compAttackMs"] = ev["attackMs"]
        elif c == "comp_release":
            s["compReleaseMs"] = ev["releaseMs"]
        elif c == "comp_makeup":
            s["compMakeupDb"] = ev["makeupDb"]
        elif c == "delay_in":
            s["delayEnabled"] = bool(_bool_val(ev, "enabled", "value"))
        elif c == "delay_time":
            s["delayMs"] = ev.get("delayMs", ev.get("ms", 0.0))
        elif c == "send":
            bus = str(ev.get("bus", ""))
            if bus == "LR":
                s["fader"] = ev["db"]
            elif bus in s["sends"]:
                s["sends"][bus] = ev["db"]
        elif c == "channel_name":
            s["name"] = str(ev.get("name", ""))[:6]
        return

    if c == "geq_band":
        bus = str(ev.get("bus", "LR"))
        hz_key = str(ev["hz"])
        if bus in snap["busMasters"]:
            snap["busMasters"][bus].setdefault("geqCuts", {})[hz_key] = ev["db"]
        if bus == "LR":
            snap["geqCuts"][hz_key] = ev["db"]
    elif c == "geq_in":
        bus = str(ev.get("bus", "LR"))
        if bus in snap["busMasters"]:
            snap["busMasters"][bus]["geqEnabled"] = bool(_bool_val(ev, "enabled", "value"))
    elif c == "delay_in" and isinstance(ev.get("bus"), str) and ev["bus"] in snap["busMasters"]:
        snap["busMasters"][ev["bus"]]["delayEnabled"] = bool(_bool_val(ev, "enabled", "value"))
    elif c == "delay_time" and isinstance(ev.get("bus"), str) and ev["bus"] in snap["busMasters"]:
        snap["busMasters"][ev["bus"]]["delayMs"] = ev.get("delayMs", ev.get("ms", 0.0))
    elif c == "bus_fader" and ev.get("bus") in snap["busMasters"]:
        snap["busMasters"][ev["bus"]]["fader"] = ev["db"]
    elif c == "bus_mute" and ev.get("bus") in snap["busMasters"]:
        snap["busMasters"][ev["bus"]]["mute"] = bool(ev["mute"])
    elif c == "bus_pafl" and ev.get("bus") in snap["busMasters"]:
        snap["busMasters"][ev["bus"]]["pafl"] = bool(_bool_val(ev, "value", "enabled"))
    elif c == "bus_name" and ev.get("bus") in snap["busMasters"]:
        snap["busMasters"][ev["bus"]]["label"] = str(ev.get("name", ""))[:6]
    elif c == "stfx_fader":
        for st_item in snap["stFxStrips"]:
            if st_item["id"] == ev.get("stripId"):
                st_item["fader"] = ev["db"]
    elif c == "stfx_mute":
        for st_item in snap["stFxStrips"]:
            if st_item["id"] == ev.get("stripId"):
                st_item["mute"] = bool(ev["mute"])
    elif c == "stfx_name":
        for st_item in snap["stFxStrips"]:
            if st_item["id"] == ev.get("stripId"):
                st_item["name"] = str(ev.get("name", ""))[:6]


def build_full_snapshot_frames(snap: Dict[str, Any], midi_ch: int, family: str) -> List[Dict[str, Any]]:
    frames: List[Dict[str, Any]] = []

    def emit(ev: Dict[str, Any]) -> None:
        raw = encode_qu_control(ev, midi_ch, family, desk_state=snap)
        if raw:
            frames.append({"event": ev, "bytes": raw})

    for s in snap["strips"]:
        ch = s["id"]
        emit({"control": "fader", "ch": ch, "db": s["fader"], "raw7": db_to_qu7(s["fader"])})
        emit({"control": "mute", "ch": ch, "mute": s["mute"]})
        emit({"control": "lr_assign", "ch": ch, "value": s.get("lrAssign", True)})
        emit({"control": "preamp_gain", "ch": ch, "gainDb": s["gain"]})
        emit({"control": "phantom", "ch": ch, "value": s["phantom"]})
        emit({"control": "polarity", "ch": ch, "value": s["polarity"]})
        emit({"control": "hpf_in", "ch": ch, "value": s["hpf"]})
        emit({"control": "hpf_freq", "ch": ch, "hz": s["hpfHz"]})
        emit({"control": "pan", "ch": ch, "pan": s["pan"]})
        emit({"control": "peq_in", "ch": ch, "enabled": s["peqEnabled"]})
        for b_idx, b in enumerate(s["peqBands"]):
            emit({"control": "peq_freq", "ch": ch, "band": b_idx, "freq": b["freq"]})
            emit({"control": "peq_gain", "ch": ch, "band": b_idx, "gain": b["gain"]})
            emit({"control": "peq_q", "ch": ch, "band": b_idx, "q": b["q"]})
            if b_idx in (0, 3):
                emit({"control": "peq_type", "ch": ch, "band": b_idx, "filterType": b["type"]})
        emit({"control": "gate_in", "ch": ch, "enabled": s.get("gateEnabled", False)})
        emit({"control": "gate_thresh", "ch": ch, "threshold": s.get("gateThresh", -40.0)})
        emit({"control": "gate_depth", "ch": ch, "depthDb": s.get("gateDepth", 20.0)})
        emit({"control": "gate_attack", "ch": ch, "attackMs": s.get("gateAttackMs", 5.0)})
        emit({"control": "gate_hold", "ch": ch, "holdMs": s.get("gateHoldMs", 50.0)})
        emit({"control": "gate_release", "ch": ch, "releaseMs": s.get("gateReleaseMs", 200.0)})
        emit({"control": "comp_in", "ch": ch, "enabled": s["compEnabled"]})
        emit({"control": "comp_type", "ch": ch, "compType": s.get("compType", 0)})
        emit({"control": "comp_knee", "ch": ch, "knee": s.get("compKnee", 0)})
        emit({"control": "comp_thresh", "ch": ch, "threshold": s["compThresh"]})
        emit({"control": "comp_ratio", "ch": ch, "ratio": s["compRatio"]})
        emit({"control": "comp_attack", "ch": ch, "attackMs": s["compAttackMs"]})
        emit({"control": "comp_release", "ch": ch, "releaseMs": s["compReleaseMs"]})
        emit({"control": "comp_makeup", "ch": ch, "makeupDb": s["compMakeupDb"]})
        sends = s.get("sends", {})
        for b_key in SEND_BUS_KEYS:
            if b_key in sends:
                emit({"control": "send", "ch": ch, "bus": b_key, "db": sends[b_key]})

    for st_item in snap["stFxStrips"]:
        if st_item.get("id", 0) >= 35:  # 0x6D handled as MTX2 busMaster below
            continue
        emit({"control": "stfx_fader", "stripId": st_item["id"], "db": st_item["fader"]})
        emit({"control": "stfx_mute", "stripId": st_item["id"], "mute": st_item["mute"]})

    for b_key, bm in snap["busMasters"].items():
        emit({"control": "bus_fader", "bus": b_key, "db": bm["fader"]})
        emit({"control": "bus_mute", "bus": b_key, "mute": bm["mute"]})
        emit({"control": "geq_in", "bus": b_key, "enabled": bm.get("geqEnabled", False)})

    lr_cuts = snap.get("geqCuts", {})
    for idx, hz in enumerate(GEQ_FREQS):
        emit({"control": "geq_band", "bus": "LR", "bandIdx": idx, "hz": hz, "db": lr_cuts.get(str(hz), 0.0)})

    return frames


def compress_running_status(raw: List[int]) -> List[int]:
    out: List[int] = []
    last_st = 0
    i = 0
    while i < len(raw):
        b = raw[i]
        if b == 0xF0:
            last_st = 0
            while i < len(raw):
                out.append(raw[i])
                if raw[i] == 0xF7:
                    i += 1
                    break
                i += 1
            continue
        if (b & 0x80) and b < 0xF0:
            hi = b & 0xF0
            dlen = 1 if hi in (0xC0, 0xD0) else 2
            if b != last_st:
                out.append(b)
                last_st = b
            for k in range(1, dlen + 1):
                if i + k < len(raw):
                    out.append(raw[i + k])
            i += 1 + dlen
        else:
            out.append(b)
            i += 1
    return out


# ---------------- RFC 6455 Pure-Python WebSocket Framing ----------------

WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
WS_MAX_FRAME_BYTES = 16 * 1024 * 1024  # 16 MiB max frame / assembled message

HTTP_REASONS: Dict[int, str] = {
    200: "OK",
    201: "Created",
    204: "No Content",
    206: "Partial Content",
    304: "Not Modified",
    400: "Bad Request",
    404: "Not Found",
    405: "Method Not Allowed",
    409: "Conflict",
    413: "Payload Too Large",
    415: "Unsupported Media Type",
    416: "Range Not Satisfiable",
    500: "Internal Server Error",
}
MAX_HTTP_HEADERS = 128
MAX_HTTP_LINE_BYTES = 16 * 1024


def ws_encode_frame(payload: bytes, opcode: int = 0x1, fin: bool = True) -> bytes:
    n = len(payload)
    first = (0x80 if fin else 0x00) | (opcode & 0x0F)
    header = bytearray([first])
    if n < 126:
        header.append(n)
    elif n < 65536:
        header.append(126)
        header.extend(struct.pack("!H", n))
    else:
        header.append(127)
        header.extend(struct.pack("!Q", n))
    return bytes(header) + payload


async def ws_read_single_frame(
    reader: asyncio.StreamReader,
    max_bytes: int = WS_MAX_FRAME_BYTES,
) -> Optional[Tuple[bool, int, bytes]]:
    try:
        hdr = await reader.readexactly(2)
    except (asyncio.IncompleteReadError, ConnectionResetError, OSError):
        return None
    b1, b2 = hdr[0], hdr[1]
    fin = (b1 & 0x80) != 0
    opcode = b1 & 0x0F
    masked = (b2 & 0x80) != 0
    length = b2 & 0x7F
    try:
        if length == 126:
            length = struct.unpack("!H", await reader.readexactly(2))[0]
        elif length == 127:
            length = struct.unpack("!Q", await reader.readexactly(8))[0]
        if length > max_bytes:
            raise ValueError(f"WebSocket frame length {length} exceeds cap {max_bytes}")
        mask_key = await reader.readexactly(4) if masked else b""
        data = bytearray(await reader.readexactly(length))
    except (asyncio.IncompleteReadError, ConnectionResetError, OSError):
        return None
    if masked:
        for i in range(length):
            data[i] ^= mask_key[i & 3]
    return fin, opcode, bytes(data)


async def ws_read_frame(
    reader: asyncio.StreamReader,
    max_bytes: int = WS_MAX_FRAME_BYTES,
) -> Optional[Tuple[int, bytes]]:
    frag_opcode: Optional[int] = None
    frag_buf = bytearray()
    while True:
        raw = await ws_read_single_frame(reader, max_bytes=max_bytes)
        if raw is None:
            return None
        fin, opcode, data = raw
        if opcode >= 0x8:
            return opcode, data
        if opcode == 0x0:
            if frag_opcode is None:
                raise ValueError("Unexpected WebSocket continuation frame")
            if len(frag_buf) + len(data) > max_bytes:
                raise ValueError(f"WebSocket message exceeds cap {max_bytes}")
            frag_buf.extend(data)
            if fin:
                return frag_opcode, bytes(frag_buf)
            continue
        if not fin:
            if frag_opcode is not None:
                raise ValueError("Nested fragmented WebSocket message")
            frag_opcode = opcode
            frag_buf = bytearray(data)
            continue
        if frag_opcode is not None:
            raise ValueError("Expected WebSocket continuation frame")
        return opcode, data


# ---------------- LAN Auto-Discovery (UDP 51320 FIRST, then TCP 51325) ----------------

QU_UDP_DISCOVERY_PORT = 51320


def _is_private_lan_ipv4(ip: str) -> bool:
    parts = ip.split(".")
    if len(parts) != 4:
        return False
    try:
        nums = [int(p) for p in parts]
    except ValueError:
        return False
    if any(n < 0 or n > 255 for n in nums):
        return False
    a, b = nums[0], nums[1]
    if a == 127 or (a == 169 and b == 254) or a == 0 or a >= 224:
        return False
    return a == 10 or (a == 172 and 16 <= b <= 31) or (a == 192 and b == 168)


def get_local_subnets(extra_ip: Optional[str] = None) -> Tuple[List[str], Set[str]]:
    subnets: List[str] = []
    seen: Set[str] = set()
    self_ips: Set[str] = set()

    def add_ip(addr: str, is_self: bool = True) -> None:
        if not _is_private_lan_ipv4(addr):
            return
        if is_self:
            self_ips.add(addr)
        prefix = ".".join(addr.split(".")[:3])
        if prefix not in seen:
            seen.add(prefix)
            subnets.append(prefix)

    for target in ("192.168.1.1", "10.0.0.1", "172.16.0.1", "8.8.8.8"):
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.settimeout(0.1)
            s.connect((target, 80))
            add_ip(s.getsockname()[0], True)
            s.close()
        except OSError:
            pass

    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            add_ip(str(info[4][0]), True)
    except OSError:
        pass

    if extra_ip:
        add_ip(extra_ip.strip(), False)

    return subnets[:2], self_ips


def _probe_udp_qu_discovery_sync(subnets: List[str], timeout_s: float = 0.45) -> Dict[str, Tuple[str, int]]:
    found: Dict[str, Tuple[str, int]] = {}
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        sock.settimeout(0.10)
        sock.bind(("", 0))
        targets = {"255.255.255.255"}
        for prefix in subnets:
            targets.add(f"{prefix}.255")
        payload = b"Qu Find"
        start = time.monotonic()
        for addr in targets:
            try:
                sock.sendto(payload, (addr, QU_UDP_DISCOVERY_PORT))
            except OSError:
                pass
        deadline = start + timeout_s
        while time.monotonic() < deadline:
            try:
                data, rinfo = sock.recvfrom(512)
                text = "".join(chr(c) if 32 <= c <= 126 else " " for c in data).strip()
                label = text[:40] if text and text.lower() != "qu find" else "Allen & Heath Qu"
                latency = max(1, int((time.monotonic() - start) * 1000))
                found[rinfo[0]] = (label, latency)
            except socket.timeout:
                continue
            except OSError:
                break
    except OSError:
        pass
    finally:
        try:
            sock.close()
        except OSError:
            pass
    return found


async def probe_tcp_port(ip: str, port: int, timeout_s: float = 0.35) -> Optional[int]:
    start = time.monotonic()
    writer: Optional[asyncio.StreamWriter] = None
    try:
        _, writer = await asyncio.wait_for(asyncio.open_connection(ip, port), timeout=timeout_s)
        latency = max(1, int((time.monotonic() - start) * 1000))
        return latency
    except Exception:
        return None
    finally:
        if writer is not None:
            try:
                writer.close()
                await asyncio.wait_for(writer.wait_closed(), timeout=0.25)
            except Exception:
                pass


async def scan_lan_for_qu_mixers(
    port: int = 51325,
    extra_ip: Optional[str] = None,
    on_progress: Optional[Callable[[Dict[str, Any]], Any]] = None,
) -> Dict[str, Any]:
    subnets, self_ips = get_local_subnets(extra_ip)
    subnet_labels = [f"{s}.0/24" for s in subnets]
    discovered: Dict[str, Dict[str, Any]] = {}

    # 1. Run UDP 51320 ("Qu Find") FIRST (0.45s) to avoid disturbing single TCP slot
    loop = asyncio.get_running_loop()
    udp_found = await loop.run_in_executor(None, _probe_udp_qu_discovery_sync, subnets, 0.45)
    for ip, (label, latency) in udp_found.items():
        discovered[ip] = {
            "ip": ip,
            "port": port,
            "name": label,
            "method": "udp_51320",
            "latencyMs": latency,
        }

    hosts: List[str] = []
    for prefix in subnets:
        for last in range(1, 255):
            ip = f"{prefix}.{last}"
            if ip not in self_ips and ip not in discovered:
                hosts.append(ip)

    total = len(hosts)
    scanned = 0
    last_reported = 0
    sem = asyncio.Semaphore(64)

    async def notify() -> None:
        if not on_progress:
            return
        pct = 100 if total == 0 else min(100, round((scanned / total) * 100))
        mixers_sorted = sorted(discovered.values(), key=lambda m: m["latencyMs"])
        res = on_progress({
            "pct": pct,
            "scannedCount": scanned,
            "totalCount": total,
            "subnets": subnet_labels,
            "mixers": mixers_sorted,
        })
        if asyncio.iscoroutine(res):
            await res

    await notify()

    # 2. Only scan TCP 51325 if UDP found nothing or to supplement unresponded mixers
    if hosts:
        async def scan_one(ip: str) -> None:
            nonlocal scanned, last_reported
            async with sem:
                latency = await probe_tcp_port(ip, port, 0.35)
            scanned += 1
            if latency is not None:
                prev = discovered.get(ip)
                discovered[ip] = {
                    "ip": ip,
                    "port": port,
                    "name": prev["name"] if prev else "Allen & Heath Qu",
                    "method": "udp+tcp" if prev else "tcp_51325",
                    "latencyMs": latency,
                }
                last_reported = scanned
                await notify()
            elif scanned - last_reported >= 32:
                last_reported = scanned
                await notify()

        await asyncio.gather(*(scan_one(ip) for ip in hosts))

    mixers_sorted = sorted(discovered.values(), key=lambda m: m["latencyMs"])
    await notify()
    return {
        "subnets": subnet_labels,
        "scannedCount": total,
        "totalCount": total,
        "mixers": mixers_sorted,
    }


# ---------------- Bundle Packaging Helpers ----------------

STANDALONE_ALLOWLIST = [
    "SonicForge Qu Studio.app",
    "SonicForge Qu Studio.command",
    "Launch_SonicForge_Qu_Studio.bat",
    "launch_sonicforge.sh",
    "sonicforge_qu_desktop.py",
    "allen_heath_qu_bridge_v2.py",
    "README.txt",
]
SKIP_NAMES = {"__pycache__", ".DS_Store", "src_web", "tools", "tests"}


def _find_bundle_root() -> Path:
    here = Path(__file__).resolve().parent
    # Expected layout: <root>/SonicForge Qu Studio.app/Contents/Resources/sonicforge_qu_desktop.py
    if here.name == "Resources" and here.parent.name == "Contents" and here.parent.parent.name.endswith(".app"):
        return here.parent.parent.parent
    return here


def _is_exec_rel(rel_posix: str) -> bool:
    low = rel_posix.lower()
    return (
        low.endswith(".sh")
        or low.endswith(".command")
        or low.endswith(".py")
        or "/contents/macos/" in low
    )


def _iter_bundle_files(root: Path) -> List[Tuple[Path, str]]:
    items: List[Tuple[Path, str]] = []
    for top in STANDALONE_ALLOWLIST:
        p = root / top
        if not p.exists():
            continue
        if p.is_file():
            items.append((p, f"SonicForge_Qu_Studio/{top}"))
        elif p.is_dir():
            for dirpath, dirnames, filenames in os.walk(p):
                dirnames[:] = [d for d in sorted(dirnames) if d not in SKIP_NAMES]
                for fn in sorted(filenames):
                    if fn in SKIP_NAMES or fn.endswith(".pyc"):
                        continue
                    fp = Path(dirpath) / fn
                    rel = fp.relative_to(root).as_posix()
                    items.append((fp, f"SonicForge_Qu_Studio/{rel}"))
    return items


def build_standalone_zip_bytes() -> bytes:
    root = _find_bundle_root()
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for fp, arcname in _iter_bundle_files(root):
            data = fp.read_bytes()
            zi = zipfile.ZipInfo(filename=arcname, date_time=(2026, 1, 1, 0, 0, 0))
            zi.create_system = 3  # Unix
            zi.compress_type = zipfile.ZIP_DEFLATED
            mode = 0o755 if _is_exec_rel(arcname) else 0o644
            zi.external_attr = (stat.S_IFREG | mode) << 16
            zf.writestr(zi, data)
    return buf.getvalue()


def build_standalone_tgz_bytes() -> bytes:
    root = _find_bundle_root()
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tf:
        for fp, arcname in _iter_bundle_files(root):
            data = fp.read_bytes()
            ti = tarfile.TarInfo(name=arcname)
            ti.size = len(data)
            ti.mode = 0o755 if _is_exec_rel(arcname) else 0o644
            ti.uid = 0
            ti.gid = 0
            ti.uname = ""
            ti.gname = ""
            ti.mtime = 1767225600
            tf.addfile(ti, io.BytesIO(data))
    return buf.getvalue()


def _configure_tcp_socket(writer: asyncio.StreamWriter) -> None:
    sock = writer.get_extra_info("socket")
    if sock is None:
        return
    try:
        sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
    except OSError:
        pass
    try:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_KEEPALIVE, 1)
    except OSError:
        pass


# ---------------- Standalone Local Desktop Server ----------------

class StandaloneQuDesktopServer:
    def __init__(self, web_root: Path, data_dir: Optional[Union[str, Path]] = None):
        self.web_root = web_root.resolve()
        self.store = SonicForgeStore(data_dir)
        self.config: Dict[str, Any] = {
            "mode": "virtual",
            "quIp": "192.168.1.60",
            "quPort": 51325,
            "family": "classic",
            "midiChannel": 0,
            "rxOmni": True,
            "autoMidiChannel": True,
            "autoReconnect": True,
            "liveMeters": False,
            "detectedModel": None,
            "firmwareVersion": None,
            "detectedBoxId": None,
            "connectionState": "virtual",
            "simulateRunningStatus": True,
            "simulateFragmentation": False,
        }
        self.virtual_desk = create_default_snapshot()
        self.physical_desk = create_default_snapshot()
        self.ws_clients: Set[asyncio.StreamWriter] = set()
        self.tcp_reader: Optional[asyncio.StreamReader] = None
        self.tcp_writer: Optional[asyncio.StreamWriter] = None
        self.tcp_connected = False
        self._conn_gen = 0
        self._user_disconnected = True
        self._channel_locked = False
        self._connect_monotonic = 0.0
        self._last_rx_monotonic = 0.0
        self._rx_msgs_since_connect = 0
        self._got_sysex_0x11 = False
        self._reconnect_attempt = 0
        self._reconnect_task: Optional[asyncio.Task] = None
        self._rx_task: Optional[asyncio.Task] = None
        self._tx_task: Optional[asyncio.Task] = None
        self._watchdog_task: Optional[asyncio.Task] = None
        self._sync_flush_task: Optional[asyncio.Task] = None

        # Single serialized TX queues (NO concurrent writer.drain() calls!)
        self._tx_priority: collections.deque = collections.deque()
        self._tx_coalesced: "collections.OrderedDict[Tuple[int, int, int], Tuple[bytes, Optional[Callable[[], None]]]]" = collections.OrderedDict()
        self._tx_event: Optional[asyncio.Event] = None

        # Sync batching & meters throttling
        self._sync_in_progress = False
        self._sync_batch: List[Dict[str, Any]] = []
        self._sync_frames_received = 0
        self._last_sync_frame_mono = 0.0
        self._last_meters_broadcast = 0.0

        self.tcp_parser = QuMidiStreamParser(
            "classic",
            None,
            accept_daw_strips=True,
            known_qu_midi_ch=self.config["midiChannel"],
        )
        self.virtual_in_parser = QuMidiStreamParser(
            "classic",
            None,
            accept_daw_strips=True,
            known_qu_midi_ch=self.config["midiChannel"],
        )
        self.fe_pulses = 0
        self.tx_packets = 0
        self.rx_packets = 0
        self.raw_rx_bytes = 0
        self.lan_scanning = False

    def _active_desk(self) -> Dict[str, Any]:
        return self.physical_desk if self.config["mode"] == "physical" else self.virtual_desk

    def _status_payload(self, msg: str, connected: Optional[bool] = None) -> Dict[str, Any]:
        is_conn = (True if self.config["mode"] == "virtual" else self.tcp_connected) if connected is None else connected
        payload: Dict[str, Any] = {
            "type": "status",
            "connected": is_conn,
            "connectionState": self.config["connectionState"],
            "config": dict(self.config),
            "stats": {"tx": self.tx_packets, "rx": self.rx_packets, "fe": self.fe_pulses},
            "msg": msg,
        }
        if self.config["mode"] == "physical":
            payload["deskState"] = self.physical_desk
        return payload

    def _ensure_tx_event(self) -> asyncio.Event:
        if self._tx_event is None:
            self._tx_event = asyncio.Event()
        return self._tx_event

    def _enqueue_tx(
        self,
        raw: Union[bytes, List[int]],
        coalesce_key: Optional[Tuple[int, int, int]] = None,
        on_sent: Optional[Callable[[], None]] = None,
        count_as_packet: bool = True,
    ) -> None:
        data = bytes(b & 0xFF for b in raw) if not isinstance(raw, bytes) else raw
        if not data:
            return
        # Hard safety guard: NEVER transmit NRPN ID 0x5F (Remote Shutdown on Qu V1.9+!)
        if len(data) >= 6 and (data[0] & 0xF0) == 0xB0 and data[1] == 0x63 and data[4] == 0x62 and data[5] == 0x5F:
            print("[SAFETY] Blocked NRPN 0x5F (Remote Shutdown) TX attempt.", flush=True)
            return
        if coalesce_key is not None and on_sent is None:
            self._tx_coalesced[coalesce_key] = (data, None)
        else:
            self._tx_priority.append((data, on_sent, count_as_packet))
        self._ensure_tx_event().set()

    def _clear_tx_queues(self) -> None:
        self._tx_priority.clear()
        self._tx_coalesced.clear()

    def _queue_all_channel_name_queries(self) -> None:
        n = int(self.config["midiChannel"]) & 0x0F
        fam = str(self.config["family"])
        for ch_b in QU_NAME_QUERY_CH_BYTES:
            self._enqueue_tx(build_sysex_get_name(n, ch_b, fam))

    async def active_sense_loop(self) -> None:
        """Virtual-mode heartbeat ticker (physical 0xFE is owned strictly by _physical_tx_loop)."""
        while True:
            await asyncio.sleep(0.300)
            if self.config["family"] != "classic":
                continue
            if self.config["mode"] == "virtual" and self.ws_clients:
                self.fe_pulses += 1
                if self.fe_pulses % 5 == 0:
                    await self.broadcast({"type": "active_sense", "count": self.fe_pulses})

    async def send_ws(self, writer: asyncio.StreamWriter, payload: Dict[str, Any]) -> None:
        try:
            frame = ws_encode_frame(json.dumps(payload).encode("utf-8"), 0x1)
            writer.write(frame)
            await writer.drain()
        except OSError:
            self.ws_clients.discard(writer)

    async def broadcast(self, payload: Dict[str, Any]) -> None:
        if not self.ws_clients:
            return
        frame = ws_encode_frame(json.dumps(payload).encode("utf-8"), 0x1)
        dead: List[asyncio.StreamWriter] = []
        for w in list(self.ws_clients):
            try:
                w.write(frame)
                await w.drain()
            except OSError:
                dead.append(w)
        for w in dead:
            self.ws_clients.discard(w)

    def _cancel_reconnect(self) -> None:
        if self._reconnect_task and not self._reconnect_task.done():
            self._reconnect_task.cancel()
        self._reconnect_task = None

    def disconnect_physical(self, user_initiated: bool = True, next_state: Optional[str] = None) -> None:
        if user_initiated:
            self._user_disconnected = True
            self._cancel_reconnect()
        self._conn_gen += 1
        self.tcp_connected = False
        self._sync_in_progress = False
        self._sync_batch.clear()
        self._clear_tx_queues()
        for attr in ("_rx_task", "_tx_task", "_watchdog_task", "_sync_flush_task"):
            task = getattr(self, attr)
            if task and not task.done():
                task.cancel()
            setattr(self, attr, None)
        if self.tcp_writer:
            try:
                self.tcp_writer.close()
            except OSError:
                pass
            self.tcp_writer = None
        self.tcp_reader = None
        if next_state is not None:
            self.config["connectionState"] = next_state
        elif user_initiated:
            self.config["connectionState"] = "virtual" if self.config["mode"] == "virtual" else "offline"

    async def connect_physical(self, ip: str, port: int, from_reconnect: bool = False) -> bool:
        if not from_reconnect:
            self._user_disconnected = False
            self._reconnect_attempt = 0
            self._cancel_reconnect()
        self.disconnect_physical(
            user_initiated=False,
            next_state="reconnecting" if from_reconnect else "connecting",
        )
        self.config["mode"] = "physical"
        self.config["quIp"] = ip
        self.config["quPort"] = port
        self._channel_locked = False
        self._got_sysex_0x11 = False
        self._rx_msgs_since_connect = 0
        self.config["detectedModel"] = None
        self.config["firmwareVersion"] = None
        self.config["detectedBoxId"] = None
        self.tcp_parser.reset()
        self.tcp_parser.set_config(
            self.config["family"],
            None if (self.config["autoMidiChannel"] or self.config["rxOmni"]) else self.config["midiChannel"],
            accept_daw_strips=True,
            known_qu_midi_ch=self.config["midiChannel"],
        )
        await self.broadcast(self._status_payload(f"Connecting to Allen & Heath Qu at {ip}:{port}...", connected=False))

        try:
            r, w = await asyncio.wait_for(asyncio.open_connection(ip, port), timeout=3.5)
            _configure_tcp_socket(w)
            self._conn_gen += 1
            gen = self._conn_gen
            self.tcp_reader, self.tcp_writer = r, w
            self.tcp_connected = True
            now = time.monotonic()
            self._connect_monotonic = now
            self._last_rx_monotonic = now
            self._reconnect_attempt = 0
            self.config["connectionState"] = "connected"
            self._clear_tx_queues()
            self._ensure_tx_event()

            await self.broadcast(self._status_payload(
                f"Connected to {ip}:{port} — probing Qu mixer (All-Call SysEx 0x7F 0x10)...",
                connected=True,
            ))

            self._tx_task = asyncio.create_task(self._physical_tx_loop(w, gen))
            self._rx_task = asyncio.create_task(self._physical_rx_loop(r, w, gen))
            self._watchdog_task = asyncio.create_task(self._handshake_and_watchdog_loop(w, gen))
            self._sync_flush_task = asyncio.create_task(self._sync_batch_flush_loop(gen))
            return True
        except Exception as exc:
            self.tcp_connected = False
            self.config["connectionState"] = "reconnecting" if (self.config["autoReconnect"] and not self._user_disconnected) else "offline"
            await self.broadcast(self._status_payload(
                f"TCP {ip}:{port} unreachable ({exc}). Verify mixer IP/Ethernet or use Virtual Qu-24.",
                connected=False,
            ))
            if self.config["autoReconnect"] and not self._user_disconnected:
                self._schedule_reconnect(contention=False)
            return False

    async def _physical_tx_loop(self, writer: asyncio.StreamWriter, gen: int) -> None:
        """Single serialized writer task owning ALL writes/drains to tcp_writer."""
        last_tx_mono = 0.0
        tx_ev = self._ensure_tx_event()
        try:
            # Immediate Active Sense byte on connect (official V1.9+ handshake)
            if self.config["family"] == "classic":
                writer.write(b"\xFE")
                await writer.drain()
                self.fe_pulses += 1
                last_tx_mono = time.monotonic()

            while self.tcp_connected and self._conn_gen == gen and self.tcp_writer is writer:
                item_data: Optional[bytes] = None
                on_sent: Optional[Callable[[], None]] = None
                count_pkt = True

                if self._tx_priority:
                    item_data, on_sent, count_pkt = self._tx_priority.popleft()
                elif self._tx_coalesced:
                    _, (item_data, on_sent) = self._tx_coalesced.popitem(last=False)
                    count_pkt = True
                else:
                    tx_ev.clear()
                    if self._tx_priority or self._tx_coalesced:
                        continue
                    wait_s = max(0.01, 0.250 - (time.monotonic() - last_tx_mono))
                    try:
                        await asyncio.wait_for(tx_ev.wait(), timeout=wait_s)
                        continue
                    except asyncio.TimeoutError:
                        if self.config["family"] == "classic":
                            writer.write(b"\xFE")
                            await writer.drain()
                            self.fe_pulses += 1
                            last_tx_mono = time.monotonic()
                            if self.fe_pulses % 5 == 0:
                                await self.broadcast({"type": "active_sense", "count": self.fe_pulses})
                        else:
                            last_tx_mono = time.monotonic()
                        continue

                pace = 0.003 - (time.monotonic() - last_tx_mono)
                if pace > 0:
                    await asyncio.sleep(pace)
                writer.write(item_data)
                await writer.drain()
                last_tx_mono = time.monotonic()
                if count_pkt:
                    self.tx_packets += 1
                if on_sent is not None:
                    try:
                        on_sent()
                    except Exception:
                        pass
        except asyncio.CancelledError:
            return
        except OSError:
            if self._conn_gen == gen:
                self.tcp_connected = False
                try:
                    writer.close()
                except OSError:
                    pass

    async def _handshake_and_watchdog_loop(self, writer: asyncio.StreamWriter, gen: int) -> None:
        """Runs All-Call 0x7F SysEx handshake (with 1.2s fallback) and 6.0s RX watchdog."""
        try:
            # 0xFE was sent immediately by _physical_tx_loop; wait 30ms before All-Call 7F 10 01 F7
            await asyncio.sleep(0.030)
            if not self.tcp_connected or self._conn_gen != gen:
                return
            self._enqueue_tx(build_sysex_state_request(1, self.config["family"]))

            # Wait 1.2s for 0x11 reply; if none, retry with ipadFlag=0
            await asyncio.sleep(1.2)
            if self.tcp_connected and self._conn_gen == gen and not self._got_sysex_0x11:
                self._enqueue_tx(build_sysex_state_request(0, self.config["family"]))

            # 6.0s RX watchdog loop
            while self.tcp_connected and self._conn_gen == gen and self.tcp_writer is writer:
                await asyncio.sleep(1.0)
                if time.monotonic() - self._last_rx_monotonic > 6.0:
                    await self.broadcast({
                        "type": "status",
                        "connected": False,
                        "connectionState": "reconnecting" if self.config["autoReconnect"] else "offline",
                        "config": dict(self.config),
                        "msg": f"RX watchdog timeout (>6.0s silent) from {self.config['quIp']}:{self.config['quPort']} — resetting TCP link.",
                    })
                    self.tcp_connected = False
                    try:
                        writer.close()
                    except OSError:
                        pass
                    return
        except asyncio.CancelledError:
            return

    async def _flush_sync_batch(self) -> None:
        if not self._sync_batch:
            return
        chunk = self._sync_batch
        self._sync_batch = []
        await self.broadcast({"type": "qu_rx_batch", "frames": chunk, "isSync": True})

    async def _sync_batch_flush_loop(self, gen: int) -> None:
        try:
            while self.tcp_connected and self._conn_gen == gen:
                await asyncio.sleep(0.040)
                if self._sync_batch:
                    await self._flush_sync_batch()
                if (
                    self._sync_in_progress
                    and self._last_sync_frame_mono > 0
                    and (time.monotonic() - self._last_sync_frame_mono) > 3.0
                ):
                    self._sync_in_progress = False
                    await self.broadcast({
                        "type": "sync_progress",
                        "direction": "pull",
                        "pct": 100,
                        "sent": self._sync_frames_received,
                        "total": self._sync_frames_received,
                        "done": True,
                        "deskState": self.physical_desk,
                        "msg": f"State sync settled ({self._sync_frames_received} parameters received).",
                    })
                    self._queue_all_channel_name_queries()
        except asyncio.CancelledError:
            return

    async def _lock_midi_channel(self, detected_ch: int, reason: str) -> None:
        det = detected_ch & 0x0F
        if self._channel_locked and self.config["midiChannel"] == det:
            return
        self.config["midiChannel"] = det
        self._channel_locked = True
        self.tcp_parser.set_config(
            self.config["family"],
            det,
            accept_daw_strips=True,
            known_qu_midi_ch=det,
        )
        await self.broadcast(self._status_payload(reason, connected=True))

    def _schedule_reconnect(self, contention: bool = False) -> None:
        if self._user_disconnected or self.config["mode"] != "physical" or not self.config["autoReconnect"]:
            return
        self._cancel_reconnect()
        delays = [4.0] if contention else [0.5, 1.0, 2.0, 4.0]
        delay = delays[min(self._reconnect_attempt, len(delays) - 1)]
        self._reconnect_attempt += 1

        async def _runner() -> None:
            try:
                await asyncio.sleep(delay)
                if self._user_disconnected or self.config["mode"] != "physical" or not self.config["autoReconnect"]:
                    return
                await self.connect_physical(self.config["quIp"], int(self.config["quPort"]), from_reconnect=True)
            except asyncio.CancelledError:
                return

        self._reconnect_task = asyncio.create_task(_runner())

    async def _physical_rx_loop(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter, gen: int) -> None:
        try:
            while self._conn_gen == gen:
                data = await reader.read(4096)
                if not data:
                    break
                self._last_rx_monotonic = time.monotonic()
                self.raw_rx_bytes += len(data)
                frames = self.tcp_parser.feed(data)
                non_fe = [b for b in data if b != 0xFE]

                # Filter out meter spam from raw_rx preview while keeping real traffic visible
                has_non_meter = any(ev.get("control") != "sysex_meters" for ev, _ in frames)
                if has_non_meter or (non_fe and not frames):
                    hex_preview = " ".join(f"{b:02X}" for b in non_fe[:20]) or "FE"
                    await self.broadcast({
                        "type": "raw_rx",
                        "bytesReceived": self.raw_rx_bytes,
                        "hexPreview": hex_preview,
                        "detectedMidiChannel": self.tcp_parser.last_detected_midi_channel,
                        "decodedCount": sum(1 for ev, _ in frames if ev.get("control") != "sysex_meters"),
                    })

                for ev, raw in frames:
                    ctrl = ev.get("control")
                    if ctrl == "sysex_meters":
                        now = time.monotonic()
                        if now - self._last_meters_broadcast >= 0.10:
                            self._last_meters_broadcast = now
                            await self.broadcast({
                                "type": "qu_meters",
                                "strips": ev["strips"],
                                "gr": ev["gr"],
                                "masterL": ev["masterL"],
                                "masterR": ev["masterR"],
                            })
                        continue

                    self._rx_msgs_since_connect += 1
                    self.rx_packets += 1

                    if ctrl == "sysex_firmware":
                        self._got_sysex_0x11 = True
                        self._sync_in_progress = True
                        self._sync_frames_received = 0
                        self._last_sync_frame_mono = time.monotonic()
                        self.config["detectedModel"] = ev["model"]
                        self.config["firmwareVersion"] = ev["version"]
                        self.config["detectedBoxId"] = ev["boxId"]
                        det_ch = int(ev["midiCh"]) & 0x0F
                        if self.config["autoMidiChannel"]:
                            await self._lock_midi_channel(
                                det_ch,
                                f"Locked to {ev['model']} V{ev['version']} on MIDI Ch {det_ch + 1} — syncing full desk state...",
                            )
                        else:
                            self.tcp_parser.set_config(
                                self.config["family"],
                                self.tcp_parser.filter_midi_channel,
                                accept_daw_strips=True,
                                known_qu_midi_ch=det_ch,
                            )
                            await self.broadcast(self._status_payload(
                                f"Detected {ev['model']} V{ev['version']} (desk Ch {det_ch + 1}, TX Ch {self.config['midiChannel'] + 1}) — syncing...",
                                connected=True,
                            ))
                        if self.config.get("liveMeters"):
                            self._enqueue_tx(build_sysex_meters_request(self.config["midiChannel"], True, self.config["family"]))
                        await self.broadcast({"type": "qu_rx", "event": ev, "bytes": raw, "isSync": False})
                        continue

                    if ctrl == "sysex_sync_complete":
                        await self._flush_sync_batch()
                        self._sync_in_progress = False
                        await self.broadcast({"type": "qu_rx", "event": ev, "bytes": raw, "isSync": False})
                        await self.broadcast({
                            "type": "sync_progress",
                            "direction": "pull",
                            "pct": 100,
                            "sent": self._sync_frames_received,
                            "total": self._sync_frames_received,
                            "done": True,
                            "deskState": self.physical_desk,
                            "msg": f"State sync complete: {self._sync_frames_received} parameters pulled from {self.config['detectedModel'] or 'Qu desk'}. Querying scribble names...",
                        })
                        self._queue_all_channel_name_queries()
                        continue

                    # Auto-lock onto first audio-core NRPN if autoMidiChannel is enabled & 0x11 wasn't seen yet
                    if (
                        self.config["autoMidiChannel"]
                        and not self._channel_locked
                        and ev.get("source") != "daw_strip"
                        and isinstance(ev.get("midiCh"), int)
                    ):
                        await self._lock_midi_channel(
                            int(ev["midiCh"]),
                            f"Auto-locked onto Qu audio-core MIDI Ch {int(ev['midiCh']) + 1}",
                        )

                    apply_event_to_snapshot(self.physical_desk, ev)

                    if self._sync_in_progress:
                        self._sync_frames_received += 1
                        self._last_sync_frame_mono = time.monotonic()
                        self._sync_batch.append({"event": ev, "bytes": raw})
                    else:
                        await self.broadcast({"type": "qu_rx", "event": ev, "bytes": raw, "isSync": False})
        except asyncio.CancelledError:
            return
        except OSError:
            pass
        finally:
            try:
                writer.close()
                await asyncio.wait_for(writer.wait_closed(), timeout=0.25)
            except Exception:
                pass

        if self._conn_gen != gen:
            return

        self.tcp_connected = False
        self._sync_in_progress = False
        for attr in ("_tx_task", "_watchdog_task", "_sync_flush_task"):
            t = getattr(self, attr)
            if t and not t.done():
                t.cancel()
            setattr(self, attr, None)
        self.tcp_writer = None
        self.tcp_reader = None

        elapsed = time.monotonic() - self._connect_monotonic
        if not self._user_disconnected and elapsed < 0.75 and self._rx_msgs_since_connect == 0:
            self.config["connectionState"] = "contention"
            await self.broadcast(self._status_payload(
                "Qu-24 rejected/closed TCP 51325 in <0.75s with 0 MIDI messages. "
                "The Allen & Heath Qu-24 only allows ONE TCP MIDI client at a time — close Qu-Pad, Mixing Station, or A&H MIDI Control.",
                connected=False,
            ))
            self._schedule_reconnect(contention=True)
        elif not self._user_disconnected and self.config["mode"] == "physical" and self.config["autoReconnect"]:
            self.config["connectionState"] = "reconnecting"
            await self.broadcast(self._status_payload(
                f"Disconnected from {self.config['quIp']}:{self.config['quPort']} — auto-reconnecting...",
                connected=False,
            ))
            self._schedule_reconnect(contention=False)
        else:
            self.config["connectionState"] = "offline" if self.config["mode"] == "physical" else "virtual"
            await self.broadcast(self._status_payload(
                f"Disconnected from physical Qu at {self.config['quIp']}:{self.config['quPort']}",
                connected=False,
            ))

    async def handle_ws_packet(self, writer: asyncio.StreamWriter, pkt: Dict[str, Any]) -> None:
        cmd = pkt.get("cmd")

        if cmd == "set_config":
            if isinstance(pkt.get("config"), dict):
                merged = dict(pkt["config"])
                for k, v in pkt.items():
                    if k not in ("cmd", "config"):
                        merged[k] = v
                pkt = merged
            if pkt.get("family") in ("classic", "qu96"):
                self.config["family"] = pkt["family"]
            if isinstance(pkt.get("quIp"), str) and pkt["quIp"].strip():
                self.config["quIp"] = pkt["quIp"].strip()
            if isinstance(pkt.get("quPort"), int):
                self.config["quPort"] = int(clamp(pkt["quPort"], 1, 65535))
            if isinstance(pkt.get("autoMidiChannel"), bool):
                self.config["autoMidiChannel"] = pkt["autoMidiChannel"]
                if not pkt["autoMidiChannel"]:
                    self._channel_locked = False
            if isinstance(pkt.get("autoReconnect"), bool):
                self.config["autoReconnect"] = pkt["autoReconnect"]
                if not pkt["autoReconnect"]:
                    self._cancel_reconnect()
            if isinstance(pkt.get("midiChannel"), int):
                self.config["midiChannel"] = int(clamp(pkt["midiChannel"], 0, 15))
                if not self.config["autoMidiChannel"]:
                    self._channel_locked = False
            if isinstance(pkt.get("rxOmni"), bool):
                self.config["rxOmni"] = pkt["rxOmni"]
            if isinstance(pkt.get("liveMeters"), bool):
                prev_meters = self.config["liveMeters"]
                self.config["liveMeters"] = pkt["liveMeters"]
                if self.config["mode"] == "physical" and self.tcp_connected and prev_meters != pkt["liveMeters"]:
                    self._enqueue_tx(build_sysex_meters_request(self.config["midiChannel"], pkt["liveMeters"], self.config["family"]))
            if isinstance(pkt.get("simulateRunningStatus"), bool):
                self.config["simulateRunningStatus"] = pkt["simulateRunningStatus"]
            if isinstance(pkt.get("simulateFragmentation"), bool):
                self.config["simulateFragmentation"] = pkt["simulateFragmentation"]
            if pkt.get("mode") == "virtual":
                self.config["mode"] = "virtual"
                self.disconnect_physical(user_initiated=True, next_state="virtual")
            elif pkt.get("mode") == "physical":
                self.config["mode"] = "physical"
                if not self.tcp_connected and self.config["connectionState"] == "virtual":
                    self.config["connectionState"] = "offline"

            if self._channel_locked and self.config["autoMidiChannel"]:
                rx_filter: Optional[int] = self.config["midiChannel"]
                self.tcp_parser.set_config(self.config["family"], rx_filter, accept_daw_strips=True, known_qu_midi_ch=self.config["midiChannel"])
            else:
                rx_filter = None if self.config["rxOmni"] else self.config["midiChannel"]
                self.tcp_parser.set_config(
                    self.config["family"],
                    rx_filter,
                    accept_daw_strips=True,
                    known_qu_midi_ch=self.config["midiChannel"],
                )
            self.virtual_in_parser.set_config(
                self.config["family"],
                None if self.config["rxOmni"] else self.config["midiChannel"],
                accept_daw_strips=True,
                known_qu_midi_ch=self.config["midiChannel"],
            )
            await self.broadcast(self._status_payload(
                f"Standalone desktop linked: {self.config['mode']} · {self.config['family']} · TX Ch {self.config['midiChannel'] + 1}"
            ))
            return

        if cmd == "connect_physical":
            ip = str(pkt.get("ip") or self.config["quIp"]).strip()
            port = int(pkt.get("port") or self.config["quPort"] or 51325)
            await self.connect_physical(ip, port)
            return

        if cmd == "disconnect_physical":
            self.disconnect_physical(user_initiated=True, next_state="offline" if self.config["mode"] == "physical" else "virtual")
            await self.broadcast(self._status_payload("Disconnected from physical Qu mixer.", connected=False))
            return

        if cmd == "discover_lan":
            if self.lan_scanning:
                return
            self.lan_scanning = True
            port = int(pkt.get("port") or self.config["quPort"] or 51325)
            auto_sync = pkt.get("autoSync") is not False

            async def _run_scan() -> None:
                try:
                    await self.broadcast({
                        "type": "lan_scan_progress",
                        "scanning": True,
                        "pct": 0,
                        "subnets": [],
                        "scannedCount": 0,
                        "totalCount": 0,
                        "mixers": [],
                        "msg": f"Scanning local LAN for Allen & Heath Qu mixers (UDP 51320 first, then TCP {port})...",
                    })

                    async def _on_prog(info: Dict[str, Any]) -> None:
                        found_n = len(info["mixers"])
                        sub_str = ", ".join(info["subnets"]) or "local LAN"
                        msg = (
                            f"Found {found_n} Qu mixer{'s' if found_n > 1 else ''} · scanning {sub_str} ({info['pct']}%)"
                            if found_n > 0
                            else f"Scanning {sub_str} ({info['pct']}%)..."
                        )
                        await self.broadcast({
                            "type": "lan_scan_progress",
                            "scanning": True,
                            "pct": info["pct"],
                            "subnets": info["subnets"],
                            "scannedCount": info["scannedCount"],
                            "totalCount": info["totalCount"],
                            "mixers": info["mixers"],
                            "msg": msg,
                        })

                    res = await scan_lan_for_qu_mixers(port, self.config["quIp"], _on_prog)
                    auto_synced = False
                    if auto_sync and res["mixers"]:
                        first = res["mixers"][0]
                        await asyncio.sleep(0.18)
                        for attempt in range(3):
                            ok = await self.connect_physical(first["ip"], int(first["port"]))
                            if ok:
                                auto_synced = True
                                break
                            if attempt < 2:
                                await asyncio.sleep(0.20)
                    if res["mixers"]:
                        first = res["mixers"][0]
                        msg = (
                            f"Found {first['name']} at {first['ip']}:{first['port']} — auto-connecting & syncing!"
                            if auto_synced
                            else f"Found {len(res['mixers'])} Allen & Heath Qu mixer(s) on LAN."
                        )
                    elif res["subnets"]:
                        msg = f"Scanned {res['scannedCount']} addresses on {', '.join(res['subnets'])} — no Qu mixer responded on port {port}."
                    else:
                        msg = "No private LAN subnet detected. Connect Ethernet/Wi-Fi to your mixer router and try again."
                    await self.broadcast({
                        "type": "lan_scan_result",
                        "scanning": False,
                        "pct": 100,
                        "subnets": res["subnets"],
                        "scannedCount": res["scannedCount"],
                        "totalCount": res["totalCount"],
                        "mixers": res["mixers"],
                        "autoSynced": auto_synced,
                        "msg": msg,
                    })
                except Exception as exc:
                    await self.broadcast({
                        "type": "lan_scan_result",
                        "scanning": False,
                        "pct": 100,
                        "subnets": [],
                        "scannedCount": 0,
                        "totalCount": 0,
                        "mixers": [],
                        "autoSynced": False,
                        "msg": f"LAN scan error: {exc}",
                    })
                finally:
                    self.lan_scanning = False

            asyncio.create_task(_run_scan())
            return

        if cmd == "qu_tx":
            ev = pkt.get("event") if isinstance(pkt.get("event"), dict) else None
            target_desk = self._active_desk()
            raw: List[int] = []
            if ev is not None:
                apply_event_to_snapshot(target_desk, ev)
                raw = encode_qu_control(ev, self.config["midiChannel"], self.config["family"], desk_state=target_desk)
            elif isinstance(pkt.get("bytes"), list):
                raw = [int(b) & 0xFF for b in pkt["bytes"]]
            if not raw:
                return
            if self.config["mode"] == "physical":
                if self.tcp_connected and self.tcp_writer:
                    ckey = coalesce_key_for_raw_or_event(raw, ev, self.config["family"], target_desk)
                    self._enqueue_tx(raw, coalesce_key=ckey)
            else:
                self.tx_packets += 1
                if ev is None:
                    for parsed_ev, _ in self.virtual_in_parser.feed(raw):
                        apply_event_to_snapshot(self.virtual_desk, parsed_ev)
                await self.broadcast({
                    "type": "virtual_desk_state",
                    "virtualDesk": self.virtual_desk,
                    "stats": {"tx": self.tx_packets, "rx": self.rx_packets, "fe": self.fe_pulses},
                })
            return

        if cmd == "virtual_hardware_move" and isinstance(pkt.get("event"), dict):
            ev = pkt["event"]
            apply_event_to_snapshot(self.virtual_desk, ev)
            wire = encode_qu_control(ev, self.config["midiChannel"], self.config["family"], desk_state=self.virtual_desk)
            encoded = compress_running_status(wire) if self.config["simulateRunningStatus"] else wire
            rx_filter = None if self.config["rxOmni"] else self.config["midiChannel"]
            parser = QuMidiStreamParser(
                self.config["family"],
                rx_filter,
                accept_daw_strips=True,
                known_qu_midi_ch=self.config["midiChannel"],
            )
            chunks = [[b] for b in encoded] if self.config["simulateFragmentation"] else [encoded]
            self.raw_rx_bytes += len(encoded)
            decoded_frames: List[Tuple[Dict[str, Any], List[int]]] = []
            for ch in chunks:
                decoded_frames.extend(parser.feed(ch))
            await self.broadcast({
                "type": "raw_rx",
                "bytesReceived": self.raw_rx_bytes,
                "hexPreview": " ".join(f"{b:02X}" for b in encoded[:20]),
                "detectedMidiChannel": parser.last_detected_midi_channel,
                "decodedCount": len(decoded_frames),
            })
            for decoded_ev, _ in decoded_frames:
                self.rx_packets += 1
                await self.broadcast({
                    "type": "qu_rx",
                    "event": decoded_ev,
                    "bytes": encoded,
                    "isSync": False,
                    "virtualDesk": self.virtual_desk,
                })
            return

        if cmd == "pull_desk_state":
            if self.config["mode"] == "physical" and self.tcp_connected and self.tcp_writer:
                self._enqueue_tx(build_sysex_state_request(1, self.config["family"]))
                await self.send_ws(writer, {
                    "type": "sync_progress",
                    "direction": "pull",
                    "pct": 100,
                    "sent": 1,
                    "total": 1,
                    "done": True,
                    "msg": "Queued All-Call SysEx 0x7F 0x10 State Dump request to physical Qu desk.",
                })
            else:
                frames = build_full_snapshot_frames(self.virtual_desk, self.config["midiChannel"], self.config["family"])
                total = len(frames)
                batch = 36
                idx = 0
                while idx < total:
                    chunk = frames[idx : idx + batch]
                    idx += len(chunk)
                    self.rx_packets += len(chunk)
                    await self.broadcast({"type": "qu_rx_batch", "frames": chunk, "isSync": True})
                    done = idx >= total
                    pct = round((idx / total) * 100)
                    await self.broadcast({
                        "type": "sync_progress",
                        "direction": "pull",
                        "pct": pct,
                        "sent": idx,
                        "total": total,
                        "done": done,
                        "msg": f"Pull complete: {total} parameters synced from Virtual Qu-24." if done else f"Pulling desk state... {pct}%",
                    })
                    if not done:
                        await asyncio.sleep(0.012)
            return

        if cmd == "pull_channel_names":
            if self.config["mode"] == "physical" and self.tcp_connected and self.tcp_writer:
                self._queue_all_channel_name_queries()
                await self.send_ws(writer, {
                    "type": "sync_progress",
                    "direction": "pull",
                    "pct": 100,
                    "sent": len(QU_NAME_QUERY_CH_BYTES),
                    "total": len(QU_NAME_QUERY_CH_BYTES),
                    "done": True,
                    "msg": f"Queued {len(QU_NAME_QUERY_CH_BYTES)} SysEx 0x01 scribble name queries.",
                })
            else:
                await self.send_ws(writer, {
                    "type": "sync_progress",
                    "direction": "pull",
                    "pct": 100,
                    "sent": 0,
                    "total": 0,
                    "done": True,
                    "msg": "Virtual mode uses local scribble names.",
                })
            return

        if cmd == "set_channel_name":
            name = str(pkt.get("name", ""))[:6]
            ch_b = _resolve_event_ch_byte(pkt, self.config["family"])
            if ch_b is None:
                return
            if "ch" in pkt and isinstance(pkt["ch"], int):
                ev: Dict[str, Any] = {"control": "channel_name", "ch": pkt["ch"], "name": name}
            elif "bus" in pkt and isinstance(pkt["bus"], str):
                ev = {"control": "bus_name", "bus": pkt["bus"], "name": name}
            elif "stripId" in pkt and isinstance(pkt["stripId"], int):
                ev = {"control": "stfx_name", "stripId": pkt["stripId"], "name": name}
            else:
                ev = {"control": "channel_name", "chByte": ch_b, "name": name}
            apply_event_to_snapshot(self._active_desk(), ev)
            raw = build_sysex_set_name(self.config["midiChannel"], ch_b, name, self.config["family"])
            if self.config["mode"] == "physical" and self.tcp_connected and self.tcp_writer:
                self._enqueue_tx(raw)
            else:
                self.tx_packets += 1
                await self.broadcast({
                    "type": "virtual_desk_state",
                    "virtualDesk": self.virtual_desk,
                    "stats": {"tx": self.tx_packets, "rx": self.rx_packets, "fe": self.fe_pulses},
                })
            return

        if cmd == "push_mix_snapshot":
            items: List[Tuple[List[int], Optional[Dict[str, Any]]]] = []
            if isinstance(pkt.get("frames"), list):
                for entry in pkt["frames"]:
                    if isinstance(entry, dict):
                        ev = entry.get("event") if isinstance(entry.get("event"), dict) else None
                        raw = (
                            encode_qu_control(ev, self.config["midiChannel"], self.config["family"], desk_state=self._active_desk())
                            if ev is not None
                            else [int(b) & 0xFF for b in entry.get("bytes", [])]
                        )
                        if raw:
                            items.append((raw, ev))
                    elif isinstance(entry, list):
                        raw = [int(b) & 0xFF for b in entry]
                        if raw:
                            items.append((raw, None))
            elif isinstance(pkt.get("snapshot"), dict):
                built = build_full_snapshot_frames(pkt["snapshot"], self.config["midiChannel"], self.config["family"])
                for entry in built:
                    items.append((entry["bytes"], entry["event"]))

            total = len(items)
            if total == 0:
                return

            if self.config["mode"] == "physical" and self.tcp_connected and self.tcp_writer:
                sent_counter = [0]
                step = max(1, total // 12)
                loop = asyncio.get_running_loop()

                def _make_cb(idx_1: int) -> Callable[[], None]:
                    def _cb() -> None:
                        sent_counter[0] += 1
                        s = sent_counter[0]
                        done = s >= total
                        if done or s % step == 0:
                            pct = round((s / total) * 100)
                            loop.create_task(self.broadcast({
                                "type": "sync_progress",
                                "direction": "push",
                                "pct": pct,
                                "sent": s,
                                "total": total,
                                "done": done,
                                "msg": f"Push complete: {total} paced MIDI/NRPN frames synced." if done else f"Pushing global mix... {pct}%",
                            }))
                    return _cb

                for idx, (raw, ev) in enumerate(items):
                    if ev is not None:
                        apply_event_to_snapshot(self.physical_desk, ev)
                    # Enqueue strictly through the serialized TX loop!
                    self._enqueue_tx(raw, coalesce_key=None, on_sent=_make_cb(idx + 1))
                await self.broadcast({
                    "type": "sync_progress",
                    "direction": "push",
                    "pct": 0,
                    "sent": 0,
                    "total": total,
                    "done": False,
                    "msg": f"Queued {total} frames into serialized Qu-24 TX engine...",
                })
            else:
                batch = 32
                idx = 0
                while idx < total:
                    end = min(total, idx + batch)
                    while idx < end:
                        raw, ev = items[idx]
                        if ev is not None:
                            apply_event_to_snapshot(self.virtual_desk, ev)
                        else:
                            for parsed_ev, _ in self.virtual_in_parser.feed(raw):
                                apply_event_to_snapshot(self.virtual_desk, parsed_ev)
                        self.tx_packets += 1
                        idx += 1
                    done = idx >= total
                    pct = round((idx / total) * 100)
                    payload: Dict[str, Any] = {
                        "type": "sync_progress",
                        "direction": "push",
                        "pct": pct,
                        "sent": idx,
                        "total": total,
                        "done": done,
                        "msg": f"Push complete: {total} paced MIDI/NRPN frames synced." if done else f"Pushing global mix... {pct}%",
                    }
                    if done:
                        payload["virtualDesk"] = self.virtual_desk
                    await self.broadcast(payload)
                    if not done:
                        await asyncio.sleep(0.010)

    async def _read_http_body(
        self,
        reader: asyncio.StreamReader,
        headers: Dict[str, str],
        max_bytes: int,
    ) -> bytes:
        te = headers.get("transfer-encoding", "").lower()
        if "chunked" in te:
            out = bytearray()
            while True:
                size_line = await asyncio.wait_for(reader.readline(), timeout=30.0)
                if not size_line:
                    raise StoreError(400, "Malformed chunked request body")
                size_str = size_line.decode("iso-8859-1", errors="replace").split(";", 1)[0].strip()
                try:
                    chunk_len = int(size_str, 16)
                except ValueError:
                    raise StoreError(400, "Invalid chunk size")
                if chunk_len < 0:
                    raise StoreError(400, "Invalid negative chunk size")
                if chunk_len == 0:
                    # Drain trailer lines until empty line
                    for _ in range(32):
                        tr = await asyncio.wait_for(reader.readline(), timeout=10.0)
                        if not tr or tr in (b"\r\n", b"\n"):
                            break
                    break
                if len(out) + chunk_len > max_bytes:
                    raise StoreError(413, f"Request body exceeds limit ({max_bytes} bytes)")
                chunk = await asyncio.wait_for(reader.readexactly(chunk_len), timeout=60.0)
                out.extend(chunk)
                crlf = await asyncio.wait_for(reader.readexactly(2), timeout=10.0)
                if crlf != b"\r\n":
                    raise StoreError(400, "Malformed chunk terminator")
            return bytes(out)

        cl_raw = headers.get("content-length")
        if cl_raw is None or not cl_raw.strip():
            return b""
        try:
            content_length = int(cl_raw.strip())
        except ValueError:
            raise StoreError(400, "Invalid Content-Length header")
        if content_length < 0:
            raise StoreError(400, "Invalid negative Content-Length header")
        if content_length > max_bytes:
            # Reject oversized requests BEFORE reading the body.
            raise StoreError(413, f"Request body exceeds limit ({max_bytes} bytes)")
        if content_length == 0:
            return b""

        buf = bytearray()
        remaining = content_length
        while remaining > 0:
            to_read = min(65536, remaining)
            try:
                chunk = await asyncio.wait_for(reader.readexactly(to_read), timeout=60.0)
            except asyncio.IncompleteReadError:
                raise StoreError(400, "Incomplete request body")
            buf.extend(chunk)
            remaining -= len(chunk)
        return bytes(buf)

    @staticmethod
    def _parse_json_body(body: bytes) -> Any:
        if not body:
            raise StoreError(400, "JSON request body is required")
        try:
            return json.loads(body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise StoreError(400, f"Invalid JSON body: {exc}")

    async def _send_json(
        self,
        writer: asyncio.StreamWriter,
        status: int,
        payload: Dict[str, Any],
        extra_headers: Optional[Dict[str, str]] = None,
        head_only: bool = False,
    ) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        await self._send_http(
            writer,
            status,
            "application/json; charset=utf-8",
            body,
            extra_headers=extra_headers,
            head_only=head_only,
        )

    async def _send_file_with_range(
        self,
        writer: asyncio.StreamWriter,
        method: str,
        file_path: Path,
        mime: str,
        sha256: str,
        total_size: int,
        headers: Dict[str, str],
    ) -> None:
        head_only = (method == "HEAD")
        extra: Dict[str, str] = {"Accept-Ranges": "bytes"}
        if sha256:
            extra["ETag"] = f'"{sha256}"'

        mode, span = parse_range_header(headers.get("range", ""), total_size)
        if mode == "invalid":
            extra["Content-Range"] = f"bytes */{total_size}"
            await self._send_json(
                writer,
                416,
                {"ok": False, "error": "Requested range not satisfiable"},
                extra_headers=extra,
                head_only=head_only,
            )
            return

        if mode == "range" and span is not None:
            start, end = span
            status = 206
            extra["Content-Range"] = f"bytes {start}-{end}/{total_size}"
            length = end - start + 1
        else:
            start = 0
            status = 200
            length = total_size

        reason = HTTP_REASONS.get(status, "OK")
        hdrs = [
            f"HTTP/1.1 {status} {reason}",
            f"Content-Type: {mime}",
            f"Content-Length: {length}",
            "Cache-Control: no-cache",
            "X-Content-Type-Options: nosniff",
            "Connection: close",
        ]
        for k, v in extra.items():
            hdrs.append(f"{k}: {v}")
        writer.write(("\r\n".join(hdrs) + "\r\n\r\n").encode("ascii"))
        await writer.drain()

        if not head_only and length > 0:
            with file_path.open("rb") as fh:
                fh.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = fh.read(min(65536, remaining))
                    if not chunk:
                        break
                    writer.write(chunk)
                    await writer.drain()
                    remaining -= len(chunk)
        writer.close()

    async def _handle_store_api(
        self,
        writer: asyncio.StreamWriter,
        method: str,
        raw_path: str,
        target: str,
        query: Dict[str, List[str]],
        headers: Dict[str, str],
        reader: asyncio.StreamReader,
    ) -> None:
        head_only = (method == "HEAD")
        loop = asyncio.get_running_loop()
        raw_low = raw_path.lower()
        if "%2f" in raw_low or "%5c" in raw_low or "\\" in target or "\x00" in target:
            await self._send_json(writer, 400, {"ok": False, "error": "Invalid path encoding"}, head_only=head_only)
            return

        parts = [p for p in target.split("/") if p]
        try:
            # GET /api/data/info
            if parts == ["api", "data", "info"]:
                if method not in ("GET", "HEAD"):
                    await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD"}, head_only=head_only)
                    return
                info = await loop.run_in_executor(None, self.store.get_info)
                await self._send_json(writer, 200, info, head_only=head_only)
                return

            # /api/library
            if parts == ["api", "library"]:
                if method in ("GET", "HEAD"):
                    kind = (query.get("kind") or [None])[0]
                    category = (query.get("category") or [None])[0]
                    q = (query.get("q") or [None])[0]
                    items = await loop.run_in_executor(None, self.store.list_library, kind, category, q)
                    await self._send_json(writer, 200, {"ok": True, "items": items}, head_only=head_only)
                    return
                if method == "POST":
                    ct = headers.get("content-type", "").split(";", 1)[0].strip().lower()
                    is_json_ct = (ct == "application/json")
                    limit = MAX_JSON_BYTES if is_json_ct else MAX_BLOB_BYTES
                    body = await self._read_http_body(reader, headers, limit)
                    if is_json_ct or (not ct and body.lstrip().startswith(b"{")):
                        data = self._parse_json_body(body)
                        item = await loop.run_in_executor(None, self.store.create_library_json, data)
                    else:
                        item = await loop.run_in_executor(None, self.store.create_library_blob, body, headers)
                    await self._send_json(writer, 201, {"ok": True, "item": item})
                    return
                await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD, POST"}, head_only=head_only)
                return

            # GET /api/library/export
            if parts == ["api", "library", "export"]:
                if method not in ("GET", "HEAD"):
                    await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD"}, head_only=head_only)
                    return
                zbytes = await loop.run_in_executor(None, self.store.export_library_zip)
                await self._send_http(
                    writer,
                    200,
                    "application/zip",
                    zbytes,
                    extra_headers={"Content-Disposition": 'attachment; filename="sonicforge_library.zip"'},
                    head_only=head_only,
                )
                return

            # POST /api/library/import
            if parts == ["api", "library", "import"]:
                if method != "POST":
                    await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "POST"}, head_only=head_only)
                    return
                body = await self._read_http_body(reader, headers, MAX_BLOB_BYTES)
                res = await loop.run_in_executor(None, self.store.import_library_zip, body, headers.get("content-type", ""))
                await self._send_json(writer, 200, res)
                return

            # /api/library/<id>
            if len(parts) == 3 and parts[:2] == ["api", "library"]:
                item_id = parts[2]
                if method in ("GET", "HEAD"):
                    item = await loop.run_in_executor(None, self.store.get_library_item, item_id)
                    await self._send_json(writer, 200, {"ok": True, "item": item}, head_only=head_only)
                    return
                if method == "PATCH":
                    body = await self._read_http_body(reader, headers, MAX_JSON_BYTES)
                    data = self._parse_json_body(body)
                    item = await loop.run_in_executor(None, self.store.patch_library_item, item_id, data)
                    await self._send_json(writer, 200, {"ok": True, "item": item})
                    return
                if method == "DELETE":
                    res = await loop.run_in_executor(None, self.store.delete_library_item, item_id)
                    await self._send_json(writer, 200, res)
                    return
                await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD, PATCH, DELETE"}, head_only=head_only)
                return

            # GET/HEAD /api/library/<id>/blob
            if len(parts) == 4 and parts[:2] == ["api", "library"] and parts[3] == "blob":
                if method not in ("GET", "HEAD"):
                    await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD"}, head_only=head_only)
                    return
                fpath, mime, sha, size = await loop.run_in_executor(None, self.store.get_library_blob_info, parts[2])
                await self._send_file_with_range(writer, method, fpath, mime, sha, size, headers)
                return

            # POST /api/library/<id>/zone
            if len(parts) == 4 and parts[:2] == ["api", "library"] and parts[3] == "zone":
                if method != "POST":
                    await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "POST"}, head_only=head_only)
                    return
                body = await self._read_http_body(reader, headers, MAX_BLOB_BYTES)
                res = await loop.run_in_executor(None, self.store.add_library_zone, parts[2], body, headers)
                await self._send_json(writer, 201, res)
                return

            # DELETE /api/library/<id>/zone/<zoneId>
            if len(parts) == 5 and parts[:2] == ["api", "library"] and parts[3] == "zone":
                if method != "DELETE":
                    await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "DELETE"}, head_only=head_only)
                    return
                res = await loop.run_in_executor(None, self.store.delete_library_zone, parts[2], parts[4])
                await self._send_json(writer, 200, res)
                return

            # GET/HEAD /api/library/<id>/zone/<zoneId>/blob
            if len(parts) == 6 and parts[:2] == ["api", "library"] and parts[3] == "zone" and parts[5] == "blob":
                if method not in ("GET", "HEAD"):
                    await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD"}, head_only=head_only)
                    return
                fpath, mime, sha, size = await loop.run_in_executor(None, self.store.get_library_zone_blob_info, parts[2], parts[4])
                await self._send_file_with_range(writer, method, fpath, mime, sha, size, headers)
                return

            # /api/telemetry
            if parts == ["api", "telemetry"]:
                if method in ("GET", "HEAD"):
                    runs = await loop.run_in_executor(None, self.store.list_telemetry)
                    await self._send_json(writer, 200, {"ok": True, "runs": runs}, head_only=head_only)
                    return
                if method == "POST":
                    body = await self._read_http_body(reader, headers, MAX_JSON_BYTES)
                    data = self._parse_json_body(body)
                    res = await loop.run_in_executor(None, self.store.save_telemetry, data, False)
                    await self._send_json(writer, 201, res)
                    return
                await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD, POST"}, head_only=head_only)
                return

            # POST /api/telemetry/import
            if parts == ["api", "telemetry", "import"]:
                if method != "POST":
                    await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "POST"}, head_only=head_only)
                    return
                body = await self._read_http_body(reader, headers, MAX_JSON_BYTES)
                data = self._parse_json_body(body)
                res = await loop.run_in_executor(None, self.store.import_telemetry, data)
                await self._send_json(writer, 201, res)
                return

            # /api/telemetry/<id>
            if len(parts) == 3 and parts[:2] == ["api", "telemetry"]:
                run_id = parts[2]
                if method in ("GET", "HEAD"):
                    res = await loop.run_in_executor(None, self.store.get_telemetry, run_id)
                    await self._send_json(writer, 200, res, head_only=head_only)
                    return
                if method == "DELETE":
                    res = await loop.run_in_executor(None, self.store.delete_telemetry, run_id)
                    await self._send_json(writer, 200, res)
                    return
                await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD, DELETE"}, head_only=head_only)
                return

            # GET /api/telemetry/<id>/export?format=json|csv|html
            if len(parts) == 4 and parts[:2] == ["api", "telemetry"] and parts[3] == "export":
                if method not in ("GET", "HEAD"):
                    await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD"}, head_only=head_only)
                    return
                fmt = (query.get("format") or ["json"])[0]
                data_bytes, ctype, filename = await loop.run_in_executor(None, self.store.export_telemetry, parts[2], fmt)
                extra: Dict[str, str] = {"Content-Disposition": f'attachment; filename="{filename}"'}
                if ctype.startswith("text/html"):
                    extra["Content-Security-Policy"] = (
                        "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; "
                        "img-src data:; base-uri 'none'; form-action 'none'"
                    )
                await self._send_http(writer, 200, ctype, data_bytes, extra_headers=extra, head_only=head_only)
                return

            # POST/DELETE /api/telemetry/<id>/share
            if len(parts) == 4 and parts[:2] == ["api", "telemetry"] and parts[3] == "share":
                if method == "POST":
                    res = await loop.run_in_executor(None, self.store.create_share_token, parts[2])
                    await self._send_json(writer, 200, res)
                    return
                if method == "DELETE":
                    res = await loop.run_in_executor(None, self.store.delete_share_token, parts[2])
                    await self._send_json(writer, 200, res)
                    return
                await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "POST, DELETE"}, head_only=head_only)
                return

            # GET/PUT /api/coaching/profile
            if parts == ["api", "coaching", "profile"]:
                if method in ("GET", "HEAD"):
                    prof = await loop.run_in_executor(None, self.store.get_coaching_profile)
                    await self._send_json(writer, 200, {"ok": True, "profile": prof}, head_only=head_only)
                    return
                if method == "PUT":
                    body = await self._read_http_body(reader, headers, MAX_JSON_BYTES)
                    data = self._parse_json_body(body)
                    prof = await loop.run_in_executor(None, self.store.put_coaching_profile, data)
                    await self._send_json(writer, 200, {"ok": True, "profile": prof})
                    return
                await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD, PUT"}, head_only=head_only)
                return

            # GET/POST /api/coaching/sessions
            if parts == ["api", "coaching", "sessions"]:
                if method in ("GET", "HEAD"):
                    limit_raw = (query.get("limit") or [None])[0]
                    limit: Optional[int] = None
                    if limit_raw is not None and str(limit_raw).strip():
                        try:
                            limit = int(str(limit_raw).strip())
                        except ValueError:
                            raise StoreError(400, "Invalid limit parameter")
                        if limit < 0:
                            raise StoreError(400, "limit must be >= 0")
                    sessions = await loop.run_in_executor(None, self.store.list_coaching_sessions, limit)
                    await self._send_json(writer, 200, {"ok": True, "sessions": sessions}, head_only=head_only)
                    return
                if method == "POST":
                    body = await self._read_http_body(reader, headers, MAX_JSON_BYTES)
                    data = self._parse_json_body(body)
                    session = await loop.run_in_executor(None, self.store.add_coaching_session, data)
                    await self._send_json(writer, 201, {"ok": True, "session": session})
                    return
                await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD, POST"}, head_only=head_only)
                return

            # Unknown /api/* route — strictly JSON 404 (no SPA fallback)
            await self._send_json(writer, 404, {"ok": False, "error": "API endpoint not found"}, head_only=head_only)
        except StoreError as exc:
            await self._send_json(writer, exc.status, {"ok": False, "error": exc.message}, head_only=head_only)

    async def _handle_share_route(
        self,
        writer: asyncio.StreamWriter,
        method: str,
        raw_path: str,
        target: str,
    ) -> None:
        head_only = (method == "HEAD")
        if method not in ("GET", "HEAD"):
            await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD"}, head_only=head_only)
            return
        raw_low = raw_path.lower()
        if "%2f" in raw_low or "%5c" in raw_low or "\\" in target or "\x00" in target:
            await self._send_http(writer, 400, "text/plain; charset=utf-8", b"Bad Request", head_only=head_only)
            return
        parts = [p for p in target.split("/") if p]
        if len(parts) != 2 or parts[0] != "share":
            await self._send_http(writer, 404, "text/plain; charset=utf-8", b"Share report not found.", head_only=head_only)
            return
        loop = asyncio.get_running_loop()
        try:
            html_str = await loop.run_in_executor(None, self.store.render_share_report, parts[1])
        except StoreError as exc:
            err_body = (
                "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\">"
                "<title>Report Not Found</title></head>"
                "<body style=\"background:#0D1017;color:#E8EDF5;font-family:system-ui,sans-serif;padding:40px\">"
                f"<h1>{exc.status}</h1><p>Share report not found or revoked.</p></body></html>"
            ).encode("utf-8")
            await self._send_http(writer, exc.status, "text/html; charset=utf-8", err_body, head_only=head_only)
            return
        await self._send_http(
            writer,
            200,
            "text/html; charset=utf-8",
            html_str.encode("utf-8"),
            extra_headers={
                "Content-Security-Policy": (
                    "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; "
                    "img-src data:; base-uri 'none'; form-action 'none'"
                ),
            },
            head_only=head_only,
        )

    async def handle_client(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        req_desc = "<unknown>"
        target = ""
        response_sent = False
        try:
            req_line_raw = await asyncio.wait_for(reader.readline(), timeout=10.0)
            if not req_line_raw:
                writer.close()
                return
            if len(req_line_raw) > MAX_HTTP_LINE_BYTES:
                await self._send_json(writer, 400, {"ok": False, "error": "Request line too long"})
                response_sent = True
                return
            req_line = req_line_raw.decode("iso-8859-1", errors="replace").strip()
            req_desc = req_line[:160]
            parts = req_line.split(" ")
            if len(parts) < 2:
                await self._send_json(writer, 400, {"ok": False, "error": "Malformed request line"})
                response_sent = True
                return
            method = parts[0].upper()
            raw_target = parts[1]
            if "\x00" in raw_target:
                await self._send_json(writer, 400, {"ok": False, "error": "Invalid request target"})
                response_sent = True
                return
            parsed = urllib.parse.urlsplit(raw_target)
            raw_path = parsed.path
            target = urllib.parse.unquote(raw_path)
            query = urllib.parse.parse_qs(parsed.query, keep_blank_values=True)

            headers: Dict[str, str] = {}
            hdr_count = 0
            while True:
                line = await asyncio.wait_for(reader.readline(), timeout=10.0)
                if not line or line in (b"\r\n", b"\n"):
                    break
                if len(line) > MAX_HTTP_LINE_BYTES:
                    await self._send_json(writer, 400, {"ok": False, "error": "Header line too long"})
                    response_sent = True
                    return
                hdr_count += 1
                if hdr_count > MAX_HTTP_HEADERS:
                    await self._send_json(writer, 400, {"ok": False, "error": "Too many headers"})
                    response_sent = True
                    return
                if b":" in line:
                    k, v = line.decode("iso-8859-1", errors="replace").split(":", 1)
                    headers[k.strip().lower()] = v.strip()

            # WebSocket upgrade on /ws/qu
            if headers.get("upgrade", "").lower() == "websocket" and target.startswith("/ws/qu"):
                ws_key = headers.get("sec-websocket-key", "")
                accept = base64.b64encode(hashlib.sha1((ws_key + WS_GUID).encode("utf-8")).digest()).decode("ascii")
                resp = (
                    "HTTP/1.1 101 Switching Protocols\r\n"
                    "Upgrade: websocket\r\n"
                    "Connection: Upgrade\r\n"
                    f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
                )
                writer.write(resp.encode("ascii"))
                await writer.drain()
                response_sent = True
                await self._run_ws_session(reader, writer)
                return

            head_only = (method == "HEAD")

            # Existing API endpoints (backward compatible)
            if target == "/api/health":
                if method not in ("GET", "HEAD"):
                    await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD"}, head_only=head_only)
                    response_sent = True
                    return
                body = json.dumps({
                    "ok": True,
                    "standalone": True,
                    "protocol": "Qu V1.9+ ISS.2",
                    "mode": self.config["mode"],
                    "family": self.config["family"],
                    "midiChannel": self.config["midiChannel"] + 1,
                    "connectionState": self.config["connectionState"],
                    "detectedModel": self.config["detectedModel"],
                    "firmwareVersion": self.config["firmwareVersion"],
                }).encode("utf-8")
                await self._send_http(writer, 200, "application/json; charset=utf-8", body, head_only=head_only)
                response_sent = True
                return

            if target == "/api/discover-lan":
                if method not in ("GET", "HEAD"):
                    await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD"}, head_only=head_only)
                    response_sent = True
                    return
                res = await scan_lan_for_qu_mixers(int(self.config["quPort"] or 51325), self.config["quIp"])
                body = json.dumps({"ok": True, **res}).encode("utf-8")
                await self._send_http(writer, 200, "application/json; charset=utf-8", body, head_only=head_only)
                response_sent = True
                return

            if target == "/api/download-standalone":
                if method not in ("GET", "HEAD"):
                    await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD"}, head_only=head_only)
                    response_sent = True
                    return
                zbytes = build_standalone_zip_bytes()
                await self._send_http(
                    writer,
                    200,
                    "application/zip",
                    zbytes,
                    extra_headers={"Content-Disposition": 'attachment; filename="SonicForge_Qu_Studio_Standalone.zip"'},
                    head_only=head_only,
                )
                response_sent = True
                return

            if target == "/api/download-standalone-tgz":
                if method not in ("GET", "HEAD"):
                    await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD"}, head_only=head_only)
                    response_sent = True
                    return
                tbytes = build_standalone_tgz_bytes()
                await self._send_http(
                    writer,
                    200,
                    "application/gzip",
                    tbytes,
                    extra_headers={"Content-Disposition": 'attachment; filename="SonicForge_Qu_Studio_macOS.tar.gz"'},
                    head_only=head_only,
                )
                response_sent = True
                return

            if target == "/api/download-python-bridge":
                if method not in ("GET", "HEAD"):
                    await self._send_json(writer, 405, {"ok": False, "error": "Method not allowed"}, extra_headers={"Allow": "GET, HEAD"}, head_only=head_only)
                    response_sent = True
                    return
                bridge_path = _find_bundle_root() / "allen_heath_qu_bridge_v2.py"
                if bridge_path.is_file():
                    src = bridge_path.read_bytes()
                    dl_name = "allen_heath_qu_bridge_v2.py"
                else:
                    src = Path(__file__).read_bytes()
                    dl_name = "sonicforge_qu_desktop.py"
                await self._send_http(
                    writer,
                    200,
                    "text/x-python; charset=utf-8",
                    src,
                    extra_headers={"Content-Disposition": f'attachment; filename="{dl_name}"'},
                    head_only=head_only,
                )
                response_sent = True
                return

            # Store REST APIs (/api/data/info, /api/library*, /api/telemetry*, /api/coaching/*) and JSON 404 for unknown /api/*
            if target == "/api" or target.startswith("/api/"):
                response_sent = True
                await self._handle_store_api(writer, method, raw_path, target, query, headers, reader)
                return

            # Share reports (/share/<token>) — never SPA-fallback
            if target == "/share" or target.startswith("/share/"):
                response_sent = True
                await self._handle_share_route(writer, method, raw_path, target)
                return

            # Static bundled web UI (strict os.path.commonpath traversal guard, Py 3.8 safe)
            if method not in ("GET", "HEAD"):
                await self._send_http(writer, 405, "text/plain; charset=utf-8", b"Method Not Allowed", extra_headers={"Allow": "GET, HEAD"})
                response_sent = True
                return
            if "\\" in target or "\x00" in target:
                await self._send_http(writer, 400, "text/plain; charset=utf-8", b"Bad Request", head_only=head_only)
                response_sent = True
                return
            rel = "index.html" if target in ("/", "") else target.lstrip("/")
            base_str = str(self.web_root.resolve())
            candidate = (self.web_root / rel).resolve()
            if os.path.commonpath([base_str, str(candidate)]) != base_str:
                await self._send_http(writer, 404, "text/plain; charset=utf-8", b"Not Found", head_only=head_only)
                response_sent = True
                return
            if not candidate.is_file():
                candidate = self.web_root / "index.html"
            if not candidate.is_file():
                await self._send_http(writer, 404, "text/plain; charset=utf-8", b"Missing bundled web assets.", head_only=head_only)
                response_sent = True
                return
            mime, _ = mimetypes.guess_type(str(candidate))
            ctype = mime or "application/octet-stream"
            if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
                ctype += "; charset=utf-8"
            await self._send_http(writer, 200, ctype, candidate.read_bytes(), head_only=head_only)
            response_sent = True
        except StoreError as exc:
            if not response_sent:
                try:
                    await self._send_json(writer, exc.status, {"ok": False, "error": exc.message})
                except OSError:
                    pass
        except (asyncio.TimeoutError, ConnectionResetError, BrokenPipeError, OSError):
            try:
                writer.close()
            except OSError:
                pass
        except Exception as exc:
            print(f"[HTTP] Unexpected error handling {req_desc}: {exc}", file=sys.stderr, flush=True)
            traceback.print_exc(file=sys.stderr)
            if not response_sent:
                try:
                    if target == "/api" or target.startswith("/api/"):
                        await self._send_json(writer, 500, {"ok": False, "error": "Internal server error"})
                    else:
                        await self._send_http(writer, 500, "text/plain; charset=utf-8", b"Internal Server Error")
                except OSError:
                    pass
            try:
                writer.close()
            except OSError:
                pass

    async def _send_http(
        self,
        writer: asyncio.StreamWriter,
        status: int,
        content_type: str,
        body: bytes,
        extra_headers: Optional[Dict[str, str]] = None,
        head_only: bool = False,
        content_length: Optional[int] = None,
    ) -> None:
        reason = HTTP_REASONS.get(status, "Error")
        cl = len(body) if content_length is None else content_length
        if status == 204:
            cl = 0
        hdrs = [
            f"HTTP/1.1 {status} {reason}",
            f"Content-Type: {content_type}",
            f"Content-Length: {cl}",
            "Cache-Control: no-cache",
            "X-Content-Type-Options: nosniff",
            "Connection: close",
        ]
        if extra_headers:
            for k, v in extra_headers.items():
                hdrs.append(f"{k}: {v}")
        writer.write(("\r\n".join(hdrs) + "\r\n\r\n").encode("ascii"))
        if not head_only and status != 204 and body:
            writer.write(body)
        await writer.drain()
        writer.close()

    async def _run_ws_session(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        self.ws_clients.add(writer)
        hello: Dict[str, Any] = {
            "type": "hello",
            "config": dict(self.config),
            "connected": True if self.config["mode"] == "virtual" else self.tcp_connected,
            "connectionState": self.config["connectionState"],
            "virtualDesk": self.virtual_desk,
            "stats": {"tx": self.tx_packets, "rx": self.rx_packets, "fe": self.fe_pulses},
        }
        if self.config["mode"] == "physical":
            hello["deskState"] = self.physical_desk
        await self.send_ws(writer, hello)
        frag_opcode: Optional[int] = None
        frag_buf = bytearray()
        try:
            while True:
                try:
                    raw = await ws_read_single_frame(reader, max_bytes=WS_MAX_FRAME_BYTES)
                except ValueError as exc:
                    print(f"[WS] Protocol/size limit violation: {exc}", file=sys.stderr, flush=True)
                    try:
                        writer.write(ws_encode_frame(struct.pack("!H", 1009), 0x8))
                        await writer.drain()
                    except OSError:
                        pass
                    break
                if raw is None:
                    break
                fin, opcode, data = raw
                if opcode == 0x8:
                    break
                if opcode == 0x9:
                    writer.write(ws_encode_frame(data, 0xA))
                    await writer.drain()
                    continue
                if opcode == 0xA:
                    continue
                if opcode == 0x0:
                    if frag_opcode is None:
                        print("[WS] Unexpected continuation frame; closing.", file=sys.stderr, flush=True)
                        break
                    if len(frag_buf) + len(data) > WS_MAX_FRAME_BYTES:
                        print("[WS] Fragmented message exceeded 16 MiB cap; closing.", file=sys.stderr, flush=True)
                        try:
                            writer.write(ws_encode_frame(struct.pack("!H", 1009), 0x8))
                            await writer.drain()
                        except OSError:
                            pass
                        break
                    frag_buf.extend(data)
                    if not fin:
                        continue
                    msg_opcode = frag_opcode
                    msg_data = bytes(frag_buf)
                    frag_opcode = None
                    frag_buf.clear()
                elif not fin:
                    if frag_opcode is not None:
                        print("[WS] Nested fragmented message; closing.", file=sys.stderr, flush=True)
                        break
                    frag_opcode = opcode
                    frag_buf = bytearray(data)
                    continue
                else:
                    if frag_opcode is not None:
                        print("[WS] Expected continuation frame; closing.", file=sys.stderr, flush=True)
                        break
                    msg_opcode = opcode
                    msg_data = data

                if msg_opcode == 0x1:
                    pkt: Any = None
                    try:
                        pkt = json.loads(msg_data.decode("utf-8"))
                        if isinstance(pkt, dict):
                            await self.handle_ws_packet(writer, pkt)
                    except json.JSONDecodeError:
                        pass
                    except Exception as exc:
                        print(f"[WS] Packet error ({pkt.get('cmd') if isinstance(pkt, dict) else '?'}): {exc}", file=sys.stderr, flush=True)
                        traceback.print_exc(file=sys.stderr)
        finally:
            self.ws_clients.discard(writer)
            try:
                writer.close()
            except OSError:
                pass


def pick_free_port(preferred: int) -> int:
    for p in (preferred, preferred + 1, preferred + 2, 0):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind(("127.0.0.1", p))
                return s.getsockname()[1]
            except OSError:
                continue
    return preferred


def launch_app_window(url: str) -> None:
    """Opens SonicForge Qu Studio in a frameless desktop window if Chrome/Edge is available, else default browser."""
    candidates: List[List[str]] = []
    if sys.platform == "darwin":
        candidates = [
            ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", f"--app={url}"],
            ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", f"--app={url}"],
            ["/Applications/Brave Browser.app/Contents/MacOS/Brave Browser", f"--app={url}"],
        ]
    elif sys.platform.startswith("win"):
        for env_key in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
            base = os.environ.get(env_key, "")
            if base:
                candidates.append([os.path.join(base, "Google", "Chrome", "Application", "chrome.exe"), f"--app={url}"])
                candidates.append([os.path.join(base, "Microsoft", "Edge", "Application", "msedge.exe"), f"--app={url}"])
    else:
        for exe in ("google-chrome", "chromium", "chromium-browser", "microsoft-edge"):
            found = shutil.which(exe)
            if found:
                candidates.append([found, f"--app={url}"])

    for cmd in candidates:
        if os.path.isfile(cmd[0]):
            try:
                subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                return
            except OSError:
                pass
    webbrowser.open(url)


def resolve_web_root(script_path: Path, explicit: Optional[str] = None) -> Path:
    if explicit:
        return Path(explicit).resolve()
    base = script_path.resolve().parent
    candidates = [
        base / "web",
        base / "SonicForge Qu Studio.app" / "Contents" / "Resources" / "web",
    ]
    for c in candidates:
        if (c / "index.html").is_file():
            return c.resolve()
    return (base / "web").resolve()


async def run_server(
    port: int,
    open_browser: bool,
    web_root: Path,
    port_file: Optional[str] = None,
    data_dir: Optional[str] = None,
) -> None:
    app = StandaloneQuDesktopServer(web_root, data_dir=data_dir)
    server = await asyncio.start_server(app.handle_client, "127.0.0.1", port)
    if port_file:
        try:
            Path(port_file).write_text(str(port), encoding="utf-8")
        except OSError:
            pass
    url = f"http://127.0.0.1:{port}"
    print("=" * 68)
    print("  SonicForge Qu Studio — Standalone Local Desktop Server (V1.9+)")
    print(f"  Open in browser/app window: {url}")
    print(f"  User data directory: {app.store.data_dir}")
    print("  Direct Allen & Heath Qu TCP 51325 LAN access enabled.")
    print("  Press Ctrl+C to stop.")
    print("=" * 68, flush=True)

    asyncio.create_task(app.active_sense_loop())
    if open_browser:
        asyncio.get_running_loop().call_later(0.35, lambda: launch_app_window(url))

    async with server:
        await server.serve_forever()


def main() -> None:
    parser = argparse.ArgumentParser(description="SonicForge Qu Studio Standalone Desktop App")
    parser.add_argument("--port", type=int, default=3000, help="Local port (default 3000)")
    parser.add_argument("--no-browser", action="store_true", help="Do not auto-open window")
    parser.add_argument("--web-root", default=None, help="Path to bundled web UI folder")
    parser.add_argument("--port-file", default=None, help="Write active port number to file")
    parser.add_argument("--data-dir", default=None, help="Writable directory for user library, telemetry, and coaching data")
    args = parser.parse_args()
    port = pick_free_port(args.port)
    web_root = resolve_web_root(Path(__file__), args.web_root)
    try:
        asyncio.run(run_server(port, not args.no_browser, web_root, args.port_file, data_dir=args.data_dir))
    except KeyboardInterrupt:
        print("\nSonicForge Qu Studio stopped.")


if __name__ == "__main__":
    main()
