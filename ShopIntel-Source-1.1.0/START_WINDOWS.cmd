@echo off
setlocal
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (
  echo Run SETUP_WINDOWS.cmd first.
  pause
  exit /b 1
)
if not exist frontend\dist\index.html (
  echo Run SETUP_WINDOWS.cmd to build the frontend first.
  pause
  exit /b 1
)
echo Open http://127.0.0.1:8002 after application startup completes.
echo Keep this window open. Press Ctrl+C to stop.
cd backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8002
if errorlevel 1 pause
