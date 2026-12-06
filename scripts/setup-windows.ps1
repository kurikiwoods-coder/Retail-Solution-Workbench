param([switch]$RuntimeOnly)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$ProgressPreference = 'SilentlyContinue'

if (-not $IsWindows -or [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') {
    throw 'RetailForge Studio — 08J Bilingual Edition requires 64-bit Windows.'
}
if ($PSVersionTable.PSVersion -lt [version]'7.5' -or -not [Security.Cryptography.SHA3_256]::IsSupported) {
    throw 'PowerShell 7.5 or later with SHA3 support is required to verify the SQLite download.'
}

$project = Split-Path -Parent $PSScriptRoot
$runtime = Join-Path $project '.runtime'
$versions = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'windows-runtime.lock.json') | ConvertFrom-Json
$downloads = Join-Path $runtime 'downloads'
$pythonPath = Join-Path $runtime 'python'
$nodePath = Join-Path $runtime "node-v$($versions.node.version)-win-x64"
$pnpmPath = Join-Path $runtime "pnpm-$($versions.pnpm.version)"
foreach ($folder in $downloads, $pythonPath, $pnpmPath) {
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
}

function Get-Digest([string]$Path, [string]$Algorithm) {
    if ($Algorithm -eq 'SHA3-256') {
        $stream = [IO.File]::OpenRead($Path)
        try { return [Convert]::ToHexString([Security.Cryptography.SHA3_256]::HashData($stream)).ToLowerInvariant() }
        finally { $stream.Dispose() }
    }
    return (Get-FileHash -LiteralPath $Path -Algorithm $Algorithm).Hash.ToLowerInvariant()
}

function Get-VerifiedDownload($Pin) {
    $name = [IO.Path]::GetFileName(([Uri]$Pin.url).AbsolutePath)
    $target = Join-Path $downloads $name
    if (!(Test-Path -LiteralPath $target) -or (Get-Digest $target $Pin.algorithm) -ne $Pin.digest) {
        Invoke-WebRequest -Uri $Pin.url -OutFile $target -TimeoutSec 180
    }
    if ((Get-Digest $target $Pin.algorithm) -ne $Pin.digest) {
        throw "The download hash for $name did not match the lock."
    }
    Write-Host "Verified $name"
    return $target
}

function Invoke-Pinned([string]$Executable, [string[]]$Arguments, [string]$Directory) {
    $start = [Diagnostics.ProcessStartInfo]::new($Executable)
    $start.WorkingDirectory = $Directory
    $start.UseShellExecute = $false
    $start.RedirectStandardInput = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $start.Environment.Clear()
    foreach ($name in 'SystemRoot','WINDIR','ComSpec','PATHEXT','ProgramFiles','ProgramFiles(x86)','NUMBER_OF_PROCESSORS') {
        $value = [Environment]::GetEnvironmentVariable($name)
        if ($value) { $start.Environment[$name] = $value }
    }
    foreach ($name in 'home','appdata','localappdata') {
        New-Item -ItemType Directory -Force -Path (Join-Path $runtime $name) | Out-Null
    }
    $start.Environment['PATH'] = "$nodePath;$([Environment]::GetEnvironmentVariable('SystemRoot'))\System32"
    $start.Environment['USERPROFILE'] = Join-Path $runtime 'home'
    $start.Environment['HOME'] = Join-Path $runtime 'home'
    $start.Environment['LOCALAPPDATA'] = Join-Path $runtime 'localappdata'
    $start.Environment['APPDATA'] = Join-Path $runtime 'appdata'
    $start.Environment['PIP_CONFIG_FILE'] = 'NUL'
    $start.Environment['PIP_DISABLE_PIP_VERSION_CHECK'] = '1'
    $start.Environment['NPM_CONFIG_USERCONFIG'] = Join-Path $runtime 'home\.npmrc'
    $start.Environment['NPM_CONFIG_GLOBALCONFIG'] = Join-Path $runtime 'home\global.npmrc'
    $start.Environment['NPM_CONFIG_REGISTRY'] = 'https://registry.npmjs.org/'
    $start.Environment['CI'] = 'true'
    foreach ($arg in $Arguments) { $start.ArgumentList.Add($arg) }
    $scratch = [IO.Directory]::CreateTempSubdirectory('rsw-')
    try {
        $start.Environment['TEMP'] = $scratch.FullName
        $start.Environment['TMP'] = $scratch.FullName
        $process = [Diagnostics.Process]::Start($start)
        try {
            $process.StandardInput.Close()
            $output = $process.StandardOutput.ReadToEndAsync()
            $errors = $process.StandardError.ReadToEndAsync()
            $process.WaitForExit()
            if ($output.Result) { Write-Host $output.Result.TrimEnd() }
            if ($errors.Result) { Write-Host $errors.Result.TrimEnd() }
            if ($process.ExitCode -ne 0) { throw "$([IO.Path]::GetFileName($Executable)) returned $($process.ExitCode)." }
        } finally { $process.Dispose() }
    } finally {
        $tempRoot = [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetFullPath([IO.Path]::GetTempPath()))
        if ($scratch.Parent.FullName -eq $tempRoot -and $scratch.Exists) {
            Remove-Item -LiteralPath $scratch.FullName -Recurse -Force
        }
    }
}

$pythonZip = Get-VerifiedDownload $versions.python
$sqliteZip = Get-VerifiedDownload $versions.sqlite
$pipWheel = Get-VerifiedDownload $versions.pip
$nodeZip = Get-VerifiedDownload $versions.node
$pnpmTar = Get-VerifiedDownload $versions.pnpm

[IO.Compression.ZipFile]::ExtractToDirectory($pythonZip, $pythonPath, $true)
$sqlitePath = Join-Path $runtime "sqlite-$($versions.sqlite.version)"
[IO.Compression.ZipFile]::ExtractToDirectory($sqliteZip, $sqlitePath, $true)
Copy-Item -LiteralPath (Join-Path $sqlitePath 'sqlite3.dll') -Destination $pythonPath -Force
New-Item -Force -ItemType Directory -Path $nodePath | Out-Null
$nodeArchive = [IO.Compression.ZipFile]::OpenRead($nodeZip)
try {
    foreach ($file in 'node.exe', 'LICENSE') {
        $entry = $nodeArchive.GetEntry("node-v$($versions.node.version)-win-x64/$file")
        $target = Join-Path $nodePath $file
        $stream = $entry.Open()
        try { $digest = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream)).ToLowerInvariant() }
        finally { $stream.Dispose() }
        if (!(Test-Path -LiteralPath $target) -or (Get-Digest $target SHA256) -ne $digest) {
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target, $true)
        }
    }
} finally { $nodeArchive.Dispose() }
& "$env:SystemRoot\System32\tar.exe" -xf $pnpmTar -C $pnpmPath package/pnpm.exe
$python = Join-Path $pythonPath 'python.exe'
$node = Join-Path $nodePath 'node.exe'
$pnpm = Join-Path $pnpmPath 'package\pnpm.exe'
$site = Join-Path $pythonPath 'packages'
$pathFile = (Get-ChildItem -LiteralPath $pythonPath -Filter 'python*._pth' -File | Select-Object -First 1).FullName
$originalPaths = Get-Content -LiteralPath $pathFile
@($originalPaths | Where-Object { $_ -and -not $_.StartsWith('#') }) + @('..\..', 'packages', "..\downloads\$([IO.Path]::GetFileName($pipWheel))") |
    Set-Content -LiteralPath $pathFile -Encoding ascii

Invoke-Pinned $python @('-B','-c',"import sqlite3,sys; assert sys.version.split()[0] == '$($versions.python.version)'; assert sqlite3.sqlite_version == '$($versions.sqlite.version)'; print(sys.version); print(sqlite3.sqlite_version)") $project
Invoke-Pinned $node @('--version') $project
Invoke-Pinned $pnpm @('--version') $project
if ($RuntimeOnly) { return }

$lockPath = Join-Path $project 'requirements-windows.lock'
Invoke-Pinned $python @('-B','-m','pip','install','--no-cache-dir','--only-binary=:all:','--require-hashes','--upgrade','--index-url','https://pypi.org/simple','--target',$site,'-r',$lockPath) $project
Invoke-Pinned $python @('-B','-m','pip','check') $project
$web = Join-Path $project 'apps\web'
Invoke-Pinned $pnpm @('install','--frozen-lockfile','--ignore-scripts',"--config.node-version=$($versions.node.version)") $web
Invoke-Pinned $pnpm @('run','build') $web
Write-Host 'RetailForge Studio — 08J Bilingual Edition setup complete.'
