#!/usr/bin/env python3
"""Convenience launcher for SonicForge Qu Studio (delegates to bundled .app Resources)."""
import runpy
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TARGET = HERE / "SonicForge Qu Studio.app" / "Contents" / "Resources" / "sonicforge_qu_desktop.py"
if not TARGET.is_file():
    sys.stderr.write(f"Error: Could not find bundled server at {TARGET}\n")
    sys.exit(1)

sys.argv[0] = str(TARGET)
runpy.run_path(str(TARGET), run_name="__main__")
