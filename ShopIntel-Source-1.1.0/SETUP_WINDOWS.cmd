@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (
  echo Install Python 3.11 or newer, then run this file again.
  pause
  exit /b 1
)
where npm >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 20.19 or newer, then run this file again.
  pause
  exit /b 1
)
if not exist .venv\Scripts\python.exe py -3 -m venv .venv
if errorlevel 1 goto failed
set DISABLE_SQLALCHEMY_CEXT=1
.venv\Scripts\python.exe -m pip install --force-reinstall --no-deps --no-binary=SQLAlchemy "SQLAlchemy>=2.0,<3"
if errorlevel 1 goto failed
set DISABLE_SQLALCHEMY_CEXT=
.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
if errorlevel 1 goto failed
if not exist .env copy .env.example .env >nul
pushd frontend
call npm ci
if errorlevel 1 (
  popd
  goto failed
)
call npm run build
if errorlevel 1 (
  popd
  goto failed
)
popd
echo.
echo ShopIntel is ready. Run START_WINDOWS.cmd.
echo Local demo admin login: admin / admin
pause
exit /b 0
:failed
echo Setup stopped. Review the error above and README troubleshooting notes.
pause
exit /b 1
