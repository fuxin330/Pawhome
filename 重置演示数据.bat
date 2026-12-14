@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Please close the server window first, then press any key to reset demo data.
pause >nul
set "NODE=node"
if exist "%~dp0runtime\node.exe" set "NODE=%~dp0runtime\node.exe"
"%NODE%" reset-demo.js
pause
