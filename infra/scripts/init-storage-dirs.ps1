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
$EnvFile = Join-Path $RepoRoot '.env'

if (-not (Test-Path -LiteralPath $EnvFile -PathType Leaf)) {
    throw "Missing required .env file at '$EnvFile'. Copy .env.example to .env and configure all values first."
}

$envMap = @{}
Get-Content -LiteralPath $EnvFile | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith('#')) {
        $idx = $line.IndexOf('=')
        if ($idx -gt 0) {
            $k = $line.Substring(0, $idx).Trim()
            $v = $line.Substring($idx + 1).Trim()
            $envMap[$k] = $v
        }
    }
}

$ssdRoot = $envMap['HOST_SSD_MEDIA_ROOT']
$hddRoot = $envMap['HOST_HDD_ORIGINALS_ROOT']

if ([string]::IsNullOrWhiteSpace($ssdRoot) -or [string]::IsNullOrWhiteSpace($hddRoot)) {
    throw "HOST_SSD_MEDIA_ROOT and HOST_HDD_ORIGINALS_ROOT must be explicitly set in .env (no defaults allowed)."
}

$directories = @(
    (Join-Path $ssdRoot 'thumb'),
    (Join-Path $ssdRoot 'preview'),
    (Join-Path $ssdRoot 'staging'),
    (Join-Path $ssdRoot 'quarantine\thumb'),
    (Join-Path $ssdRoot 'quarantine\preview'),
    (Join-Path $hddRoot 'photos'),
    (Join-Path $hddRoot 'backups\pg')
)

foreach ($dir in $directories) {
    if (-not (Test-Path -LiteralPath $dir -PathType Container)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
        Write-Host "[CREATED] $dir" -ForegroundColor Green
    } else {
        Write-Host "[OK]      $dir" -ForegroundColor Cyan
    }
}

Write-Host "Tiered storage directories verified successfully." -ForegroundColor Green
