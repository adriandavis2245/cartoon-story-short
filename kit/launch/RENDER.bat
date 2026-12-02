@echo off
rem RENDER.bat - double-click to build the whole video on this PC (GPU). Free: uses no Claude usage.
cd /d "%~dp0"
title Cartoon render - leave this window open
where python >nul 2>nul && (python tools\build_all.py %*) || (py -3 tools\build_all.py %*)
echo.
echo When it says BUILD DONE, go back to Claude and type: render done
pause
