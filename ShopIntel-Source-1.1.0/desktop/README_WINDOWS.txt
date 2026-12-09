SHOPINTEL 1.1.0 FOR WINDOWS - PORTABLE DESKTOP APPLICATION

1. Right-click the downloaded ZIP and choose Extract All.
2. Open the extracted ShopIntel-Windows-x64 folder.
3. Double-click ShopIntel.exe. Keep the app and runtime folders beside it.
4. Allow a few seconds for the local database to initialize on first launch.
5. Close the application window to stop its local server.

Requires Windows 10/11, 64-bit x64, and Microsoft Edge WebView2 Runtime.
Python, Node.js and a separate database installation are NOT required.
WebView2 is normally already installed. If the app reports it is missing,
install Microsoft's Evergreen x64 runtime from the official page:
https://developer.microsoft.com/microsoft-edge/webview2/

SIGN IN
Admin portal: username admin / password admin
Customer: demo@shopintel.test / DemoShop123!
Academic demo only. Payments are simulated and seeded customer data is fictional.

YOUR DATA
The database, uploaded pictures, exported reports and logs are stored in:
%LOCALAPPDATA%\ShopIntel
The application can be moved or replaced without resetting that data.
Close the app and copy this entire data folder to make a backup.
Keep jwt-secret.txt with the backup. Do not share your data folder.
The program starts a server on a randomly assigned loopback-only port.
It does not open a public network listener or install a Windows service.
Sign in again after restarting the app.

TROUBLESHOOTING
Keep all extracted files together; do not run the EXE from inside the ZIP.
If already running, switch to its existing window.
If startup fails, inspect %LOCALAPPDATA%\ShopIntel\desktop.log.
Run diagnostics.cmd checks backend startup and login using temporary demo data.
Its detailed results are saved to %LOCALAPPDATA%\ShopIntel-diagnostics.log.
This build is unsigned. No publisher certificate or Windows certification is claimed.

VERIFICATION
The launcher was cross-compiled to a Windows x64 PE executable on Linux.
37 backend tests passed. Desktop-server startup, protected shutdown, and
database persistence across restart were checked on Linux.
The Windows executable and WebView2 interface have not been run on a Windows PC.
See VERIFICATION.md for browser workflow and accessibility checks.
See CHANGELOG.md for the interface improvements and fixes in this release.

DEVELOPER FILES AND LICENSES
The app folder includes the backend source and compiled frontend.
The developer folder contains the launcher source, packaging code and tests.
DEPENDENCIES.txt records the exact bundled Python package versions.
Python's license is runtime\LICENSE.txt. Python package licenses remain in
runtime\Lib\site-packages\*.dist-info. Launcher dependency notices are in
developer\THIRD_PARTY_NOTICES.txt. Product photo attribution is IMAGE_SOURCES.md.
The full React source is in the separately supplied ShopIntel Application ZIP.
To rebuild only the launcher, install Go 1.24.2 or newer from https://go.dev/dl/,
close ShopIntel and run developer\Rebuild launcher.cmd (internet needed).
