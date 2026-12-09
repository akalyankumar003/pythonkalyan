@echo off
setlocal
cd /d "%~dp0launcher"
where go.exe >nul 2>&1
if errorlevel 1 (
  echo Install Go 1.24.2 or newer from https://go.dev/dl/ first.
  pause
  exit /b 1
)
set GOOS=windows
set GOARCH=amd64
set CGO_ENABLED=0
go build -buildvcs=false -trimpath -ldflags="-H windowsgui -s -w" -o "..\..\ShopIntel.exe" .
if errorlevel 1 (
  echo Build failed. Close ShopIntel before rebuilding.
) else (
  echo ShopIntel.exe rebuilt successfully.
)
pause
