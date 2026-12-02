<#
.SYNOPSIS
  Copy the Command Center database to a backup folder, safely while the app runs.
.EXAMPLE
  .\scripts\backup.ps1 -Destination "$env:OneDrive\Backups\command-center"
#>
param(
  [Parameter(Mandatory = $true)][string]$Destination
)
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$source = Join-Path $root "data\command-center.db"
if (-not (Test-Path $source)) { throw "No database at $source. Run 'npm run setup' first." }

New-Item -ItemType Directory -Force -Path $Destination | Out-Null
$target = Join-Path $Destination ("command-center-{0}.db" -f (Get-Date -Format "yyyy-MM-dd_HHmm"))

# better-sqlite3's online backup copies a consistent snapshot even with WAL writes in flight.
$js = "require('better-sqlite3')(process.argv[1], { readonly: true }).backup(process.argv[2]).then(() => console.log('Backed up to ' + process.argv[2]))"
Push-Location $root
try {
  node -e $js $source $target
  if ($LASTEXITCODE -ne 0) { throw "Backup failed." }
} finally {
  Pop-Location
}
