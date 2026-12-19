@echo off
setlocal
title ANOVEX Launcher

set "ROOT_DIR=%~dp0"
if "%ROOT_DIR:~-1%"=="\" set "ROOT_DIR=%ROOT_DIR:~0,-1%"

echo ==================================================
echo   ANOVEX - Network Anomaly Intelligence Platform
echo ==================================================
echo.

echo [1/3] Starting ANOVEX Backend (http://127.0.0.1:8001)...
start "ANOVEX Backend" cmd /k "cd /d "%ROOT_DIR%\backend" && set "PYTHONPATH=%ROOT_DIR%" && ".\.venv\Scripts\python.exe" -m uvicorn sentinel.api.app:app --host 127.0.0.1 --port 8001"

echo [2/3] Starting ANOVEX Frontend (http://127.0.0.1:5173)...
start "ANOVEX Frontend" cmd /k "cd /d "%ROOT_DIR%\frontend" && npm run dev -- --host 127.0.0.1 --port 5173"

echo [3/3] Waiting for backend health check...
set /a TRIES=0
:wait_backend
set /a TRIES+=1
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:8001/health' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if %ERRORLEVEL%==0 goto open_browser
if %TRIES% GEQ 20 (
  echo Warning: Backend did not respond yet on port 8001. Check the "ANOVEX Backend" window.
  goto open_browser
)
timeout /t 1 /nobreak > nul
goto wait_backend

:open_browser
echo.
echo ANOVEX is ready!
echo   Frontend : http://127.0.0.1:5173
echo   Backend  : http://127.0.0.1:8001/docs
echo.
start http://127.0.0.1:5173
timeout /t 2 /nobreak > nul
endlocal
