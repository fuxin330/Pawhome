@echo off
chcp 65001 >nul
cd /d "%~dp0"

set "NODE=node"
if exist "%~dp0runtime\node.exe" set "NODE=%~dp0runtime\node.exe"

if "%NODE%"=="node" (
  where node >nul 2>nul
  if errorlevel 1 (
    echo.
    echo [ERROR] Node.js not found.
    echo Use the portable package with runtime\node.exe, or install Node.js 22.5+.
    echo.
    pause
    exit /b 1
  )
)

echo.
echo  Paw Home - starting...
echo  Browser: http://127.0.0.1:4318
echo  Keep this window open. Press Ctrl+C to stop.
echo.
"%NODE%" server.js
pause
