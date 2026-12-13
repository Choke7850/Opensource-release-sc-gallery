#Requires -Version 5.1

# ==============================================================================
# SC Gallery Open-Source / Source-Available Edition
# Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter
# License: PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)
# Repository: https://github.com/Choke7850/Opensource-release-sc-gallery
# Commercial Licensing & Inquiries:
#   Email: choke16614@gmail.com | toolscenter.co@gmail.com
#   Web: https://www.toolscenter.co | https://www.toolscenter.site
#   Fastwork: https://fastwork.com/user/tool
#   Instagram: https://www.instagram.com/choke7850 | https://www.instagram.com/toolscenter.site
#   GitHub: https://github.com/Choke7850
# ==============================================================================

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$errors = New-Object System.Collections.Generic.List[string]

Write-Host "=== SC-photo-Servev Security & Zero-Default Verification ===" -ForegroundColor Cyan

# 1. Check .gitignore protects secrets
Push-Location $RepoRoot
try {
    foreach ($secretSample in @('.env', 'client_secret_test.json')) {
        $ignored = git check-ignore $secretSample 2>$null
        if (-not $ignored) {
            $errors.Add("CRITICAL: '$secretSample' is NOT ignored by .gitignore!")
        }
    }
    $trackedSecrets = git ls-files | Where-Object { $_ -match '(^|/)\.env($|\.)' -or $_ -match 'client_secret.*\.json$' } | Where-Object { $_ -notmatch '\.env\.example$' }
    foreach ($ts in $trackedSecrets) {
        $errors.Add("CRITICAL: Secret file '$ts' is tracked in Git!")
    }
} finally {
    Pop-Location
}

# 2. Check Docker Compose for forbidden fallback defaults (${VAR:-...})
foreach ($composeFile in @('docker-compose.yml', 'docker-compose.local-debug.yml')) {
    $fullPath = Join-Path $RepoRoot $composeFile
    if (Test-Path -LiteralPath $fullPath -PathType Leaf) {
        $lines = Get-Content -LiteralPath $fullPath
        for ($i = 0; $i -lt $lines.Count; $i++) {
            $line = $lines[$i]
            if ($line.TrimStart().StartsWith('#')) { continue }
            if ($line -match '\$\{[A-Z0-9_]+:?-') {
                $errors.Add("${composeFile}:$($i+1) uses default fallback syntax (`:-` or `-`) which is forbidden.")
            }
        }
    }
}

# 3. Check forbidden default ports (80, 443, 3000, 3001, 5432, 8000, 8080) across infra configs, compose, Dockerfiles, and env files
$forbiddenPortRegex = '(?:listen\s+|EXPOSE\s+|port\s*=\s*|-p\s+|:)(80|443|3000|3001|5432|8000|8080)(?:\b|;|/)'
$scanPaths = @(
    (Join-Path $RepoRoot 'docker-compose.yml'),
    (Join-Path $RepoRoot 'docker-compose.local-debug.yml'),
    (Join-Path $RepoRoot '.env.example'),
    (Join-Path $RepoRoot '.env')
)
$infraFiles = Get-ChildItem -Path (Join-Path $RepoRoot 'infra') -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -notin @('.ps1') }
foreach ($f in $infraFiles) { $scanPaths += $f.FullName }

foreach ($path in $scanPaths) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { continue }
    $rel = $path.Replace("$RepoRoot\", '')
    $lines = Get-Content -LiteralPath $path
    for ($i = 0; $i -lt $lines.Count; $i++) {
        $line = $lines[$i]
        if ($line.TrimStart().StartsWith('#')) { continue }
        if ($line -match $forbiddenPortRegex) {
            $errors.Add("${rel}:$($i+1) references forbidden default port '$($Matches[1])': $($line.Trim())")
        }
        if ($rel -match '\.env' -and $line -match '^(SCPHOTO_DB_USER|SCPHOTO_DB_NAME|POSTGRES_USER|POSTGRES_DB)\s*=\s*(postgres|root|admin)\s*$') {
            $errors.Add("${rel}:$($i+1) uses forbidden default database identifier '$($Matches[2])'.")
        }
    }
}

# 4. Check Go source files (Phase 2+) for raw == / != on sensitive variable names
$backendDir = Join-Path $RepoRoot 'backend'
if (Test-Path -LiteralPath $backendDir -PathType Container) {
    $goFiles = Get-ChildItem -Path $backendDir -Recurse -Filter '*.go' -File
    $sensitiveEqRegex = '(?i)(token|secret|csrf|state|nonce|signature|hmac|hash|email|domain|host|allowlist|password|apikey)\w*\s*(==|!=)\s*'
    foreach ($gf in $goFiles) {
        if ($gf.Name -match '_test\.go$') { continue }
        $rel = $gf.FullName.Replace("$RepoRoot\", '')
        $lines = Get-Content -LiteralPath $gf.FullName
        for ($i = 0; $i -lt $lines.Count; $i++) {
            $line = $lines[$i]
            if ($line.TrimStart().StartsWith('//')) { continue }
            if ($line -match $sensitiveEqRegex -and $line -notmatch 'nil\b' -and $line -notmatch '""\s*$') {
                $errors.Add("${rel}:$($i+1) potential raw == / != on security-sensitive value (use security.SecureEqual instead): $($line.Trim())")
            }
        }
    }
}

if ($errors.Count -gt 0) {
    Write-Host "`n[FAILED] Found $($errors.Count) violation(s):" -ForegroundColor Red
    foreach ($e in $errors) {
        Write-Host "  - $e" -ForegroundColor Red
    }
    exit 1
}

Write-Host "[PASSED] All Zero-Default, Forbidden-Port, Secret-Ignore, and Constant-Time checks passed!" -ForegroundColor Green
exit 0
