@echo off
rem Excel (data\CharacterAttributeSet.xlsx) -> js\data\attributes.js
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0sync-attributes.ps1" %*
echo.
pause
