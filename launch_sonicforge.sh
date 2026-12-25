#!/usr/bin/env bash
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
python3 "$DIR/SonicForge Qu Studio.app/Contents/Resources/sonicforge_qu_desktop.py" --port 3000
