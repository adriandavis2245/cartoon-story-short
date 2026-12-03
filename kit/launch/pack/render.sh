#!/usr/bin/env bash
# render.sh - builds this cartoon on your own computer (GPU). Free: uses no Claude usage.
cd "$(dirname "$0")"
PY=python3; command -v python3 >/dev/null || PY=python
command -v "$PY" >/dev/null || { echo "Python 3 is needed first: https://www.python.org/downloads/"; exit 1; }
"$PY" start_build.py "$@"
echo; echo "The video is in the out folder. Tell Claude \"render done\" if you want it checked."
