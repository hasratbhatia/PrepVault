$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"
$EnvFile = Join-Path $RootDir ".env"
$EnvExample = Join-Path $RootDir ".env.example"

function Test-TcpPortOpen($TargetHost, $Port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $client.BeginConnect($TargetHost, $Port, $null, $null)
        $wait = $async.AsyncWaitHandle.WaitOne(800, $false)
        if (-not $wait) { return $false }
        $client.EndConnect($async) | Out-Null
        return $true
    } catch {
        return $false
    } finally {
        $client.Dispose()
    }
}

if (-not (Test-Path $EnvFile)) {
    Copy-Item $EnvExample $EnvFile
    Write-Host "Created .env from .env.example" -ForegroundColor Cyan
}

# Ensure Python venv
if (-not (Test-Path $VenvPython)) {
    $SystemPython = "C:\Users\guruji\AppData\Local\Programs\Python\Python313\python.exe"
    if (-not (Test-Path $SystemPython)) { $SystemPython = "python" }
    Write-Host "Creating Python virtual environment and installing backend dependencies..." -ForegroundColor Cyan
    & $SystemPython -m venv (Join-Path $BackendDir ".venv")
    & $VenvPython -m pip install -r (Join-Path $BackendDir "requirements.txt")
}

# Ensure Frontend node_modules
if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
    Write-Host "Installing frontend dependencies..." -ForegroundColor Cyan
    npm --prefix $FrontendDir install
}

# Ensure MongoDB is listening on 127.0.0.1:27017
$MongodProc = $null
if (-not (Test-TcpPortOpen "127.0.0.1" 27017)) {
    $MongodExe = Get-ChildItem -Path "C:\Program Files\MongoDB\Server" -Recurse -Filter "mongod.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($MongodExe) {
        $DataDir = Join-Path $RootDir ".mongodb-data"
        New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
        Write-Host "Starting local MongoDB server ($($MongodExe.FullName))..." -ForegroundColor Cyan
        $MongodProc = Start-Process -FilePath $MongodExe.FullName `
            -ArgumentList "--dbpath", $DataDir, "--bind_ip", "127.0.0.1", "--port", "27017" `
            -PassThru -WindowStyle Hidden
        for ($i = 0; $i -lt 20; $i++) {
            if (Test-TcpPortOpen "127.0.0.1" 27017) { break }
            Start-Sleep -Milliseconds 500
        }
    } else {
        Write-Host "Warning: MongoDB is not running on 127.0.0.1:27017. Ensure MONGODB_URI in .env points to a running MongoDB instance." -ForegroundColor Yellow
    }
}

Write-Host "Seeding MongoDB database..." -ForegroundColor Cyan
Push-Location $BackendDir
try {
    & $VenvPython -m app.seeds.seed_data
} finally {
    Pop-Location
}

Write-Host "Starting Backend (http://127.0.0.1:8000) and Frontend (http://localhost:5173)..." -ForegroundColor Green
$BackendProc = Start-Process -FilePath $VenvPython `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--reload" `
    -WorkingDirectory $BackendDir `
    -PassThru -NoNewWindow

$FrontendProc = Start-Process -FilePath "npm.cmd" `
    -ArgumentList "run", "dev", "--", "--port", "5173" `
    -WorkingDirectory $FrontendDir `
    -PassThru -NoNewWindow

Write-Host "PrepVault is running! Press Ctrl+C to stop." -ForegroundColor Yellow
try {
    while (-not $BackendProc.HasExited -and -not $FrontendProc.HasExited) {
        Start-Sleep -Seconds 1
    }
} finally {
    if ($BackendProc -and -not $BackendProc.HasExited) { Stop-Process -Id $BackendProc.Id -Force -ErrorAction SilentlyContinue }
    if ($FrontendProc -and -not $FrontendProc.HasExited) { Stop-Process -Id $FrontendProc.Id -Force -ErrorAction SilentlyContinue }
    if ($MongodProc -and -not $MongodProc.HasExited) { Stop-Process -Id $MongodProc.Id -Force -ErrorAction SilentlyContinue }
}
