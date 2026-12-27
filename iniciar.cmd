@echo off
cd /d "%~dp0"
set "explorer_url=http://127.0.0.1:18746/"
curl.exe -fsS "%explorer_url%" 2>nul | findstr /C:"Azur Lane Explorer" >nul
if errorlevel 1 start "" /b ".venv\Scripts\pythonw.exe" server.py
for /L %%i in (1,1,20) do (
 curl.exe -fsS "%explorer_url%" >nul 2>nul && goto open
 timeout /t 1 /nobreak >nul
)
echo No se pudo iniciar Azur Lane Explorer.
pause
exit /b 1
:open
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
 start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app=%explorer_url%
) else (
 start "" "%explorer_url%"
)
