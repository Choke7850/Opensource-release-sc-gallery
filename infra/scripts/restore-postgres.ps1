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

param(
    [Parameter(Mandatory = $true)]
    [string]$DumpPath,
    [switch]$SkipChecksum
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $DumpPath -PathType Leaf)) {
    throw "Dump file not found: '$DumpPath'"
}

$shaFile = "${DumpPath}.sha256"
if (-not $SkipChecksum) {
    if (-not (Test-Path -LiteralPath $shaFile -PathType Leaf)) {
        throw "Missing required SHA-256 checksum sidecar '$shaFile'. Pass -SkipChecksum only if you have independently verified the dump."
    }
    $expected = (Get-Content -LiteralPath $shaFile -Raw).Trim().Split(' ')[0].ToLowerInvariant()
    $actual = (Get-FileHash -LiteralPath $DumpPath -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($expected -cne $actual) {
        throw "SHA-256 checksum mismatch for '$DumpPath'. Aborting restore."
    }
    Write-Host "[OK] SHA-256 checksum verified." -ForegroundColor Green
}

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

$dbName = $envMap['SCPHOTO_DB_NAME']
$dbUser = $envMap['SCPHOTO_DB_USER']
$dbPort = $envMap['SCPHOTO_DB_PORT']

if ($dbPort -notmatch '^\d{4,5}$') { throw "Invalid SCPHOTO_DB_PORT value." }
if ($dbUser -notmatch '^[A-Za-z0-9_-]{1,63}$') { throw "Invalid SCPHOTO_DB_USER value." }
if ($dbName -notmatch '^[A-Za-z0-9_-]{1,63}$') { throw "Invalid SCPHOTO_DB_NAME value." }

Write-Warning "This will OVERWRITE existing objects in database '$dbName' on scphoto_db:$dbPort."
$confirm = Read-Host "Type YES-RESTORE to continue"
if ($confirm -cne 'YES-RESTORE') {
    Write-Host "Restore cancelled." -ForegroundColor Yellow
    exit 1
}

$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = 'docker'
$psi.Arguments = "exec -i scphoto_db pg_restore -p $dbPort -U $dbUser -d $dbName --clean --if-exists --no-owner --no-acl"
$psi.RedirectStandardInput = $true
$psi.RedirectStandardError = $true
$psi.UseShellExecute = $false
$psi.CreateNoWindow = $true

$proc = [System.Diagnostics.Process]::Start($psi)
$fs = [System.IO.File]::OpenRead($DumpPath)
try {
    $fs.CopyTo($proc.StandardInput.BaseStream)
} finally {
    $fs.Close()
    $proc.StandardInput.Close()
}
$stderr = $proc.StandardError.ReadToEnd()
$proc.WaitForExit()

if ($proc.ExitCode -ne 0) {
    throw "pg_restore failed (exit $($proc.ExitCode)): $stderr"
}

Write-Host "[OK] Database '$dbName' restored cleanly from '$DumpPath'." -ForegroundColor Green
