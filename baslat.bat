@echo off
cd /d "%~dp0"
title Ses Botu
if not exist node_modules (
  echo Paketler kuruluyor, lutfen bekle...
  call npm install
)
node index.js
echo.
echo Bot kapandi. Kapatmak icin bir tusa bas.
pause
