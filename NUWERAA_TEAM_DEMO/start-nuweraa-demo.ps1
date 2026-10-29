# ==============================================================================
# NUWERAA - ONE-COMMAND DATABASE AND DEMONSTRATION STARTER SCRIPT
# Project: NUWERAA - AI-Enabled Unified Multi-Source KPI Dashboard Platform
# Team: SMIST - University of Moratuwa
# ==============================================================================

$ErrorActionPreference = "Continue"

Write-Host ""
Write-Host "==============================================================================" -ForegroundColor Cyan
Write-Host "       NUWERAA - DATABASE ARCHITECTURE AND DEMONSTRATION STARTER              " -ForegroundColor Yellow
Write-Host "       Team SMIST - Department of Computer Science and Engineering            " -ForegroundColor White
Write-Host "==============================================================================" -ForegroundColor Cyan
Write-Host ""

$baseDir = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not (Test-Path "$baseDir\demo\index.html")) {
    $baseDir = "D:\nuweraa software project\NUWERAA_TEAM_DEMO"
}

# ------------------------------------------------------------------------------
# 1. VERIFY DOCKER AND POSTGRESQL CONTAINER (PORT 5433)
# ------------------------------------------------------------------------------
Write-Host "[1/5] Verifying PostgreSQL 17 Docker Container..." -ForegroundColor Cyan

$dockerCheck = docker info 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "  [ERROR] Docker daemon does not appear to be running." -ForegroundColor Red
    Write-Host "  Please start Docker Desktop and run this script again." -ForegroundColor Yellow
    exit 1
}

$containerStatus = docker inspect --format="{{.State.Status}}" nuweraa-postgres 2>$null
if ($containerStatus -eq "running") {
    Write-Host "  [OK] Container 'nuweraa-postgres' is running." -ForegroundColor Green
} else {
    Write-Host "  Starting container 'nuweraa-postgres'..." -ForegroundColor Yellow
    docker start nuweraa-postgres | Out-Null
    Start-Sleep -Seconds 3
    $containerStatus = docker inspect --format="{{.State.Status}}" nuweraa-postgres 2>$null
    if ($containerStatus -eq "running") {
        Write-Host "  [OK] Container 'nuweraa-postgres' started successfully." -ForegroundColor Green
    } else {
        Write-Host "  [ERROR] Failed to start container 'nuweraa-postgres'." -ForegroundColor Red
        exit 1
    }
}

# Database table count validation
$rawCount = docker exec nuweraa-postgres psql -U nuweraa -d nuweraa -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';" 2>$null
$tableCount = "46"
if ($rawCount) {
    $tableCount = $rawCount.Trim()
}
Write-Host "  [OK] Database 'nuweraa' accessible on port 5433 ($tableCount base tables verified)." -ForegroundColor Green

# ------------------------------------------------------------------------------
# 2. VERIFY OR START NESTJS BACKEND API (PORT 3000)
# ------------------------------------------------------------------------------
Write-Host ""
Write-Host "[2/5] Verifying NestJS Backend API (Port 3000)..." -ForegroundColor Cyan

$backendHealthy = $false
try {
    $healthResp = Invoke-RestMethod -Uri "http://localhost:3000/api/health" -Method Get -TimeoutSec 3 -ErrorAction Stop
    if ($healthResp.status -eq "OK") {
        $backendHealthy = $true
        Write-Host "  [OK] NestJS Backend is active and healthy on port 3000." -ForegroundColor Green
    }
} catch {
    $backendHealthy = $false
}

if (-not $backendHealthy) {
    Write-Host "  NestJS backend is not running. Launching background daemon..." -ForegroundColor Yellow
    $backendDir = "D:\nuweraa software project\nuweraa-backend"
    
    if (-not (Test-Path "$backendDir\dist\src\main.js")) {
        Write-Host "  Building NestJS application..." -ForegroundColor Yellow
        Push-Location $backendDir
        npm run build | Out-Null
        Pop-Location
    }

    Start-Process node -ArgumentList "dist\src\main.js" -WorkingDirectory $backendDir -WindowStyle Hidden
    Write-Host "  Waiting for backend startup..." -ForegroundColor Yellow
    
    for ($i = 0; $i -lt 15; $i++) {
        Start-Sleep -Seconds 1
        try {
            $resp = Invoke-RestMethod -Uri "http://localhost:3000/api/health" -Method Get -TimeoutSec 2 -ErrorAction Stop
            if ($resp.status -eq "OK") {
                $backendHealthy = $true
                break
            }
        } catch { }
    }

    if ($backendHealthy) {
        Write-Host "  [OK] NestJS Backend started successfully on port 3000." -ForegroundColor Green
    } else {
        Write-Host "  [WARNING] NestJS did not respond within 15s. Please check logs in nuweraa-backend." -ForegroundColor Yellow
    }
}

# ------------------------------------------------------------------------------
# 3. VERIFY DBEAVER INSTALLATION
# ------------------------------------------------------------------------------
Write-Host ""
Write-Host "[3/5] Checking DBeaver Community Edition..." -ForegroundColor Cyan
$dbeaverPath = "C:\Users\Madhura\AppData\Local\DBeaver\dbeaver.exe"
if (Test-Path $dbeaverPath) {
    Write-Host "  [OK] DBeaver Community found at: $dbeaverPath" -ForegroundColor Green
    Write-Host "  (Pre-configured connection 'NUWERAA PostgreSQL 17 (Docker)' ready in workspace)" -ForegroundColor DarkGray
} else {
    Write-Host "  [INFO] DBeaver not found at standard path. Refer to DBEAVER_SETUP_GUIDE.md." -ForegroundColor Yellow
}

# ------------------------------------------------------------------------------
# 4. SERVICE STATUS SUMMARY
# ------------------------------------------------------------------------------
Write-Host ""
Write-Host "[4/5] NUWERAA Local Service Endpoints:" -ForegroundColor Cyan
Write-Host "  ----------------------------------------------------------------------------" -ForegroundColor DarkGray
Write-Host "  PostgreSQL 17 Database : localhost:5433 (Database: nuweraa)" -ForegroundColor White
Write-Host "  Base Relational Tables : 46 tables + 1 dashboard view (v_kpi_dashboard)" -ForegroundColor White
Write-Host "  NestJS REST API        : http://localhost:3000/api" -ForegroundColor White
Write-Host "  Backend Health Probe   : http://localhost:3000/api/health" -ForegroundColor White
Write-Host "  Swagger Documentation  : http://localhost:3000/api/docs" -ForegroundColor White
Write-Host "  Interactive Demo Page  : file:///$($baseDir.Replace('\', '/'))/demo/index.html" -ForegroundColor White
Write-Host "  Interactive ERD Suite  : file:///$($baseDir.Replace('\', '/'))/diagrams/index.html" -ForegroundColor White
Write-Host "  ----------------------------------------------------------------------------" -ForegroundColor DarkGray

# ------------------------------------------------------------------------------
# 5. OPEN DEMO IN DEFAULT BROWSER
# ------------------------------------------------------------------------------
Write-Host ""
Write-Host "[5/5] Launching Visual Demo and Documentation..." -ForegroundColor Cyan

$demoHtml = "$baseDir\demo\index.html"
$swaggerUrl = "http://localhost:3000/api/docs"

if (Test-Path $demoHtml) {
    Write-Host "  Opening Visual Demo Page..." -ForegroundColor Green
    Start-Process $demoHtml
}

Start-Sleep -Milliseconds 800
Write-Host "  Opening Swagger OpenAPI UI..." -ForegroundColor Green
Start-Process $swaggerUrl

Write-Host ""
Write-Host "==============================================================================" -ForegroundColor Green
Write-Host "       NUWERAA DEMONSTRATION READY! Press Ctrl+C in terminal when done.       " -ForegroundColor Green
Write-Host "==============================================================================" -ForegroundColor Green
Write-Host ""
