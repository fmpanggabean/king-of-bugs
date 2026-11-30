@echo off
rem Starts the King of Bugs relay server. It prints the host URL and the phone URLs.
cd /d "%~dp0prototypes\king-of-bugs"
echo.
echo  Open the "host" URL on this laptop and one "Phones open" URL on each phone (same Wi-Fi).
echo  Press Ctrl+C to stop the server.
echo.
node server.js
echo.
echo Server stopped. If you saw EADDRINUSE, a server is already running on port 3000.
pause
