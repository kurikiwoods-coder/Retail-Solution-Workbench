param([string]$DataDir = '', [int]$Port = 8765)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$python = Join-Path $project '.runtime\python\python.exe'
if (-not (Test-Path -LiteralPath $python -PathType Leaf)) { throw 'Run scripts/setup-windows.ps1 first.' }
$arguments = @('-B','-m','apps.api','serve','--port',"$Port")
if ($DataDir) { $arguments += @('--data-dir', $DataDir) }
& $python @arguments
exit $LASTEXITCODE
