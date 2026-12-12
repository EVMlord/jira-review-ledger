param([Parameter(Mandatory)][string]$Archive, [Parameter(Mandatory)][string]$Sha)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$asset = "kelft-$env:KELFT_VERSION-$Archive"
$cache = Join-Path $env:RUNNER_TEMP 'kelft-archive'
[void](New-Item -ItemType Directory -Force $cache)
$archivePath = Join-Path $cache $asset
if (!(Test-Path -LiteralPath $archivePath)) {
    Write-Host "Downloading public compiler $asset"
    Invoke-WebRequest "https://github.com/kelftlang/kelft/releases/download/$env:KELFT_VERSION/$asset" -OutFile $archivePath
} else { Write-Host "Reusing cached compiler $asset" }
if ((Get-FileHash -Algorithm SHA256 $archivePath).Hash -ne $Sha) { throw 'Compiler checksum mismatch' }
$toolDir = Join-Path $env:RUNNER_TEMP 'kelft-tools'
[void](New-Item -ItemType Directory $toolDir)
if ($IsWindows) { Expand-Archive $archivePath $toolDir } else { tar -xpf $archivePath -C $toolDir }
$name = if ($IsWindows) { 'kelft.exe' } else { 'kelft' }
"KELFT_BIN=$(Join-Path $toolDir "bin/$name")" >> $env:GITHUB_ENV
$source = Join-Path $env:RUNNER_TEMP 'kelft-source'
if (!(Test-Path -LiteralPath $source)) {
    git clone --depth=1 --branch $env:KELFT_VERSION --no-checkout https://github.com/kelftlang/kelft.git $source
} else { Write-Host 'Reusing cached public compiler source' }
if ((git -C $source rev-parse HEAD) -ne $env:KELFT_SOURCE_COMMIT) { throw 'Compiler source commit mismatch' }
git -C $source fsck --full
"KELFT_SOURCE=$source" >> $env:GITHUB_ENV
