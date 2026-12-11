$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$PyExe = "C:\Users\DELL\AppData\Local\Python\bin\python.exe"
if (-not (Test-Path $PyExe)) { $PyExe = "python" }

Write-Host "Starting CommerceIQ Backend (http://127.0.0.1:8000)..." -ForegroundColor Cyan
$Backend = Start-Process -FilePath $PyExe -ArgumentList "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", "8000" -WorkingDirectory (Join-Path $Root "backend") -PassThru

Start-Sleep -Seconds 3

Write-Host "Starting CommerceIQ Frontend (http://localhost:5173)..." -ForegroundColor Green
$Frontend = Start-Process -FilePath "npm.cmd" -ArgumentList "run", "dev" -WorkingDirectory (Join-Path $Root "frontend") -PassThru

Write-Host "CommerceIQ is running!" -ForegroundColor Yellow
Write-Host "  Dashboard : http://localhost:5173"
Write-Host "  API Docs  : http://127.0.0.1:8000/docs"
Write-Host "Press Ctrl+C to stop both processes."

try {
    Wait-Process -Id $Backend.Id, $Frontend.Id
} finally {
    if (-not $Backend.HasExited) { Stop-Process -Id $Backend.Id -Force }
    if (-not $Frontend.HasExited) { Stop-Process -Id $Frontend.Id -Force }
}
