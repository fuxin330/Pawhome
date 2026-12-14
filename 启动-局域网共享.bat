@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo  LAN mode: other devices on the SAME Wi-Fi/LAN can open this app.
echo  This PC's IPv4:
ipconfig | findstr /i "IPv4"
echo.
echo  On the other device open: http://YOUR_IP:4318
echo  Allow Node.js in Windows Firewall if prompted.
echo.
set "NODE=node"
if exist "%~dp0runtime\node.exe" set "NODE=%~dp0runtime\node.exe"
set "PORT=4318"
set "HOST=0.0.0.0"
"%NODE%" server.js
pause
