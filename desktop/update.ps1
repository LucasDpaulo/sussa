param([int]$AppProcess, [string]$Executable)
$ErrorActionPreference = 'Stop'
try {
    $parent = Get-Process -Id $AppProcess -ErrorAction SilentlyContinue
    New-Item -ItemType File -Path (Join-Path $PSScriptRoot 'ready') | Out-Null
    if ($parent) { $parent.WaitForExit() }
    $env:SUSSA_VERSION = 'latest'
    $env:SUSSA_SILENT = '1'
    & (Join-Path $PSScriptRoot 'install.ps1')
    Start-Process -FilePath $Executable
} catch {
    Write-Host $_ -ForegroundColor Red
    Read-Host 'Pressione Enter para fechar'
} finally {
    foreach ($name in 'ready', 'install.ps1', 'update.ps1') {
        Remove-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Force -ErrorAction SilentlyContinue
    }
    [IO.Directory]::Delete($PSScriptRoot)
}
