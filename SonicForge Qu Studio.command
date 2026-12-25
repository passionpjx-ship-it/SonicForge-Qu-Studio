#!/bin/bash
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
DIR="$(cd "$(dirname "$0")" && pwd)"
SERVER_PY="$DIR/SonicForge Qu Studio.app/Contents/Resources/sonicforge_qu_desktop.py"

find_python3() {
  for cand in     /opt/homebrew/bin/python3     /usr/local/bin/python3     /Library/Frameworks/Python.framework/Versions/Current/bin/python3     /Library/Frameworks/Python.framework/Versions/3.13/bin/python3     /Library/Frameworks/Python.framework/Versions/3.12/bin/python3     /Library/Frameworks/Python.framework/Versions/3.11/bin/python3     /Library/Frameworks/Python.framework/Versions/3.10/bin/python3     /Library/Frameworks/Python.framework/Versions/3.9/bin/python3     "$(command -v python3 2>/dev/null)"     /usr/bin/python3
  do
    if [ -n "$cand" ] && [ -x "$cand" ]; then
      if "$cand" -c "import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)" >/dev/null 2>&1; then
        echo "$cand"
        return 0
      fi
    fi
  done
  return 1
}

PY_BIN="$(find_python3 || true)"
if [ -z "$PY_BIN" ]; then
  echo "ERROR: Working Python 3.8+ not found."
  echo "Install Python 3 from https://www.python.org/downloads/ or run: xcode-select --install"
  read -r -p "Press Enter to close..."
  exit 1
fi

echo "Using Python: $PY_BIN ($("$PY_BIN" --version 2>&1))"
echo "Starting SonicForge Qu Studio..."
"$PY_BIN" "$SERVER_PY" --port 3000
STATUS=$?
if [ $STATUS -ne 0 ]; then
  echo ""
  echo "SonicForge Qu Studio exited with error code $STATUS."
  read -r -p "Press Enter to close..."
fi
