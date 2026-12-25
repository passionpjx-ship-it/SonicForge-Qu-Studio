"""
SonicForge Qu Studio v2.2 — Persistent Local Data Store & REST Logic.
Python 3.8+ standard library only (zero external dependencies).

Stores user-owned custom sound libraries, show run-through telemetry & share
reports, and ear-training/coaching progression OUTSIDE the .app bundle.
"""

from __future__ import annotations

import csv
import datetime
import hashlib
import html
import io
import json
import math
import os
import posixpath
import re
import secrets
import shutil
import stat
import struct
import sys
import tempfile
import threading
import urllib.parse
import uuid
import wave
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, Union

APP_VERSION = "2.2.0"
MAX_JSON_BYTES = 64 * 1024 * 1024          # 64 MiB
MAX_BLOB_BYTES = 256 * 1024 * 1024         # 256 MiB
MAX_ZIP_EXTRACT_BYTES = 512 * 1024 * 1024  # 512 MiB total uncompressed import
MAX_ZIP_ENTRY_BYTES = 256 * 1024 * 1024    # 256 MiB single ZIP entry
MAX_ZIP_ENTRIES = 1000
MAX_COACHING_SESSIONS = 1000

ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{16,128}$")
WIN_DRIVE_RE = re.compile(r"^[A-Za-z]:")

VALID_KINDS = {"sample", "voice", "instrument", "procedural"}
VALID_CATEGORIES = {"vox", "drums", "bass", "inst", "fx", "noise", "other"}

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

SCORE_CATEGORY_LABELS: Dict[str, str] = {
    "gainStaging": "Gain Staging",
    "clipping": "Clipping Control",
    "feedback": "Feedback / GBF",
    "eqHygiene": "EQ Hygiene",
    "dynamics": "Dynamics",
    "balance": "Mix Balance",
    "timing": "Delay / Timing",
    "reactions": "Reaction Time",
    "ears": "Ears / Coaching",
}

MIME_TO_EXT: Dict[str, str] = {
    "audio/wav": ".wav",
    "audio/x-wav": ".wav",
    "audio/wave": ".wav",
    "audio/vnd.wave": ".wav",
    "audio/mpeg": ".mp3",
    "audio/mp3": ".mp3",
    "audio/ogg": ".ogg",
    "application/ogg": ".ogg",
    "audio/flac": ".flac",
    "audio/x-flac": ".flac",
    "audio/mp4": ".m4a",
    "audio/x-m4a": ".m4a",
    "audio/aac": ".aac",
    "audio/webm": ".webm",
    "audio/aiff": ".aiff",
    "audio/x-aiff": ".aiff",
    "application/octet-stream": ".bin",
}

EXT_TO_MIME: Dict[str, str] = {
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".flac": "audio/flac",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
    ".webm": "audio/webm",
    ".aiff": "audio/aiff",
    ".bin": "application/octet-stream",
}

AUDIO_ALLOWED_MIMES = set(MIME_TO_EXT.keys())
ZIP_ALLOWED_MIMES = {
    "application/zip",
    "application/x-zip-compressed",
    "application/octet-stream",
}

DEFAULT_COACHING_PROFILE: Dict[str, Any] = {
    "xp": 0,
    "level": 1,
    "streak": 0,
    "bestStreak": 0,
    "lastPracticeDate": None,
    "mastery": {},
    "missCounts": {},
    "settings": {},
    "updatedAt": None,
}

CSV_DEFAULT_COLS = ["t", "masterL", "masterR", "lufs", "gbfDb", "fohSpl", "rt60", "clipCount"]


class StoreError(Exception):
    """Structured HTTP-mapped error raised by SonicForgeStore."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = int(status)
        self.message = str(message)


def _utc_now_iso() -> str:
    return datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def resolve_data_dir(explicit: Optional[Union[str, Path]] = None) -> Path:
    """Resolve writable per-user data dir OUTSIDE the .app bundle."""
    if explicit is not None and str(explicit).strip():
        return Path(str(explicit)).expanduser().resolve()
    env_dir = os.environ.get("SONICFORGE_DATA_DIR", "").strip()
    if env_dir:
        return Path(env_dir).expanduser().resolve()
    if sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
    elif sys.platform.startswith("win"):
        local = os.environ.get("LOCALAPPDATA", "").strip()
        base = Path(local) if local else (Path.home() / "AppData" / "Local")
    else:
        xdg = os.environ.get("XDG_DATA_HOME", "").strip()
        base = Path(xdg) if xdg else (Path.home() / ".local" / "share")
    return (base / "SonicForgeQuStudio").resolve()


def _base_mime(content_type: str) -> str:
    if not content_type:
        return ""
    return content_type.split(";", 1)[0].strip().lower()


def _validate_id(value: str, label: str = "id") -> str:
    if not isinstance(value, str) or not ID_RE.match(value):
        raise StoreError(400, f"Invalid {label}")
    return value


def _validate_token(token: str) -> str:
    if not isinstance(token, str) or not TOKEN_RE.match(token):
        raise StoreError(404, "Share report not found")
    return token


def _safe_child(base: Path, *parts: str) -> Path:
    """Join path segments under base and enforce os.path.commonpath containment (Py 3.8 safe)."""
    base_r = base.resolve()
    for part in parts:
        if (
            not isinstance(part, str)
            or not part
            or "\x00" in part
            or "/" in part
            or "\\" in part
            or part in (".", "..")
        ):
            raise StoreError(400, "Invalid path segment")
    candidate = base_r.joinpath(*parts).resolve()
    if os.path.commonpath([str(base_r), str(candidate)]) != str(base_r) or candidate == base_r:
        raise StoreError(400, "Path escapes storage directory")
    return candidate


def _safe_zip_member(name: str) -> str:
    """Validate a ZIP entry path against zip-slip attacks."""
    if not isinstance(name, str) or not name or "\x00" in name:
        raise StoreError(400, "Invalid ZIP member name")
    if "\\" in name or name.startswith("/") or WIN_DRIVE_RE.match(name):
        raise StoreError(400, "ZIP member path must be relative")
    parts = name.split("/")
    if any(p == ".." for p in parts):
        raise StoreError(400, "ZIP path traversal detected")
    normalized = posixpath.normpath(name)
    if normalized.startswith("/") or normalized in ("", ".") or normalized == ".." or normalized.startswith("../"):
        raise StoreError(400, "ZIP path traversal detected")
    return normalized


def _atomic_write_bytes(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path: Optional[str] = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="wb",
            dir=str(path.parent),
            prefix=".sf_tmp_",
            delete=False,
        ) as tf:
            tmp_path = tf.name
            tf.write(data)
            tf.flush()
            os.fsync(tf.fileno())
        os.replace(tmp_path, str(path))
        tmp_path = None
    finally:
        if tmp_path is not None:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass


def _atomic_write_json(path: Path, payload: Any) -> None:
    encoded = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
    _atomic_write_bytes(path, encoded)


def _read_json_file(path: Path, default: Any = None) -> Any:
    if not path.is_file():
        return default
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def _sniff_audio_mime(data: bytes) -> str:
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WAVE":
        return "audio/wav"
    if data[:4] == b"fLaC":
        return "audio/flac"
    if data[:4] == b"OggS":
        return "audio/ogg"
    if data[:3] == b"ID3" or (len(data) >= 2 and data[0] == 0xFF and (data[1] & 0xE0) == 0xE0):
        return "audio/mpeg"
    if len(data) >= 12 and data[4:8] == b"ftyp":
        return "audio/mp4"
    if data[:4] == b"FORM" and len(data) >= 12 and data[8:12] in (b"AIFF", b"AIFC"):
        return "audio/aiff"
    if data[:4] == b"\x1a\x45\xdf\xa3":
        return "audio/webm"
    return "application/octet-stream"


def inspect_wav_bytes(data: bytes) -> Dict[str, Any]:
    """Extract sampleRate, channels, durationSec from WAV bytes via stdlib wave (with RIFF fallback for float WAV)."""
    if len(data) < 12 or data[:4] != b"RIFF" or data[8:12] != b"WAVE":
        return {}
    try:
        with wave.open(io.BytesIO(data), "rb") as wf:
            sr = wf.getframerate()
            ch = wf.getnchannels()
            nframes = wf.getnframes()
            if sr > 0 and ch > 0:
                return {
                    "sampleRate": int(sr),
                    "channels": int(ch),
                    "durationSec": round(nframes / float(sr), 4),
                }
    except (wave.Error, EOFError, ValueError, OSError):
        pass

    # Fallback parser for IEEE float (format 3) or WAVE_FORMAT_EXTENSIBLE headers
    pos = 12
    channels = 0
    sample_rate = 0
    byte_rate = 0
    data_size = 0
    while pos + 8 <= len(data):
        chunk_id = data[pos : pos + 4]
        chunk_size = struct.unpack_from("<I", data, pos + 4)[0]
        chunk_start = pos + 8
        chunk_end = chunk_start + chunk_size
        if chunk_id == b"fmt " and chunk_size >= 16 and chunk_start + 16 <= len(data):
            _, channels, sample_rate, byte_rate, _, _ = struct.unpack_from("<HHIIHH", data, chunk_start)
        elif chunk_id == b"data":
            data_size = min(chunk_size, max(0, len(data) - chunk_start))
        pos = chunk_end + (chunk_size & 1)
    if sample_rate > 0 and channels > 0 and byte_rate > 0:
        return {
            "sampleRate": int(sample_rate),
            "channels": int(channels),
            "durationSec": round(data_size / float(byte_rate), 4),
        }
    return {}


def parse_range_header(range_header: str, total_size: int) -> Tuple[str, Optional[Tuple[int, int]]]:
    """
    Parse an HTTP Range header for a single byte range.
    Returns:
      ("none", None)            -> ignore Range, serve full 200
      ("range", (start, end))   -> serve 206 inclusive [start, end]
      ("invalid", None)         -> serve 416 Range Not Satisfiable
    """
    if not range_header:
        return "none", None
    raw = range_header.strip()
    if not raw.lower().startswith("bytes="):
        return "none", None
    spec = raw[6:].strip()
    if not spec:
        return "invalid", None
    if "," in spec:
        # Per RFC 9110, server may ignore multi-part byte ranges and serve full 200.
        return "none", None
    if total_size <= 0 or "-" not in spec:
        return "invalid", None
    start_s, end_s = spec.split("-", 1)
    start_s = start_s.strip()
    end_s = end_s.strip()
    try:
        if not start_s:
            # Suffix range: bytes=-N
            suffix = int(end_s)
            if suffix <= 0:
                return "invalid", None
            length = min(suffix, total_size)
            return "range", (total_size - length, total_size - 1)
        start = int(start_s)
        if start < 0 or start >= total_size:
            return "invalid", None
        if not end_s:
            return "range", (start, total_size - 1)
        end = int(end_s)
        if end < start:
            return "invalid", None
        return "range", (start, min(end, total_size - 1))
    except ValueError:
        return "invalid", None


def _parse_int_header(value: str, label: str, lo: int, hi: int, default: int) -> int:
    if not value:
        return default
    try:
        num = int(value.strip())
    except ValueError:
        raise StoreError(400, f"Invalid integer header {label}")
    if num < lo or num > hi:
        raise StoreError(400, f"Header {label} must be between {lo} and {hi}")
    return num


def _parse_float_header(value: str, label: str, default: float = 0.0) -> float:
    if not value:
        return default
    try:
        num = float(value.strip())
    except ValueError:
        raise StoreError(400, f"Invalid numeric header {label}")
    if not math.isfinite(num):
        raise StoreError(400, f"Header {label} must be finite")
    return num


def _sanitize_tags(raw: Any) -> List[str]:
    if isinstance(raw, str):
        parts = [p.strip() for p in raw.split(",")]
    elif isinstance(raw, list):
        parts = [str(p).strip() for p in raw]
    else:
        return []
    out: List[str] = []
    seen = set()
    for p in parts:
        if not p:
            continue
        short = p[:48]
        low = short.lower()
        if low not in seen:
            seen.add(low)
            out.append(short)
        if len(out) >= 32:
            break
    return out


def _sanitize_loop(raw: Any) -> Optional[Dict[str, Any]]:
    if raw is None:
        return None
    if not isinstance(raw, dict):
        raise StoreError(400, "loop must be an object")
    enabled = bool(raw.get("enabled", False))
    try:
        start = float(raw.get("start", 0.0))
        end = float(raw.get("end", 0.0))
    except (TypeError, ValueError):
        raise StoreError(400, "loop start/end must be numeric")
    if not math.isfinite(start) or not math.isfinite(end) or start < 0.0 or end < 0.0:
        raise StoreError(400, "loop start/end must be non-negative finite numbers")
    if end > 0.0 and end < start:
        raise StoreError(400, "loop end must be >= start")
    return {"enabled": enabled, "start": start, "end": end}


def _csv_safe_cell(val: Any) -> Any:
    if val is None:
        return ""
    if isinstance(val, bool):
        return "true" if val else "false"
    if isinstance(val, (int, float)):
        return val if math.isfinite(float(val)) else ""
    if isinstance(val, (dict, list)):
        text = json.dumps(val, ensure_ascii=False)
    else:
        text = str(val)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        try:
            float(text)
            return text
        except ValueError:
            return "'" + text
    return text


def _json_for_script_tag(obj: Any) -> str:
    """Serialize JSON safely for embedding inside HTML <script type="application/json">."""
    raw = json.dumps(obj, ensure_ascii=False)
    return (
        raw.replace("&", "\\u0026")
        .replace("<", "\\u003c")
        .replace(">", "\\u003e")
        .replace("</", "<\\/")
        .replace("\u2028", "\\u2028")
        .replace("\u2029", "\\u2029")
    )


def _finite_float(val: Any, default: float = 0.0) -> float:
    try:
        f = float(val)
        return f if math.isfinite(f) else default
    except (TypeError, ValueError):
        return default


def _build_svg_telemetry_chart(samples: Dict[str, Any]) -> str:
    cols = samples.get("cols") if isinstance(samples, dict) else None
    rows = samples.get("rows") if isinstance(samples, dict) else None
    if not isinstance(cols, list) or not isinstance(rows, list) or not rows:
        return (
            '<div class="sf-empty">'
            "No time-series telemetry samples were recorded in this run."
            "</div>"
        )

    col_idx = {str(c): i for i, c in enumerate(cols)}
    t_idx = col_idx.get("t", 0)
    series_defs = [
        ("masterL", "Master L (dBFS)", "#22A7F0", "db"),
        ("masterR", "Master R (dBFS)", "#38BDF8", "db"),
        ("lufs", "LUFS", "#10B981", "db"),
        ("gbfDb", "GBF (dB)", "#F59E0B", "gbf"),
        ("fohSpl", "FOH SPL (dB)", "#E879F9", "spl"),
    ]
    present = [(k, lbl, color, axis) for (k, lbl, color, axis) in series_defs if k in col_idx]
    if not present:
        return '<div class="sf-empty">No chartable telemetry columns found.</div>'

    max_pts = 360
    step = max(1, len(rows) // max_pts)
    sampled = [r for i, r in enumerate(rows) if isinstance(r, list) and (i % step == 0 or i == len(rows) - 1)]
    if not sampled:
        return '<div class="sf-empty">No valid telemetry sample rows found.</div>'

    t_vals = [_finite_float(r[t_idx] if t_idx < len(r) else i * 100.0, 0.0) for i, r in enumerate(sampled)]
    t_min = min(t_vals)
    t_max = max(t_vals)
    t_span = max(1.0, t_max - t_min)

    all_nums: List[float] = []
    for k, _, _, _ in present:
        ci = col_idx[k]
        for r in sampled:
            if ci < len(r) and isinstance(r[ci], (int, float)) and math.isfinite(float(r[ci])):
                all_nums.append(float(r[ci]))
    if not all_nums:
        return '<div class="sf-empty">Telemetry columns contain no numeric values.</div>'

    y_min = math.floor(min(all_nums) / 5.0) * 5.0
    y_max = math.ceil(max(all_nums) / 5.0) * 5.0
    if y_max <= y_min:
        y_max = y_min + 10.0
    y_span = y_max - y_min

    w, h = 880, 260
    pad_l, pad_r, pad_t, pad_b = 52, 20, 18, 34
    plot_w = w - pad_l - pad_r
    plot_h = h - pad_t - pad_b

    parts: List[str] = [
        f'<svg class="sf-chart" viewBox="0 0 {w} {h}" role="img" aria-label="Telemetry time series chart">',
        f'<rect x="{pad_l}" y="{pad_t}" width="{plot_w}" height="{plot_h}" fill="#090B0F" stroke="#222938" rx="4"/>',
    ]

    for g in range(5):
        frac = g / 4.0
        yv = y_max - frac * y_span
        py = pad_t + frac * plot_h
        parts.append(
            f'<line x1="{pad_l}" y1="{py:.1f}" x2="{w - pad_r}" y2="{py:.1f}" stroke="#1C2230" stroke-width="1"/>'
        )
        parts.append(
            f'<text x="{pad_l - 8}" y="{py + 4:.1f}" text-anchor="end" fill="#8E9BB0" font-size="11" font-family="ui-monospace,monospace">{yv:.0f}</text>'
        )

    for g in range(5):
        frac = g / 4.0
        tv_sec = (t_min + frac * t_span) / 1000.0
        px = pad_l + frac * plot_w
        parts.append(
            f'<line x1="{px:.1f}" y1="{pad_t}" x2="{px:.1f}" y2="{pad_t + plot_h}" stroke="#141923" stroke-width="1"/>'
        )
        parts.append(
            f'<text x="{px:.1f}" y="{h - 10}" text-anchor="middle" fill="#8E9BB0" font-size="11" font-family="ui-monospace,monospace">{tv_sec:.1f}s</text>'
        )

    legend_items: List[str] = []
    for k, lbl, color, _ in present:
        ci = col_idx[k]
        pts: List[str] = []
        for idx, r in enumerate(sampled):
            if ci >= len(r) or not isinstance(r[ci], (int, float)):
                continue
            val = float(r[ci])
            if not math.isfinite(val):
                continue
            px = pad_l + ((t_vals[idx] - t_min) / t_span) * plot_w
            py = pad_t + (1.0 - (val - y_min) / y_span) * plot_h
            pts.append(f"{px:.1f},{py:.1f}")
        if pts:
            parts.append(
                f'<polyline fill="none" stroke="{color}" stroke-width="2" stroke-linejoin="round" points="{" ".join(pts)}"/>'
            )
            legend_items.append(
                f'<span class="sf-legend-item"><i style="background:{color}"></i>{html.escape(lbl, quote=True)}</span>'
            )

    parts.append("</svg>")
    legend_html = f'<div class="sf-legend">{"".join(legend_items)}</div>' if legend_items else ""
    return "".join(parts) + legend_html


def _score_color(score_val: Optional[float]) -> str:
    if score_val is None:
        return "#64748B"
    if score_val >= 85:
        return "#10B981"
    if score_val >= 70:
        return "#22A7F0"
    if score_val >= 50:
        return "#F59E0B"
    return "#E53935"


def render_telemetry_share_html(run: Dict[str, Any]) -> str:
    """Render a standalone, offline, XSS-safe HTML scorecard & telemetry report."""
    esc = lambda v: html.escape(str(v if v is not None else ""), quote=True)

    run_id = str(run.get("id") or "run")
    name = str(run.get("name") or run_id)
    started = str(run.get("startedAt") or "")
    duration_ms = _finite_float(run.get("durationMs"), 0.0)
    mixer = run.get("mixer") if isinstance(run.get("mixer"), dict) else {}
    mixer_model = str(mixer.get("model") or "Qu-24")
    mixer_mode = str(mixer.get("mode") or "virtual")
    score_obj = run.get("score") if isinstance(run.get("score"), dict) else {}
    overall_raw = score_obj.get("overall")
    overall_num = _finite_float(overall_raw, 0.0) if isinstance(overall_raw, (int, float)) else None
    overall_text = f"{overall_num:.0f}" if overall_num is not None else "—"
    grade = str(score_obj.get("grade") or "—")
    grade_color = _score_color(overall_num)

    summary = run.get("summary") if isinstance(run.get("summary"), dict) else {}
    kpi_items = [
        ("Peak dBFS", f"{_finite_float(summary.get('peakDb'), 0.0):.1f}" if summary.get("peakDb") is not None else "—"),
        ("Avg LUFS", f"{_finite_float(summary.get('avgLufs'), 0.0):.1f}" if summary.get("avgLufs") is not None else "—"),
        ("Clip Events", str(summary.get("clipEvents", 0))),
        ("Feedback Events", str(summary.get("feedbackEvents", 0))),
        ("Control Moves", str(summary.get("controlMoves", 0))),
    ]
    kpis_html = "".join(
        f'<div class="sf-kpi"><div class="sf-kpi-label">{esc(lbl)}</div><div class="sf-kpi-val">{esc(val)}</div></div>'
        for lbl, val in kpi_items
    )

    cats = score_obj.get("categories") if isinstance(score_obj.get("categories"), dict) else {}
    cat_keys = list(SCORE_CATEGORIES)
    for extra_k in cats.keys():
        if extra_k not in cat_keys:
            cat_keys.append(str(extra_k))

    cat_rows_html: List[str] = []
    for ck in cat_keys:
        entry = cats.get(ck)
        if isinstance(entry, dict):
            s_raw = entry.get("score")
            s_num = max(0.0, min(100.0, _finite_float(s_raw, 0.0))) if isinstance(s_raw, (int, float)) else None
            weight = entry.get("weight")
            findings = entry.get("findings") if isinstance(entry.get("findings"), list) else []
        elif isinstance(entry, (int, float)):
            s_num = max(0.0, min(100.0, _finite_float(entry, 0.0)))
            weight = None
            findings = []
        else:
            s_num = None
            weight = None
            findings = []

        color = _score_color(s_num)
        pct_width = f"{s_num:.1f}%" if s_num is not None else "0%"
        score_lbl = f"{s_num:.0f}" if s_num is not None else "—"
        weight_lbl = f" ({_finite_float(weight, 0.0) * 100:.0f}%)" if isinstance(weight, (int, float)) else ""
        findings_html = ""
        if findings:
            li_items = "".join(f"<li>{esc(f)}</li>" for f in findings[:10])
            findings_html = f'<ul class="sf-findings">{li_items}</ul>'
        cat_rows_html.append(
            f'<div class="sf-cat">'
            f'  <div class="sf-cat-head"><span>{esc(SCORE_CATEGORY_LABELS.get(ck, ck))}{esc(weight_lbl)}</span>'
            f'  <span class="sf-mono" style="color:{color}">{esc(score_lbl)}</span></div>'
            f'  <div class="sf-bar"><div class="sf-bar-fill" style="width:{pct_width};background:{color}"></div></div>'
            f'  {findings_html}'
            f'</div>'
        )

    incidents = score_obj.get("incidents") if isinstance(score_obj.get("incidents"), list) else []
    if incidents:
        inc_rows = []
        for inc in incidents[:200]:
            if not isinstance(inc, dict):
                continue
            t_sec = _finite_float(inc.get("t"), 0.0) / 1000.0
            sev = str(inc.get("severity") or "info")
            sev_low = sev.lower()
            sev_cls = "sev-crit" if sev_low in ("critical", "high", "error") else ("sev-warn" if sev_low in ("warn", "warning", "medium") else "sev-info")
            inc_rows.append(
                f"<tr>"
                f'<td class="sf-mono">{t_sec:.2f}s</td>'
                f"<td>{esc(inc.get('kind'))}</td>"
                f'<td><span class="sf-pill {sev_cls}">{esc(sev)}</span></td>'
                f"<td>{esc(inc.get('detail'))}</td>"
                f"</tr>"
            )
        incidents_html = (
            '<table class="sf-table"><thead><tr>'
            "<th>Time</th><th>Type</th><th>Severity</th><th>Detail</th>"
            f"</tr></thead><tbody>{''.join(inc_rows)}</tbody></table>"
        )
    else:
        incidents_html = '<div class="sf-empty">No incidents flagged during this run.</div>'

    tips = score_obj.get("tips") if isinstance(score_obj.get("tips"), list) else []
    if tips:
        tips_html = '<ul class="sf-tips">' + "".join(f"<li>{esc(t)}</li>" for t in tips[:50]) + "</ul>"
    else:
        tips_html = '<div class="sf-empty">No coaching tips recorded.</div>'

    svg_chart = _build_svg_telemetry_chart(run.get("samples") if isinstance(run.get("samples"), dict) else {})
    safe_json = _json_for_script_tag(run)
    download_filename = re.sub(r"[^A-Za-z0-9_-]", "_", run_id)[:48] or "run"

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(name)} — SonicForge Qu Studio Report</title>
<style>
  :root {{ --bg:#0D1017; --panel:#13171F; --inset:#090B0F; --border:#222938; --text:#E8EDF5; --muted:#8E9BB0; --cyan:#22A7F0; }}
  * {{ box-sizing:border-box; }}
  body {{ margin:0; padding:24px; background:var(--bg); color:var(--text); font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif; line-height:1.45; }}
  .sf-wrap {{ max-width:980px; margin:0 auto; display:flex; flex-direction:column; gap:18px; }}
  .sf-header {{ background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:20px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:16px; }}
  .sf-title {{ margin:0 0 6px 0; font-size:22px; font-weight:700; }}
  .sf-meta {{ font-size:13px; color:var(--muted); }}
  .sf-score-box {{ display:flex; align-items:center; gap:14px; background:var(--inset); border:1px solid var(--border); border-radius:8px; padding:12px 18px; }}
  .sf-grade {{ font-size:34px; font-weight:800; line-height:1; }}
  .sf-score-num {{ font-size:14px; color:var(--muted); }}
  .sf-btn {{ background:#1B2433; color:var(--text); border:1px solid #2B364A; border-radius:6px; padding:9px 14px; font-size:13px; font-weight:600; cursor:pointer; }}
  .sf-btn:hover {{ border-color:var(--cyan); color:#fff; }}
  .sf-kpis {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:12px; }}
  .sf-kpi {{ background:var(--panel); border:1px solid var(--border); border-radius:8px; padding:14px; }}
  .sf-kpi-label {{ font-size:11px; text-transform:uppercase; letter-spacing:0.06em; color:var(--muted); }}
  .sf-kpi-val {{ margin-top:4px; font-size:20px; font-weight:700; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; }}
  .sf-panel {{ background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:18px; }}
  .sf-panel h2 {{ margin:0 0 14px 0; font-size:15px; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:#B8C4D8; }}
  .sf-cat-grid {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:14px; }}
  .sf-cat {{ background:var(--inset); border:1px solid var(--border); border-radius:8px; padding:12px; }}
  .sf-cat-head {{ display:flex; justify-content:space-between; font-size:13px; font-weight:600; margin-bottom:8px; }}
  .sf-bar {{ height:8px; background:#1B2230; border-radius:999px; overflow:hidden; }}
  .sf-bar-fill {{ height:100%; border-radius:999px; }}
  .sf-findings {{ margin:8px 0 0 16px; padding:0; font-size:12px; color:var(--muted); }}
  .sf-chart {{ width:100%; height:auto; display:block; }}
  .sf-legend {{ display:flex; flex-wrap:wrap; gap:14px; margin-top:10px; font-size:12px; color:var(--muted); }}
  .sf-legend-item {{ display:inline-flex; align-items:center; gap:6px; }}
  .sf-legend-item i {{ display:inline-block; width:10px; height:3px; border-radius:2px; }}
  .sf-table {{ width:100%; border-collapse:collapse; font-size:13px; }}
  .sf-table th, .sf-table td {{ text-align:left; padding:8px 10px; border-bottom:1px solid var(--border); vertical-align:top; }}
  .sf-table th {{ color:var(--muted); font-size:11px; text-transform:uppercase; letter-spacing:0.05em; }}
  .sf-pill {{ display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:600; text-transform:uppercase; }}
  .sev-crit {{ background:rgba(229,57,53,0.18); color:#FF8A80; border:1px solid rgba(229,57,53,0.4); }}
  .sev-warn {{ background:rgba(245,158,11,0.18); color:#FCD34D; border:1px solid rgba(245,158,11,0.4); }}
  .sev-info {{ background:rgba(34,167,240,0.16); color:#7DD3FC; border:1px solid rgba(34,167,240,0.35); }}
  .sf-tips {{ margin:0; padding-left:20px; font-size:13px; display:flex; flex-direction:column; gap:6px; }}
  .sf-empty {{ font-size:13px; color:var(--muted); padding:8px 0; }}
  .sf-mono {{ font-family:ui-monospace,SFMono-Regular,Menlo,monospace; }}
</style>
</head>
<body>
<div class="sf-wrap">
  <header class="sf-header">
    <div>
      <h1 class="sf-title">{esc(name)}</h1>
      <div class="sf-meta">Run ID: <span class="sf-mono">{esc(run_id)}</span> &middot; Mixer: {esc(mixer_model)} ({esc(mixer_mode)}) &middot; Duration: {duration_ms / 1000.0:.1f}s{f" &middot; {esc(started)}" if started else ""}</div>
    </div>
    <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
      <div class="sf-score-box">
        <div class="sf-grade" style="color:{grade_color}">{esc(grade)}</div>
        <div class="sf-score-num">Score<br><strong style="color:#E8EDF5;font-size:18px">{esc(overall_text)}</strong> / 100</div>
      </div>
      <button type="button" class="sf-btn" id="sf-download-json">Download JSON</button>
    </div>
  </header>

  <section class="sf-kpis">{kpis_html}</section>

  <section class="sf-panel">
    <h2>Scorecard Breakdown</h2>
    <div class="sf-cat-grid">{"".join(cat_rows_html)}</div>
  </section>

  <section class="sf-panel">
    <h2>Telemetry Time Series</h2>
    {svg_chart}
  </section>

  <section class="sf-panel">
    <h2>Incidents</h2>
    {incidents_html}
  </section>

  <section class="sf-panel">
    <h2>Coaching Tips</h2>
    {tips_html}
  </section>
</div>
<script type="application/json" id="sf-run-data">{safe_json}</script>
<script>
(function(){{
  var btn = document.getElementById("sf-download-json");
  var dataEl = document.getElementById("sf-run-data");
  if (!btn || !dataEl) return;
  btn.addEventListener("click", function(){{
    var parsed = JSON.parse(dataEl.textContent || "{{}}");
    var blob = new Blob([JSON.stringify(parsed, null, 2)], {{type: "application/json"}});
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "sonicforge_run_{download_filename}.json";
    document.body.appendChild(a);
    a.click();
    setTimeout(function(){{ URL.revokeObjectURL(url); a.remove(); }}, 500);
  }});
}})();
</script>
</body>
</html>
"""


class SonicForgeStore:
    """Thread-safe, atomic, stdlib-only local storage for libraries, telemetry, and coaching."""

    def __init__(self, data_dir: Optional[Union[str, Path]] = None):
        self.data_dir = resolve_data_dir(data_dir)
        self._lock = threading.RLock()
        self.lib_items_dir = self.data_dir / "library" / "items"
        self.lib_blobs_dir = self.data_dir / "library" / "blobs"
        self.lib_zones_dir = self.data_dir / "library" / "zones"
        self.tel_runs_dir = self.data_dir / "telemetry" / "runs"
        self.tel_shares_file = self.data_dir / "telemetry" / "shares.json"
        self.coach_profile_file = self.data_dir / "coaching" / "profile.json"
        self.coach_sessions_file = self.data_dir / "coaching" / "sessions.json"
        # Eagerly create only when an explicit data_dir is provided so test imports don't pollute HOME.
        if data_dir is not None and str(data_dir).strip():
            self.ensure_dirs()

    def ensure_dirs(self) -> None:
        for d in (
            self.lib_items_dir,
            self.lib_blobs_dir,
            self.lib_zones_dir,
            self.tel_runs_dir,
            self.coach_profile_file.parent,
        ):
            d.mkdir(parents=True, exist_ok=True)

    # ---------------- Data Info ----------------

    def get_info(self) -> Dict[str, Any]:
        with self._lock:
            self.ensure_dirs()
            lib_count = sum(1 for p in self.lib_items_dir.glob("*.json") if p.is_file())
            tel_count = sum(1 for p in self.tel_runs_dir.glob("*.json") if p.is_file())
            sessions = _read_json_file(self.coach_sessions_file, [])
            coach_count = len(sessions) if isinstance(sessions, list) else 0
            return {
                "ok": True,
                "dataDir": str(self.data_dir),
                "version": APP_VERSION,
                "limits": {
                    "blobBytes": MAX_BLOB_BYTES,
                    "jsonBytes": MAX_JSON_BYTES,
                },
                "counts": {
                    "library": lib_count,
                    "telemetry": tel_count,
                    "coaching": coach_count,
                },
            }

    # ---------------- Library Helpers ----------------

    def _lib_item_path(self, item_id: str) -> Path:
        _validate_id(item_id, "library id")
        return _safe_child(self.lib_items_dir, f"{item_id}.json")

    def _lib_blob_path(self, filename: str) -> Path:
        return _safe_child(self.lib_blobs_dir, filename)

    def _lib_zone_dir(self, item_id: str) -> Path:
        _validate_id(item_id, "library id")
        return _safe_child(self.lib_zones_dir, item_id)

    def _lib_zone_file_path(self, item_id: str, filename: str) -> Path:
        return _safe_child(self._lib_zone_dir(item_id), filename)

    def _public_zone(self, zone: Dict[str, Any]) -> Dict[str, Any]:
        return {k: v for k, v in zone.items() if not k.startswith("_")}

    def _public_item(self, item: Dict[str, Any]) -> Dict[str, Any]:
        pub = {k: v for k, v in item.items() if not k.startswith("_")}
        if "zones" in pub and isinstance(pub["zones"], list):
            pub["zones"] = [self._public_zone(z) for z in pub["zones"] if isinstance(z, dict)]
        return pub

    def _load_library_raw(self, item_id: str) -> Dict[str, Any]:
        path = self._lib_item_path(item_id)
        if not path.is_file():
            raise StoreError(404, f"Library item not found: {item_id}")
        data = _read_json_file(path)
        if not isinstance(data, dict):
            raise StoreError(500, "Corrupt library item metadata")
        return data

    # ---------------- Library CRUD ----------------

    def list_library(
        self,
        kind: Optional[str] = None,
        category: Optional[str] = None,
        q: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        kind_f = kind.strip().lower() if kind else ""
        cat_f = category.strip().lower() if category else ""
        q_f = q.strip().lower() if q else ""
        with self._lock:
            if not self.lib_items_dir.is_dir():
                return []
            items: List[Dict[str, Any]] = []
            for p in self.lib_items_dir.glob("*.json"):
                try:
                    raw = _read_json_file(p)
                except (OSError, json.JSONDecodeError):
                    continue
                if not isinstance(raw, dict):
                    continue
                if kind_f and str(raw.get("kind", "")).lower() != kind_f:
                    continue
                if cat_f and str(raw.get("category", "")).lower() != cat_f:
                    continue
                if q_f:
                    haystack = " ".join(
                        [
                            str(raw.get("name", "")),
                            str(raw.get("id", "")),
                            str(raw.get("kind", "")),
                            str(raw.get("category", "")),
                            " ".join(str(t) for t in (raw.get("tags") or [])),
                        ]
                    ).lower()
                    if q_f not in haystack:
                        continue
                items.append(self._public_item(raw))
            items.sort(key=lambda it: str(it.get("updatedAt") or it.get("createdAt") or ""), reverse=True)
            return items

    def get_library_item(self, item_id: str) -> Dict[str, Any]:
        with self._lock:
            return self._public_item(self._load_library_raw(item_id))

    def create_library_json(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        if not isinstance(payload, dict):
            raise StoreError(400, "JSON body must be an object")
        with self._lock:
            self.ensure_dirs()
            raw_id = payload.get("id")
            if raw_id is not None and str(raw_id).strip():
                item_id = _validate_id(str(raw_id).strip(), "library id")
                if self._lib_item_path(item_id).is_file():
                    raise StoreError(409, f"Library item already exists: {item_id}")
            else:
                item_id = f"lib_{uuid.uuid4().hex[:16]}"

            kind = str(payload.get("kind") or ("procedural" if payload.get("procedural") else "instrument")).strip().lower()
            if kind not in VALID_KINDS:
                raise StoreError(400, f"Invalid kind: {kind}")
            category = str(payload.get("category") or "other").strip().lower()
            if category not in VALID_CATEGORIES:
                raise StoreError(400, f"Invalid category: {category}")
            name = str(payload.get("name") or "").strip()
            if not name:
                raise StoreError(400, "Library item name is required")

            now = _utc_now_iso()
            meta: Dict[str, Any] = {
                "id": item_id,
                "kind": kind,
                "name": name[:160],
                "category": category,
                "tags": _sanitize_tags(payload.get("tags")),
                "mime": str(payload.get("mime") or ("application/json" if kind == "procedural" else "application/octet-stream")),
                "bytes": 0,
                "sha256": hashlib.sha256(b"").hexdigest(),
                "gainDb": _parse_float_header(str(payload.get("gainDb", 0.0)), "gainDb", 0.0),
                "zones": [],
                "createdAt": now,
                "updatedAt": now,
            }
            if payload.get("loop") is not None:
                meta["loop"] = _sanitize_loop(payload.get("loop"))
            if payload.get("rootNote") is not None:
                meta["rootNote"] = _parse_int_header(str(payload["rootNote"]), "rootNote", 0, 127, 60)
            if payload.get("procedural") is not None:
                if not isinstance(payload["procedural"], dict):
                    raise StoreError(400, "procedural must be an object")
                meta["procedural"] = payload["procedural"]
            for opt_key in ("durationSec", "sampleRate", "channels"):
                if payload.get(opt_key) is not None:
                    meta[opt_key] = payload[opt_key]

            _atomic_write_json(self._lib_item_path(item_id), meta)
            return self._public_item(meta)

    def create_library_blob(self, body: bytes, headers: Dict[str, str]) -> Dict[str, Any]:
        if not body:
            raise StoreError(400, "Audio upload body is empty")
        if len(body) > MAX_BLOB_BYTES:
            raise StoreError(413, f"Blob exceeds maximum size ({MAX_BLOB_BYTES} bytes)")

        raw_ct = _base_mime(headers.get("content-type", ""))
        if raw_ct and raw_ct not in AUDIO_ALLOWED_MIMES:
            raise StoreError(415, f"Unsupported media type: {raw_ct}")
        sniffed = _sniff_audio_mime(body)
        mime = sniffed if (not raw_ct or raw_ct == "application/octet-stream") and sniffed != "application/octet-stream" else (raw_ct or sniffed)
        ext = MIME_TO_EXT.get(mime, ".bin")

        name = urllib.parse.unquote(headers.get("x-sf-name", "")).strip() or "Untitled Sample"
        kind = headers.get("x-sf-kind", "sample").strip().lower() or "sample"
        if kind not in VALID_KINDS:
            raise StoreError(400, f"Invalid X-SF-Kind: {kind}")
        category = headers.get("x-sf-category", "other").strip().lower() or "other"
        if category not in VALID_CATEGORIES:
            raise StoreError(400, f"Invalid X-SF-Category: {category}")
        tags = _sanitize_tags(urllib.parse.unquote(headers.get("x-sf-tags", "")))
        gain_db = _parse_float_header(headers.get("x-sf-gain-db", ""), "X-SF-Gain-Db", 0.0)
        root_note_raw = headers.get("x-sf-root-note", "").strip()
        root_note = _parse_int_header(root_note_raw, "X-SF-Root-Note", 0, 127, 60) if root_note_raw else None

        sha = hashlib.sha256(body).hexdigest()
        wav_info = inspect_wav_bytes(body) if (mime in ("audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave") or sniffed == "audio/wav") else {}

        with self._lock:
            self.ensure_dirs()
            custom_id = headers.get("x-sf-id", "").strip()
            if custom_id:
                item_id = _validate_id(custom_id, "X-SF-Id")
                if self._lib_item_path(item_id).is_file():
                    raise StoreError(409, f"Library item already exists: {item_id}")
            else:
                item_id = f"lib_{uuid.uuid4().hex[:16]}"

            blob_filename = f"{item_id}{ext}"
            blob_path = self._lib_blob_path(blob_filename)
            _atomic_write_bytes(blob_path, body)

            now = _utc_now_iso()
            meta: Dict[str, Any] = {
                "id": item_id,
                "kind": kind,
                "name": name[:160],
                "category": category,
                "tags": tags,
                "mime": mime,
                "bytes": len(body),
                "sha256": sha,
                "gainDb": gain_db,
                "zones": [],
                "createdAt": now,
                "updatedAt": now,
                "_blobFile": blob_filename,
            }
            meta.update(wav_info)
            if root_note is not None:
                meta["rootNote"] = root_note
            _atomic_write_json(self._lib_item_path(item_id), meta)
            return self._public_item(meta)

    def patch_library_item(self, item_id: str, patch: Dict[str, Any]) -> Dict[str, Any]:
        if not isinstance(patch, dict):
            raise StoreError(400, "JSON body must be an object")
        with self._lock:
            meta = self._load_library_raw(item_id)
            if "name" in patch:
                name = str(patch["name"] or "").strip()
                if not name:
                    raise StoreError(400, "name cannot be empty")
                meta["name"] = name[:160]
            if "kind" in patch:
                kind = str(patch["kind"] or "").strip().lower()
                if kind not in VALID_KINDS:
                    raise StoreError(400, f"Invalid kind: {kind}")
                meta["kind"] = kind
            if "category" in patch:
                cat = str(patch["category"] or "").strip().lower()
                if cat not in VALID_CATEGORIES:
                    raise StoreError(400, f"Invalid category: {cat}")
                meta["category"] = cat
            if "tags" in patch:
                meta["tags"] = _sanitize_tags(patch["tags"])
            if "gainDb" in patch:
                meta["gainDb"] = _parse_float_header(str(patch["gainDb"]), "gainDb", 0.0)
            if "rootNote" in patch:
                if patch["rootNote"] is None:
                    meta.pop("rootNote", None)
                else:
                    meta["rootNote"] = _parse_int_header(str(patch["rootNote"]), "rootNote", 0, 127, 60)
            if "loop" in patch:
                if patch["loop"] is None:
                    meta.pop("loop", None)
                else:
                    meta["loop"] = _sanitize_loop(patch["loop"])
            if "procedural" in patch:
                if patch["procedural"] is None:
                    meta.pop("procedural", None)
                elif isinstance(patch["procedural"], dict):
                    meta["procedural"] = patch["procedural"]
                else:
                    raise StoreError(400, "procedural must be an object")
            if "zones" in patch:
                if not isinstance(patch["zones"], list):
                    raise StoreError(400, "zones must be a list")
                existing_by_id = {
                    z["id"]: z for z in (meta.get("zones") or []) if isinstance(z, dict) and "id" in z
                }
                new_zones: List[Dict[str, Any]] = []
                kept_ids = set()
                for entry in patch["zones"]:
                    if not isinstance(entry, dict) or "id" not in entry:
                        raise StoreError(400, "Each zone patch must be an object with id")
                    zid = _validate_id(str(entry["id"]), "zone id")
                    if zid not in existing_by_id:
                        raise StoreError(404, f"Zone not found: {zid}")
                    z = dict(existing_by_id[zid])
                    root_n = _parse_int_header(str(entry.get("rootNote", z.get("rootNote", 60))), "rootNote", 0, 127, 60)
                    lo_n = _parse_int_header(str(entry.get("noteLo", z.get("noteLo", root_n))), "noteLo", 0, 127, root_n)
                    hi_n = _parse_int_header(str(entry.get("noteHi", z.get("noteHi", root_n))), "noteHi", 0, 127, root_n)
                    if lo_n > hi_n:
                        raise StoreError(400, "zone noteLo must be <= noteHi")
                    z["rootNote"] = root_n
                    z["noteLo"] = lo_n
                    z["noteHi"] = hi_n
                    new_zones.append(z)
                    kept_ids.add(zid)
                for zid, old_z in existing_by_id.items():
                    if zid not in kept_ids and old_z.get("_file"):
                        try:
                            zp = self._lib_zone_file_path(item_id, str(old_z["_file"]))
                            if zp.is_file():
                                zp.unlink()
                        except (OSError, StoreError):
                            pass
                meta["zones"] = new_zones

            meta["updatedAt"] = _utc_now_iso()
            _atomic_write_json(self._lib_item_path(item_id), meta)
            return self._public_item(meta)

    def delete_library_item(self, item_id: str) -> Dict[str, Any]:
        with self._lock:
            meta = self._load_library_raw(item_id)
            blob_file = meta.get("_blobFile")
            if blob_file:
                try:
                    bp = self._lib_blob_path(str(blob_file))
                    if bp.is_file():
                        bp.unlink()
                except (OSError, StoreError):
                    pass
            zdir = self._lib_zone_dir(item_id)
            if zdir.is_dir():
                shutil.rmtree(str(zdir), ignore_errors=True)
            self._lib_item_path(item_id).unlink()
            return {"ok": True, "id": item_id}

    def get_library_blob_info(self, item_id: str) -> Tuple[Path, str, str, int]:
        """Returns (file_path, mime, sha256, byte_size)."""
        with self._lock:
            meta = self._load_library_raw(item_id)
            blob_file = meta.get("_blobFile")
            if not blob_file:
                raise StoreError(404, f"Library item has no binary blob: {item_id}")
            path = self._lib_blob_path(str(blob_file))
            if not path.is_file():
                raise StoreError(404, f"Blob file missing for item: {item_id}")
            size = path.stat().st_size
            mime = str(meta.get("mime") or EXT_TO_MIME.get(path.suffix.lower(), "application/octet-stream"))
            sha = str(meta.get("sha256") or "")
            return path, mime, sha, size

    def add_library_zone(self, item_id: str, body: bytes, headers: Dict[str, str]) -> Dict[str, Any]:
        if not body:
            raise StoreError(400, "Zone audio body is empty")
        if len(body) > MAX_BLOB_BYTES:
            raise StoreError(413, f"Zone blob exceeds maximum size ({MAX_BLOB_BYTES} bytes)")

        raw_ct = _base_mime(headers.get("content-type", ""))
        if raw_ct and raw_ct not in AUDIO_ALLOWED_MIMES:
            raise StoreError(415, f"Unsupported media type: {raw_ct}")
        sniffed = _sniff_audio_mime(body)
        mime = sniffed if (not raw_ct or raw_ct == "application/octet-stream") and sniffed != "application/octet-stream" else (raw_ct or sniffed)
        ext = MIME_TO_EXT.get(mime, ".bin")

        root_note = _parse_int_header(headers.get("x-sf-root-note", ""), "X-SF-Root-Note", 0, 127, 60)
        note_lo = _parse_int_header(headers.get("x-sf-note-lo", ""), "X-SF-Note-Lo", 0, 127, root_note)
        note_hi = _parse_int_header(headers.get("x-sf-note-hi", ""), "X-SF-Note-Hi", 0, 127, root_note)
        if note_lo > note_hi:
            raise StoreError(400, "X-SF-Note-Lo must be <= X-SF-Note-Hi")

        sha = hashlib.sha256(body).hexdigest()
        wav_info = inspect_wav_bytes(body) if (mime in ("audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave") or sniffed == "audio/wav") else {}

        with self._lock:
            meta = self._load_library_raw(item_id)
            zones = meta.get("zones") if isinstance(meta.get("zones"), list) else []
            custom_zid = headers.get("x-sf-zone-id", "").strip()
            if custom_zid:
                zone_id = _validate_id(custom_zid, "X-SF-Zone-Id")
                if any(isinstance(z, dict) and z.get("id") == zone_id for z in zones):
                    raise StoreError(409, f"Zone already exists: {zone_id}")
            else:
                zone_id = f"z_{uuid.uuid4().hex[:12]}"

            zone_filename = f"{zone_id}{ext}"
            zpath = self._lib_zone_file_path(item_id, zone_filename)
            _atomic_write_bytes(zpath, body)

            zone_entry: Dict[str, Any] = {
                "id": zone_id,
                "noteLo": note_lo,
                "noteHi": note_hi,
                "rootNote": root_note,
                "bytes": len(body),
                "mime": mime,
                "sha256": sha,
                "_file": zone_filename,
            }
            zone_entry.update(wav_info)
            zones.append(zone_entry)
            meta["zones"] = zones
            meta["updatedAt"] = _utc_now_iso()
            _atomic_write_json(self._lib_item_path(item_id), meta)
            return {
                "ok": True,
                "zone": self._public_zone(zone_entry),
                "item": self._public_item(meta),
            }

    def get_library_zone_blob_info(self, item_id: str, zone_id: str) -> Tuple[Path, str, str, int]:
        _validate_id(zone_id, "zone id")
        with self._lock:
            meta = self._load_library_raw(item_id)
            zones = meta.get("zones") if isinstance(meta.get("zones"), list) else []
            found = next((z for z in zones if isinstance(z, dict) and z.get("id") == zone_id), None)
            if not found or not found.get("_file"):
                raise StoreError(404, f"Zone not found: {zone_id}")
            path = self._lib_zone_file_path(item_id, str(found["_file"]))
            if not path.is_file():
                raise StoreError(404, f"Zone blob missing: {zone_id}")
            size = path.stat().st_size
            mime = str(found.get("mime") or EXT_TO_MIME.get(path.suffix.lower(), "application/octet-stream"))
            sha = str(found.get("sha256") or "")
            return path, mime, sha, size

    def delete_library_zone(self, item_id: str, zone_id: str) -> Dict[str, Any]:
        _validate_id(zone_id, "zone id")
        with self._lock:
            meta = self._load_library_raw(item_id)
            zones = meta.get("zones") if isinstance(meta.get("zones"), list) else []
            kept = []
            removed = None
            for z in zones:
                if isinstance(z, dict) and z.get("id") == zone_id:
                    removed = z
                else:
                    kept.append(z)
            if removed is None:
                raise StoreError(404, f"Zone not found: {zone_id}")
            if removed.get("_file"):
                try:
                    zp = self._lib_zone_file_path(item_id, str(removed["_file"]))
                    if zp.is_file():
                        zp.unlink()
                except (OSError, StoreError):
                    pass
            meta["zones"] = kept
            meta["updatedAt"] = _utc_now_iso()
            _atomic_write_json(self._lib_item_path(item_id), meta)
            return {"ok": True, "id": item_id, "zoneId": zone_id, "item": self._public_item(meta)}

    # ---------------- Library ZIP Export / Import ----------------

    def export_library_zip(self) -> bytes:
        with self._lock:
            self.ensure_dirs()
            buf = io.BytesIO()
            manifest_items: List[Dict[str, Any]] = []
            with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
                for p in sorted(self.lib_items_dir.glob("*.json")):
                    try:
                        raw = _read_json_file(p)
                    except (OSError, json.JSONDecodeError):
                        continue
                    if not isinstance(raw, dict) or "id" not in raw:
                        continue
                    item_id = str(raw["id"])
                    try:
                        _validate_id(item_id, "library id")
                    except StoreError:
                        continue
                    entry = self._public_item(raw)
                    blob_file = raw.get("_blobFile")
                    if blob_file:
                        try:
                            bp = self._lib_blob_path(str(blob_file))
                            if bp.is_file():
                                arc = f"blobs/{bp.name}"
                                zf.write(str(bp), arcname=arc)
                                entry["blobPath"] = arc
                        except (OSError, StoreError):
                            pass
                    zones_raw = raw.get("zones") if isinstance(raw.get("zones"), list) else []
                    zones_pub: List[Dict[str, Any]] = []
                    for zr in zones_raw:
                        if not isinstance(zr, dict):
                            continue
                        zpub = self._public_zone(zr)
                        zf_name = zr.get("_file")
                        if zf_name:
                            try:
                                zp = self._lib_zone_file_path(item_id, str(zf_name))
                                if zp.is_file():
                                    zarc = f"zones/{item_id}/{zp.name}"
                                    zf.write(str(zp), arcname=zarc)
                                    zpub["blobPath"] = zarc
                            except (OSError, StoreError):
                                pass
                        zones_pub.append(zpub)
                    entry["zones"] = zones_pub
                    manifest_items.append(entry)

                manifest = {
                    "schema": "sonicforge.library/1",
                    "version": APP_VERSION,
                    "exportedAt": _utc_now_iso(),
                    "items": manifest_items,
                }
                zf.writestr("manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8"))
            return buf.getvalue()

    def import_library_zip(self, zip_bytes: bytes, content_type: str = "") -> Dict[str, Any]:
        if not zip_bytes:
            raise StoreError(400, "ZIP upload body is empty")
        if len(zip_bytes) > MAX_BLOB_BYTES:
            raise StoreError(413, "ZIP archive exceeds maximum upload size")
        ct = _base_mime(content_type)
        if ct and ct not in ZIP_ALLOWED_MIMES:
            raise StoreError(415, f"Unsupported media type for ZIP import: {ct}")

        try:
            zf = zipfile.ZipFile(io.BytesIO(zip_bytes), mode="r")
        except zipfile.BadZipFile:
            raise StoreError(400, "Invalid ZIP archive")

        extracted: Dict[str, bytes] = {}
        with zf:
            infos = zf.infolist()
            if len(infos) > MAX_ZIP_ENTRIES:
                raise StoreError(413, f"ZIP archive has too many entries (max {MAX_ZIP_ENTRIES})")
            total_bytes = 0
            for info in infos:
                norm_name = _safe_zip_member(info.filename)
                mode = (info.external_attr >> 16) & 0o170000
                if stat.S_ISLNK(mode):
                    raise StoreError(400, "ZIP symlinks are not allowed")
                if info.is_dir():
                    continue
                if info.file_size > MAX_ZIP_ENTRY_BYTES:
                    raise StoreError(413, f"ZIP entry too large: {norm_name}")
                with zf.open(info, "r") as fh:
                    chunks: List[bytes] = []
                    entry_len = 0
                    while True:
                        chunk = fh.read(65536)
                        if not chunk:
                            break
                        entry_len += len(chunk)
                        total_bytes += len(chunk)
                        if entry_len > MAX_ZIP_ENTRY_BYTES or total_bytes > MAX_ZIP_EXTRACT_BYTES:
                            raise StoreError(413, "ZIP uncompressed size limit exceeded")
                        chunks.append(chunk)
                extracted[norm_name] = b"".join(chunks)

        if "manifest.json" not in extracted:
            raise StoreError(400, "ZIP archive is missing manifest.json")
        try:
            manifest = json.loads(extracted["manifest.json"].decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise StoreError(400, "manifest.json is not valid UTF-8 JSON")
        if not isinstance(manifest, dict) or not isinstance(manifest.get("items"), list):
            raise StoreError(400, "manifest.json must contain an items list")

        # Pre-validate every item before mutating store state.
        staged: List[Tuple[Dict[str, Any], Optional[Tuple[str, bytes]], List[Tuple[str, bytes]]]] = []
        for entry in manifest["items"]:
            if not isinstance(entry, dict):
                raise StoreError(400, "Each manifest item must be an object")
            item_id = _validate_id(str(entry.get("id") or ""), "library id")
            kind = str(entry.get("kind") or "sample").strip().lower()
            if kind not in VALID_KINDS:
                raise StoreError(400, f"Invalid kind in manifest: {kind}")
            category = str(entry.get("category") or "other").strip().lower()
            if category not in VALID_CATEGORIES:
                raise StoreError(400, f"Invalid category in manifest: {category}")
            name = str(entry.get("name") or "").strip()
            if not name:
                raise StoreError(400, f"Missing name for manifest item {item_id}")

            now = _utc_now_iso()
            mime = str(entry.get("mime") or "application/octet-stream")
            meta: Dict[str, Any] = {
                "id": item_id,
                "kind": kind,
                "name": name[:160],
                "category": category,
                "tags": _sanitize_tags(entry.get("tags")),
                "mime": mime,
                "bytes": 0,
                "sha256": hashlib.sha256(b"").hexdigest(),
                "gainDb": _parse_float_header(str(entry.get("gainDb", 0.0)), "gainDb", 0.0),
                "zones": [],
                "createdAt": str(entry.get("createdAt") or now),
                "updatedAt": now,
            }
            if entry.get("loop") is not None:
                meta["loop"] = _sanitize_loop(entry.get("loop"))
            if entry.get("rootNote") is not None:
                meta["rootNote"] = _parse_int_header(str(entry["rootNote"]), "rootNote", 0, 127, 60)
            if isinstance(entry.get("procedural"), dict):
                meta["procedural"] = entry["procedural"]
            for opt_k in ("durationSec", "sampleRate", "channels"):
                if entry.get(opt_k) is not None:
                    meta[opt_k] = entry[opt_k]

            blob_write: Optional[Tuple[str, bytes]] = None
            blob_path_rel = entry.get("blobPath")
            if blob_path_rel is not None:
                norm_bp = _safe_zip_member(str(blob_path_rel))
                if norm_bp not in extracted:
                    raise StoreError(400, f"Manifest references missing blob: {norm_bp}")
                bdata = extracted[norm_bp]
                ext = MIME_TO_EXT.get(_base_mime(mime), Path(norm_bp).suffix.lower() or ".bin")
                if not re.match(r"^\.[a-z0-9]{1,8}$", ext):
                    ext = ".bin"
                bname = f"{item_id}{ext}"
                meta["_blobFile"] = bname
                meta["bytes"] = len(bdata)
                meta["sha256"] = hashlib.sha256(bdata).hexdigest()
                if _base_mime(mime) in ("audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave") or _sniff_audio_mime(bdata) == "audio/wav":
                    meta.update(inspect_wav_bytes(bdata))
                blob_write = (bname, bdata)

            zone_writes: List[Tuple[str, bytes]] = []
            z_list = entry.get("zones") if isinstance(entry.get("zones"), list) else []
            for zentry in z_list:
                if not isinstance(zentry, dict):
                    raise StoreError(400, "Invalid zone entry in manifest")
                zid = _validate_id(str(zentry.get("id") or ""), "zone id")
                zmime = str(zentry.get("mime") or "audio/wav")
                zbp = zentry.get("blobPath")
                if zbp is None:
                    raise StoreError(400, f"Zone {zid} missing blobPath in manifest")
                norm_zp = _safe_zip_member(str(zbp))
                if norm_zp not in extracted:
                    raise StoreError(400, f"Manifest references missing zone blob: {norm_zp}")
                zdata = extracted[norm_zp]
                zext = MIME_TO_EXT.get(_base_mime(zmime), Path(norm_zp).suffix.lower() or ".bin")
                if not re.match(r"^\.[a-z0-9]{1,8}$", zext):
                    zext = ".bin"
                zfname = f"{zid}{zext}"
                root_n = _parse_int_header(str(zentry.get("rootNote", 60)), "rootNote", 0, 127, 60)
                lo_n = _parse_int_header(str(zentry.get("noteLo", root_n)), "noteLo", 0, 127, root_n)
                hi_n = _parse_int_header(str(zentry.get("noteHi", root_n)), "noteHi", 0, 127, root_n)
                if lo_n > hi_n:
                    raise StoreError(400, f"Zone {zid} has noteLo > noteHi")
                zmeta: Dict[str, Any] = {
                    "id": zid,
                    "noteLo": lo_n,
                    "noteHi": hi_n,
                    "rootNote": root_n,
                    "bytes": len(zdata),
                    "mime": zmime,
                    "sha256": hashlib.sha256(zdata).hexdigest(),
                    "_file": zfname,
                }
                if _base_mime(zmime) in ("audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave") or _sniff_audio_mime(zdata) == "audio/wav":
                    zmeta.update(inspect_wav_bytes(zdata))
                meta["zones"].append(zmeta)
                zone_writes.append((zfname, zdata))

            staged.append((meta, blob_write, zone_writes))

        with self._lock:
            self.ensure_dirs()
            imported_ids: List[str] = []
            for meta, blob_write, zone_writes in staged:
                item_id = meta["id"]
                if blob_write is not None:
                    _atomic_write_bytes(self._lib_blob_path(blob_write[0]), blob_write[1])
                for zfname, zdata in zone_writes:
                    _atomic_write_bytes(self._lib_zone_file_path(item_id, zfname), zdata)
                _atomic_write_json(self._lib_item_path(item_id), meta)
                imported_ids.append(item_id)
            return {"ok": True, "imported": len(imported_ids), "ids": imported_ids}

    # ---------------- Telemetry ----------------

    def _tel_run_path(self, run_id: str) -> Path:
        _validate_id(run_id, "telemetry id")
        return _safe_child(self.tel_runs_dir, f"{run_id}.json")

    def _load_shares(self) -> Dict[str, str]:
        data = _read_json_file(self.tel_shares_file, {})
        if not isinstance(data, dict):
            return {}
        return {str(k): str(v) for k, v in data.items() if TOKEN_RE.match(str(k)) and ID_RE.match(str(v))}

    def _save_shares(self, shares: Dict[str, str]) -> None:
        _atomic_write_json(self.tel_shares_file, shares)

    def _token_for_run(self, run_id: str, shares: Dict[str, str]) -> Optional[str]:
        for tok, rid in shares.items():
            if rid == run_id:
                return tok
        return None

    def _validate_telemetry_envelope(self, run: Any, allow_missing_id: bool = True) -> Tuple[str, Dict[str, Any]]:
        if not isinstance(run, dict):
            raise StoreError(400, "Telemetry run must be a JSON object")
        if run.get("schema") != "sonicforge.telemetry/1":
            raise StoreError(400, "Telemetry schema must be 'sonicforge.telemetry/1'")
        raw_id = run.get("id")
        if raw_id is not None and str(raw_id).strip():
            run_id = _validate_id(str(raw_id).strip(), "telemetry id")
        elif allow_missing_id:
            run_id = f"run_{uuid.uuid4().hex[:16]}"
        else:
            raise StoreError(400, "Telemetry id is required")
        cleaned = dict(run)
        cleaned["id"] = run_id
        if not cleaned.get("name"):
            cleaned["name"] = run_id
        return run_id, cleaned

    def _build_run_summary(self, run: Dict[str, Any], shares: Dict[str, str]) -> Dict[str, Any]:
        run_id = str(run.get("id", ""))
        score = run.get("score") if isinstance(run.get("score"), dict) else {}
        samples = run.get("samples") if isinstance(run.get("samples"), dict) else {}
        rows = samples.get("rows") if isinstance(samples.get("rows"), list) else []
        tok = self._token_for_run(run_id, shares)
        return {
            "id": run_id,
            "schema": str(run.get("schema", "sonicforge.telemetry/1")),
            "name": str(run.get("name") or run_id),
            "startedAt": run.get("startedAt"),
            "endedAt": run.get("endedAt"),
            "durationMs": run.get("durationMs"),
            "mixer": run.get("mixer") if isinstance(run.get("mixer"), dict) else {},
            "score": {
                "overall": score.get("overall"),
                "grade": score.get("grade"),
            },
            "summary": run.get("summary") if isinstance(run.get("summary"), dict) else {},
            "shareToken": tok,
            "shareUrl": f"/share/{tok}" if tok else None,
            "eventCount": len(run["events"]) if isinstance(run.get("events"), list) else 0,
            "sampleCount": len(rows),
            "savedAt": run.get("_savedAt") or run.get("endedAt") or run.get("startedAt"),
        }

    def save_telemetry(self, payload: Any, overwrite: bool = False) -> Dict[str, Any]:
        run_id, run = self._validate_telemetry_envelope(payload)
        with self._lock:
            self.ensure_dirs()
            path = self._tel_run_path(run_id)
            if path.is_file() and not overwrite:
                raise StoreError(409, f"Telemetry run already exists: {run_id}")
            run["_savedAt"] = _utc_now_iso()
            _atomic_write_json(path, run)
            shares = self._load_shares()
            return {"ok": True, "id": run_id, "summary": self._build_run_summary(run, shares)}

    def import_telemetry(self, payload: Any) -> Dict[str, Any]:
        if isinstance(payload, dict) and isinstance(payload.get("runs"), list):
            raw_runs = payload["runs"]
            if not raw_runs:
                raise StoreError(400, "runs list is empty")
        else:
            raw_runs = [payload]

        validated = [self._validate_telemetry_envelope(r) for r in raw_runs]
        with self._lock:
            self.ensure_dirs()
            shares = self._load_shares()
            summaries: List[Dict[str, Any]] = []
            for run_id, run in validated:
                run["_savedAt"] = _utc_now_iso()
                _atomic_write_json(self._tel_run_path(run_id), run)
                summaries.append(self._build_run_summary(run, shares))
            return {
                "ok": True,
                "imported": len(summaries),
                "id": summaries[0]["id"],
                "summary": summaries[0],
                "ids": [s["id"] for s in summaries],
            }

    def list_telemetry(self) -> List[Dict[str, Any]]:
        with self._lock:
            if not self.tel_runs_dir.is_dir():
                return []
            shares = self._load_shares()
            out: List[Dict[str, Any]] = []
            for p in self.tel_runs_dir.glob("*.json"):
                try:
                    raw = _read_json_file(p)
                except (OSError, json.JSONDecodeError):
                    continue
                if isinstance(raw, dict):
                    out.append(self._build_run_summary(raw, shares))
            out.sort(key=lambda s: str(s.get("savedAt") or s.get("startedAt") or ""), reverse=True)
            return out

    def _load_telemetry_raw(self, run_id: str) -> Dict[str, Any]:
        path = self._tel_run_path(run_id)
        if not path.is_file():
            raise StoreError(404, f"Telemetry run not found: {run_id}")
        raw = _read_json_file(path)
        if not isinstance(raw, dict):
            raise StoreError(500, "Corrupt telemetry run file")
        return raw

    def get_telemetry(self, run_id: str) -> Dict[str, Any]:
        with self._lock:
            raw = self._load_telemetry_raw(run_id)
            pub = {k: v for k, v in raw.items() if not k.startswith("_")}
            shares = self._load_shares()
            tok = self._token_for_run(run_id, shares)
            resp: Dict[str, Any] = {"ok": True, "run": pub}
            if tok:
                resp["shareToken"] = tok
                resp["shareUrl"] = f"/share/{tok}"
            return resp

    def delete_telemetry(self, run_id: str) -> Dict[str, Any]:
        with self._lock:
            path = self._tel_run_path(run_id)
            if not path.is_file():
                raise StoreError(404, f"Telemetry run not found: {run_id}")
            path.unlink()
            shares = self._load_shares()
            new_shares = {tok: rid for tok, rid in shares.items() if rid != run_id}
            if len(new_shares) != len(shares):
                self._save_shares(new_shares)
            return {"ok": True, "id": run_id}

    def export_telemetry(self, run_id: str, fmt: str = "json") -> Tuple[bytes, str, str]:
        """Returns (body_bytes, content_type, filename)."""
        fmt_low = (fmt or "json").strip().lower()
        with self._lock:
            raw = self._load_telemetry_raw(run_id)
        pub = {k: v for k, v in raw.items() if not k.startswith("_")}
        safe_fn = re.sub(r"[^A-Za-z0-9_-]", "_", run_id)[:48] or "run"

        if fmt_low == "json":
            return (
                json.dumps(pub, ensure_ascii=False, indent=2).encode("utf-8"),
                "application/json; charset=utf-8",
                f"sonicforge_run_{safe_fn}.json",
            )
        if fmt_low == "csv":
            sbuf = io.StringIO()
            writer = csv.writer(sbuf, lineterminator="\r\n")
            samples = pub.get("samples") if isinstance(pub.get("samples"), dict) else {}
            cols = samples.get("cols") if isinstance(samples.get("cols"), list) and samples.get("cols") else CSV_DEFAULT_COLS
            writer.writerow([_csv_safe_cell(c) for c in cols])
            rows = samples.get("rows") if isinstance(samples.get("rows"), list) else []
            for r in rows:
                if not isinstance(r, list):
                    continue
                padded = [r[i] if i < len(r) else "" for i in range(len(cols))]
                writer.writerow([_csv_safe_cell(v) for v in padded])
            return (
                sbuf.getvalue().encode("utf-8"),
                "text/csv; charset=utf-8",
                f"sonicforge_run_{safe_fn}.csv",
            )
        if fmt_low == "html":
            return (
                render_telemetry_share_html(pub).encode("utf-8"),
                "text/html; charset=utf-8",
                f"sonicforge_run_{safe_fn}.html",
            )
        raise StoreError(400, "Unsupported export format; expected json, csv, or html")

    def create_share_token(self, run_id: str) -> Dict[str, Any]:
        with self._lock:
            self._load_telemetry_raw(run_id)
            shares = self._load_shares()
            existing = self._token_for_run(run_id, shares)
            if existing:
                return {"ok": True, "token": existing, "url": f"/share/{existing}"}
            token = secrets.token_urlsafe(24)
            while token in shares:
                token = secrets.token_urlsafe(24)
            shares[token] = run_id
            self._save_shares(shares)
            return {"ok": True, "token": token, "url": f"/share/{token}"}

    def delete_share_token(self, run_id: str) -> Dict[str, Any]:
        with self._lock:
            self._load_telemetry_raw(run_id)
            shares = self._load_shares()
            new_shares = {tok: rid for tok, rid in shares.items() if rid != run_id}
            removed = len(shares) - len(new_shares)
            if removed:
                self._save_shares(new_shares)
            return {"ok": True, "revoked": removed}

    def render_share_report(self, token: str) -> str:
        _validate_token(token)
        with self._lock:
            shares = self._load_shares()
            run_id = shares.get(token)
            if not run_id:
                raise StoreError(404, "Share report not found")
            try:
                raw = self._load_telemetry_raw(run_id)
            except StoreError:
                raise StoreError(404, "Share report not found")
        pub = {k: v for k, v in raw.items() if not k.startswith("_")}
        return render_telemetry_share_html(pub)

    # ---------------- Coaching ----------------

    def get_coaching_profile(self) -> Dict[str, Any]:
        with self._lock:
            stored = _read_json_file(self.coach_profile_file, None)
            profile = dict(DEFAULT_COACHING_PROFILE)
            if isinstance(stored, dict):
                profile.update(stored)
            return profile

    def put_coaching_profile(self, payload: Any) -> Dict[str, Any]:
        if not isinstance(payload, dict):
            raise StoreError(400, "Coaching profile must be a JSON object")
        with self._lock:
            self.ensure_dirs()
            profile = self.get_coaching_profile()
            for num_key in ("xp", "level", "streak", "bestStreak"):
                if num_key in payload:
                    try:
                        val = int(payload[num_key])
                    except (TypeError, ValueError):
                        raise StoreError(400, f"{num_key} must be an integer")
                    if val < 0:
                        raise StoreError(400, f"{num_key} must be >= 0")
                    profile[num_key] = val
            if "lastPracticeDate" in payload:
                lpd = payload["lastPracticeDate"]
                profile["lastPracticeDate"] = str(lpd)[:40] if lpd is not None else None
            for dict_key in ("mastery", "missCounts", "settings"):
                if dict_key in payload:
                    if not isinstance(payload[dict_key], dict):
                        raise StoreError(400, f"{dict_key} must be an object")
                    profile[dict_key] = payload[dict_key]
            profile["updatedAt"] = _utc_now_iso()
            _atomic_write_json(self.coach_profile_file, profile)
            return profile

    def list_coaching_sessions(self, limit: Optional[int] = None) -> List[Dict[str, Any]]:
        with self._lock:
            sessions = _read_json_file(self.coach_sessions_file, [])
            if not isinstance(sessions, list):
                return []
            if limit is not None and limit >= 0:
                return sessions[:limit]
            return sessions

    def add_coaching_session(self, payload: Any) -> Dict[str, Any]:
        if not isinstance(payload, dict):
            raise StoreError(400, "Coaching session must be a JSON object")
        session = dict(payload)
        raw_id = session.get("id")
        if raw_id is not None and str(raw_id).strip():
            session["id"] = _validate_id(str(raw_id).strip(), "session id")
        else:
            session["id"] = f"cs_{uuid.uuid4().hex[:16]}"
        if not session.get("createdAt"):
            session["createdAt"] = _utc_now_iso()
        with self._lock:
            self.ensure_dirs()
            sessions = _read_json_file(self.coach_sessions_file, [])
            if not isinstance(sessions, list):
                sessions = []
            sessions.insert(0, session)
            sessions = sessions[:MAX_COACHING_SESSIONS]
            _atomic_write_json(self.coach_sessions_file, sessions)
            return session
