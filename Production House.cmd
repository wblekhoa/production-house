@echo off
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)" 2>nul
if errorlevel 1 (
  echo Production House requires Node.js 22+. https://nodejs.org/
  pause
  exit /b 1
)
node tooling\production-house\open.mjs
if errorlevel 1 pause
