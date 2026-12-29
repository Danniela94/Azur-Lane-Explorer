@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
 echo Primero instala las dependencias siguiendo el README.
 pause
 exit /b 1
)
".venv\Scripts\python.exe" server.py --launch
if errorlevel 1 (
 echo No se pudo abrir el programa. Revisa el mensaje anterior y el README.
 pause
 exit /b 1
)
