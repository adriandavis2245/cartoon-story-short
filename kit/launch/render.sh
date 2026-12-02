#!/usr/bin/env bash
# render.sh - run to build the whole video on this computer (GPU). Free: uses no Claude usage.
cd "$(dirname "$0")"
PY=python3; command -v python3 >/dev/null || PY=python
"$PY" tools/build_all.py "$@"
echo; echo "When it says BUILD DONE, go back to Claude and type: render done"
