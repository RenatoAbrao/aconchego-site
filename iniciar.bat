@echo off
title Loja de Pijamas
cd /d "%~dp0"
echo Iniciando a loja...
start "" http://localhost:3000
node server.js
pause
