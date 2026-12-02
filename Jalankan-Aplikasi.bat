@echo off
title SIJARING PDAM - WebGIS Inventaris Pipa dan Aksesoris
cd /d "%~dp0"
echo Menyalakan Server SIJARING PDAM pada http://localhost:3000 ...
start "" "http://localhost:3000"
node server/index.js
pause
