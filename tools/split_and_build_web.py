#!/usr/bin/env python3
"""Deterministically split and rebuild the flat Vite/Rolldown frontend bundle."""
from __future__ import annotations

import hashlib
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUNDLE = ROOT / "SonicForge Qu Studio.app" / "Contents" / "Resources" / "web" / "assets" / "index-wRauabzg.js"
SRC_DIR = ROOT / "src_web"

# (filename, start_line_1_indexed, end_line_1_indexed_inclusive)
# Optional v2.2 chunks (19_..36_) use (0, 0) and are skipped when missing unless --strict is passed.
CHUNKS = [
    ("00_vendor_react_lucide.js", 1, 12031),
    ("01_quProtocol.js", 12032, 12966),
    ("02_mixerState.js", 12967, 13503),
    ("03_txCoalescer.js", 13504, 13635),
    ("19_sfRegistry.js", 0, 0),
    ("04_acoustics.js", 13636, 13702),
    ("20_acousticsMaterials.js", 0, 0),
    ("21_acousticsRoom.js", 0, 0),
    ("22_acousticsTransducers.js", 0, 0),
    ("23_acousticsField.js", 0, 0),
    ("24_dspPrimitives.js", 0, 0),
    ("25_sourceSynth.js", 0, 0),
    ("05_webAudioEngine.js", 13703, 13842),
    ("06_vendor_jsx_runtime.js", 13843, 13879),
    ("07_MixerLinkVerify.js", 13880, 14456),
    ("08_IoPatchEditor.js", 14457, 14897),
    ("09_SuperStrip.js", 14898, 15727),
    ("10_FaderDeck.js", 15728, 16006),
    ("11_CommandInspector.js", 16007, 16143),
    ("12_DualDeskSimulator.js", 16144, 16672),
    ("13_vendor_three.js", 16673, 49422),
    ("14_Venue3D.js", 49423, 50078),
    ("15_ProtocolDiagnostics.js", 50079, 50430),
    ("16_QuNetModal.js", 50431, 50658),
    ("17_downloadArtifact.js", 50659, 50730),
    ("28_libraryStore.js", 0, 0),
    ("29_LibraryPanel.js", 0, 0),
    ("30_telemetryRecorder.js", 0, 0),
    ("31_scorecard.js", 0, 0),
    ("32_ScorecardPanel.js", 0, 0),
    ("33_coachCurriculum.js", 0, 0),
    ("34_coachAudio.js", 0, 0),
    ("35_CoachPanel.js", 0, 0),
    ("36_AcousticDesigner.js", 0, 0),
    ("37_showTemplates.js", 0, 0),
    ("39_proceduralShowGen.js", 0, 0),
    ("38_ShowPanel.js", 0, 0),
    ("18_App_main.js", 50731, 51958),
]

OPTIONAL_CHUNKS = frozenset(name for name, start, end in CHUNKS if start == 0 and end == 0)


def split_bundle() -> None:
    raw = BUNDLE.read_bytes()
    lines = raw.splitlines(keepends=True)
    if len(lines) != 51958:
        raise RuntimeError(f"Expected 51958 lines in bundle, got {len(lines)}")
    SRC_DIR.mkdir(parents=True, exist_ok=True)
    for name, start, end in CHUNKS:
        if name in OPTIONAL_CHUNKS:
            continue
        chunk_bytes = b"".join(lines[start - 1 : end])
        (SRC_DIR / name).write_bytes(chunk_bytes)
        first_line = chunk_bytes.split(b"\n", 1)[0].decode("utf-8", errors="replace")
        print(f"  wrote {name:28s} lines {start:5d}..{end:5d} ({len(chunk_bytes):7d} B) | {first_line[:60]}")
    print(f"Split complete. Original SHA256: {hashlib.sha256(raw).hexdigest()}")


def build_bundle(strict: bool = False) -> None:
    parts = []
    missing_optional = []
    included = 0
    for name, _, _ in CHUNKS:
        p = SRC_DIR / name
        if not p.is_file():
            if name in OPTIONAL_CHUNKS:
                missing_optional.append(name)
                if strict:
                    continue
                print(f"  skip optional chunk: {name}")
                continue
            sys.stderr.write(f"Missing required chunk: {p}\n")
            sys.exit(1)
        data = p.read_bytes()
        if parts and not parts[-1].endswith(b"\n"):
            parts.append(b"\n")
        parts.append(data)
        included += 1

    if strict and missing_optional:
        sys.stderr.write(f"Strict mode: missing optional chunk(s): {', '.join(missing_optional)}\n")
        sys.exit(1)

    combined = b"".join(parts)
    proc = subprocess.run(
        ["node", "--input-type=module", "--check"],
        input=combined,
        capture_output=True,
    )
    if proc.returncode != 0:
        sys.stderr.write(proc.stderr.decode("utf-8", errors="replace"))
        sys.exit(proc.returncode)

    BUNDLE.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = BUNDLE.with_name(f"{BUNDLE.name}.{os.getpid()}.tmp")
    try:
        tmp_path.write_bytes(combined)
        os.replace(tmp_path, BUNDLE)
    except Exception:
        try:
            if tmp_path.exists():
                tmp_path.unlink()
        except OSError:
            pass
        raise

    print(
        f"Built {BUNDLE} ({len(combined)} B, {included} chunks, {len(missing_optional)} skipped) "
        f"SHA256: {hashlib.sha256(combined).hexdigest()}"
    )
    print("node --input-type=module --check: SYNTAX_OK")


def main() -> None:
    args = sys.argv[1:]
    strict = False
    positional = []
    for arg in args:
        if arg == "--strict":
            strict = True
        elif arg in ("-h", "--help"):
            print(f"Usage: {sys.argv[0]} [split|build] [--strict]")
            return
        else:
            positional.append(arg)
    cmd = positional[0] if positional else "build"
    if len(positional) > 1:
        raise SystemExit(f"Usage: {sys.argv[0]} [split|build] [--strict]")
    if cmd == "split":
        split_bundle()
    elif cmd == "build":
        build_bundle(strict=strict)
    else:
        raise SystemExit(f"Usage: {sys.argv[0]} [split|build] [--strict]")


if __name__ == "__main__":
    main()
