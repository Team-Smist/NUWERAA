# NUWERAA Database Verification Script
$ErrorActionPreference = "Stop"

Write-Host "======================================================" -ForegroundColor Cyan
Write-Host "      NUWERAA POSTGRESQL 17 VERIFICATION SUITE       " -ForegroundColor Cyan
Write-Host "======================================================" -ForegroundColor Cyan

# 1. Container Status
Write-Host "`n[1/6] Checking Docker Container Health..." -ForegroundColor Yellow
$containerStatus = docker inspect --format '{{.State.Health.Status}}' nuweraa-postgres 2>$null
if ($containerStatus -eq "healthy") {
    Write-Host "  -> Container 'nuweraa-postgres' is HEALTHY." -ForegroundColor Green
} else {
    Write-Host "  -> Container health status: $containerStatus" -ForegroundColor Yellow
}

# 2. Table Count Check
Write-Host "`n[2/6] Verifying Table Count in 'public' schema..." -ForegroundColor Yellow
$tableCountCmd = "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';"
$tableCount = docker compose exec -T postgres psql -X -A -t -U nuweraa -d nuweraa -c $tableCountCmd
$tableCount = $tableCount.Trim()
Write-Host "  -> Total Base Tables Found: $tableCount (Expected: 46)" -ForegroundColor $(if ($tableCount -eq "46") { "Green" } else { "Magenta" })

# 3. Canonical Roles Check
Write-Host "`n[3/6] Verifying Canonical Roles..." -ForegroundColor Yellow
$rolesCmd = "SELECT string_agg(name, ', ' ORDER BY name) FROM roles;"
$roles = docker compose exec -T postgres psql -X -A -t -U nuweraa -d nuweraa -c $rolesCmd
Write-Host "  -> Roles present: $roles" -ForegroundColor Green

# 4. Running sql/03_verify.sql
Write-Host "`n[4/6] Executing sql/03_verify.sql..." -ForegroundColor Yellow
Get-Content -Raw .\sql\03_verify.sql | docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 -U nuweraa -d nuweraa

# 5. Foreign Key Enforcement Test (Transactional Rollback)
Write-Host "`n[5/6] Testing Foreign Key Enforcement (Rolled Back)..." -ForegroundColor Yellow
$fkTestSql = "BEGIN; INSERT INTO team_memberships(team_id, member_id) VALUES ('00000000-0000-0000-0000-000000000000', '44444444-4444-4444-8444-444444444444'); ROLLBACK;"
$prevEAP = $ErrorActionPreference
$ErrorActionPreference = "Continue"
$output = & docker compose exec -T postgres psql -X -U nuweraa -d nuweraa -c $fkTestSql 2>&1
$ErrorActionPreference = $prevEAP
$outputStr = "$output"
if ($outputStr -match "violates foreign key constraint") {
    Write-Host "  -> [PASS] Foreign Key Enforcement verified: Database rejected non-existent team_id reference." -ForegroundColor Green
} else {
    Write-Host "  -> [FAIL] Expected FK violation but got: $outputStr" -ForegroundColor Red
}

# 6. View Verification
Write-Host "`n[6/6] Checking Dashboard View (v_kpi_dashboard)..." -ForegroundColor Yellow
docker compose exec -T postgres psql -X -U nuweraa -d nuweraa -c "SELECT * FROM v_kpi_dashboard;"

Write-Host "`n======================================================" -ForegroundColor Cyan
Write-Host "             VERIFICATION COMPLETE                    " -ForegroundColor Cyan
Write-Host "======================================================" -ForegroundColor Cyan
