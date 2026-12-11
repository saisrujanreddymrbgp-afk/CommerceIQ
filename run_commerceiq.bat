@echo off
title CommerceIQ - Full-Stack Launcher
echo ==================================================
echo   CommerceIQ - Customer Intelligence Platform
echo ==================================================
echo.

set "ROOT_DIR=%~dp0"
set "PY_EXE=C:\Users\DELL\AppData\Local\Python\bin\python.exe"
if not exist "%PY_EXE%" set "PY_EXE=python"

echo [1/2] Starting FastAPI Backend on http://127.0.0.1:8000 ...
start "CommerceIQ Backend (FastAPI)" cmd /k "cd /d "%ROOT_DIR%backend" && "%PY_EXE%" -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload"

timeout /t 3 /nobreak >nul

echo [2/2] Starting React + TypeScript Frontend on http://localhost:5173 ...
start "CommerceIQ Frontend (Vite)" cmd /k "cd /d "%ROOT_DIR%frontend" && npm run dev -- --open"

echo.
echo CommerceIQ is running:
echo   Frontend UI : http://localhost:5173
echo   Backend API : http://127.0.0.1:8000/docs
pause
