@echo off
cd /d "%~dp0"
title ফরিদপুর বোর্ড
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 26 LTS ba tar notun version install korte hobe: https://nodejs.org/
  pause
  exit /b 1
)
if not exist node_modules\express\package.json (
  echo Prothom bar proyojonio package install hocche...
  call npm install
  if errorlevel 1 (
    echo Package install hoyni. Internet connection check kore abar chalao.
    pause
    exit /b 1
  )
)
echo Game server shuru hocche. Browser e http://localhost:3000 kholo.
start "" http://localhost:3000
call npm start
pause
