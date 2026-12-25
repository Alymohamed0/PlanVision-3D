@echo off
setlocal
cd /d "%~dp0"
set "PV_PROJECT=%~dp0project"
set "PYTHONDONTWRITEBYTECODE=1"
if not exist ".venv\Scripts\python.exe" (
    echo Creating the local Python environment...
    where py >nul 2>nul
    if errorlevel 1 (
        python -m venv .venv
    ) else (
        py -m venv .venv
    )
    if errorlevel 1 goto error
)
set "PV_PY=.venv\Scripts\python.exe"
if not exist ".venv\planvision-dependencies.ok" (
    echo Installing PlanVision dependencies. This happens once and requires internet...
    "%PV_PY%" -m pip --disable-pip-version-check install -r "%PV_PROJECT%\requirements.txt"
    if errorlevel 1 goto error
    type nul > ".venv\planvision-dependencies.ok"
    attrib +h ".venv"
)
if /I "%~1"=="notebook" (
    "%PV_PY%" -m notebook PlanVision.ipynb
    if errorlevel 1 goto error
    exit /b 0
)
if not exist "%PV_PROJECT%\dist\index.html" (
    echo Building the website. Node.js and npm are needed to rebuild the web bundle.
    pushd "%PV_PROJECT%"
    call npm ci --no-audit --no-fund
    if errorlevel 1 goto error
    call npm run build
    if errorlevel 1 goto error
    popd
)
"%PV_PY%" app.py
if errorlevel 1 goto error
exit /b 0

:error
echo.
echo PlanVision could not start. See the error above.
pause
exit /b 1
