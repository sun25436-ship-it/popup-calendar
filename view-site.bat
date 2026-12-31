@echo off
rem Build the site and open it in the browser (double-click this file).
rem Do NOT open dist\index.html directly: menu links need a web server.
cd /d "%~dp0"
if not exist node_modules call npm install
call npm run view
pause
