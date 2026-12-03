@echo off
rem RENDER.bat - builds this cartoon on your own PC (GPU). Free: uses no Claude usage.
cd /d "%~dp0"
set PY=
python --version >nul 2>nul && set PY=python
if not defined PY py -3 --version >nul 2>nul && set PY=py -3
if not defined PY (
  echo Python 3 is needed first. Get it free at https://www.python.org/downloads/
  echo During install tick "Add python.exe to PATH", then double-click RENDER.bat again.
  pause
  exit /b 1
)
%PY% start_build.py %*
echo.
echo The video is in the out folder. Tell Claude "render done" if you want it checked.
pause
