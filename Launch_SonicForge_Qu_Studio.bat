@echo off
cd /d "%~dp0"
echo Starting SonicForge Qu Studio...
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 "SonicForge Qu Studio.app\Contents\Resources\sonicforge_qu_desktop.py" --port 3000
) else (
  python "SonicForge Qu Studio.app\Contents\Resources\sonicforge_qu_desktop.py" --port 3000
)
pause
