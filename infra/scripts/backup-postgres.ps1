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
    throw "Missing required .env file at '$EnvFile'."
}

$envMap = @{}
Get-Content -LiteralPath $EnvFile | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith('#')) {
        $idx = $line.IndexOf('=')
        if ($idx -gt 0) {
            $envMap[$line.Substring(0, $idx).Trim()] = $line.Substring($idx + 1).Trim()
        }
    }
}

foreach ($req in @('HOST_HDD_ORIGINALS_ROOT', 'SCPHOTO_DB_PORT', 'SCPHOTO_DB_USER', 'SCPHOTO_DB_NAME', 'BACKUP_RETENTION_DAYS')) {
    if ([string]::IsNullOrWhiteSpace($envMap[$req])) {
        throw "Required variable '$req' is missing in .env."
    }
}

$backupDir = Join-Path $envMap['HOST_HDD_ORIGINALS_ROOT'] 'backups\pg'
if (-not (Test-Path -LiteralPath $backupDir -PathType Container)) {
    New-Item -ItemType Directory -Path $backupDir -Force | Out-Null
}

$timestamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$dbName = $envMap['SCPHOTO_DB_NAME']
$dbUser = $envMap['SCPHOTO_DB_USER']
$dbPort = $envMap['SCPHOTO_DB_PORT']
$retentionDays = [int]$envMap['BACKUP_RETENTION_DAYS']

if ($dbPort -notmatch '^\d{4,5}$') { throw "Invalid SCPHOTO_DB_PORT value." }
if ($dbUser -notmatch '^[A-Za-z0-9_-]{1,63}$') { throw "Invalid SCPHOTO_DB_USER value." }
if ($dbName -notmatch '^[A-Za-z0-9_-]{1,63}$') { throw "Invalid SCPHOTO_DB_NAME value." }
if ($retentionDays -lt 1 -or $retentionDays -gt 3650) { throw "Invalid BACKUP_RETENTION_DAYS value." }

$tmpFile = Join-Path $backupDir "${dbName}_${timestamp}.dump.part"
$finalFile = Join-Path $backupDir "${dbName}_${timestamp}.dump"

Write-Host "Starting PostgreSQL backup from scphoto_db (port $dbPort) -> $finalFile" -ForegroundColor Cyan

# Stream custom-format compressed dump (-Fc -Z 6) directly from container to HDD
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = 'docker'
$psi.Arguments = "exec -i scphoto_db pg_dump -p $dbPort -U $dbUser -d $dbName -Fc -Z 6 --no-owner --no-acl"
$psi.RedirectStandardOutput = $true
$psi.RedirectStandardError = $true
$psi.UseShellExecute = $false
$psi.CreateNoWindow = $true

$proc = [System.Diagnostics.Process]::Start($psi)
$fs = [System.IO.File]::Create($tmpFile)
try {
    $proc.StandardOutput.BaseStream.CopyTo($fs)
} finally {
    $fs.Close()
}
$stderr = $proc.StandardError.ReadToEnd()
$proc.WaitForExit()

if ($proc.ExitCode -ne 0) {
    Remove-Item -LiteralPath $tmpFile -Force -ErrorAction SilentlyContinue
    throw "pg_dump failed (exit $($proc.ExitCode)): $stderr"
}

$size = (Get-Item -LiteralPath $tmpFile).Length
if ($size -le 0) {
    Remove-Item -LiteralPath $tmpFile -Force -ErrorAction SilentlyContinue
    throw "pg_dump produced an empty file."
}

Move-Item -LiteralPath $tmpFile -Destination $finalFile -Force
$sha = (Get-FileHash -LiteralPath $finalFile -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath "${finalFile}.sha256" -Value "$sha  $(Split-Path $finalFile -Leaf)" -Encoding Ascii

Write-Host "[OK] Backup complete: $finalFile ($([math]::Round($size / 1KB, 2)) KB, sha256=$sha)" -ForegroundColor Green

# Prune old backups beyond retention window
$cutoff = (Get-Date).AddDays(-$retentionDays)
Get-ChildItem -LiteralPath $backupDir -Filter "${dbName}_*.dump*" | Where-Object { $_.LastWriteTime -lt $cutoff } | ForEach-Object {
    Remove-Item -LiteralPath $_.FullName -Force
    Write-Host "[PRUNED] $($_.FullName)" -ForegroundColor Yellow
}
