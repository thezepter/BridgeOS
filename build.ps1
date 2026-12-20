# Windows build. Prefer the project-local Rust and protoc installs when present.
param([string]$OutputDirectory = 'dist')

$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    if (Test-Path '.work/cargo/bin/cargo.exe') {
        $env:CARGO_HOME = "$PSScriptRoot\.work\cargo"
        $env:RUSTUP_HOME = "$PSScriptRoot\.work\rustup"
        $env:PATH = "$env:CARGO_HOME\bin;$env:PATH"
    }
    if (Test-Path '.work/protoc/bin/protoc.exe') {
        $env:PROTOC = "$PSScriptRoot\.work\protoc\bin\protoc.exe"
    }
    $env:CARGO_NET_GIT_FETCH_WITH_CLI = 'true'
    cargo test --locked
    if ($LASTEXITCODE) {throw 'Tests failed'}
    # Keep local paths out of panic messages embedded in distributed binaries.
    $previousFlags = $env:CARGO_ENCODED_RUSTFLAGS
    try {
        $flags = if ($previousFlags) { $previousFlags -split [char]31 } else { $env:RUSTFLAGS -split '\s+' }
        $flags = @($flags | Where-Object { $_ })
        $flags += "--remap-path-prefix=$PSScriptRoot=bridgeos"
        if ($env:CARGO_HOME) { $flags += "--remap-path-prefix=$env:CARGO_HOME=cargo" }
        if ($env:RUSTUP_HOME) { $flags += "--remap-path-prefix=$env:RUSTUP_HOME=rustup" }
        $env:CARGO_ENCODED_RUSTFLAGS = $flags -join [char]31
        cargo build --release --locked
        if ($LASTEXITCODE) {throw 'Release build failed'}
    } finally {
        $env:CARGO_ENCODED_RUSTFLAGS = $previousFlags
    }

    $meta = cargo metadata --format-version 1 --filter-platform x86_64-pc-windows-msvc --locked | ConvertFrom-Json
    if ($LASTEXITCODE) {throw 'Dependency metadata unavailable'}
    $version = ($meta.packages | Where-Object id -eq $meta.resolve.root).version
    if (!$version) { throw 'Application version unavailable' }
    $release = 'BridgeOS-' + ($version -replace '\.0$','')
    $out = New-Item -ItemType Directory -Force -Path (Join-Path $OutputDirectory $release)
    Copy-Item -LiteralPath 'target/release/bridgeos.exe' -Destination "$out\BridgeOS.exe" -Force
    Copy-Item -LiteralPath 'START.txt' -Destination $out -Force

    $deps = cargo tree --locked -e normal --prefix none | ForEach-Object {
        if ($_ -match '^([\w-]+) v([^ ]+)') { "$($Matches[1])-$($Matches[2])" }
    } | Sort-Object -Unique
    if ($LASTEXITCODE) {throw 'Dependency tree unavailable'}
    $packages = $meta.packages | Where-Object { "$($_.name)-$($_.version)" -in $deps } | Sort-Object name,version
    if ($packages.Count -ne $deps.Count) {throw 'Incomplete dependency list'}
    $sdk = $packages | Where-Object name -eq 'sc-telemetry-client'
    $sdkRoot = Split-Path (Split-Path (Split-Path $sdk.manifest_path))
    Copy-Item -LiteralPath "$sdkRoot\LICENSE" -Destination "$out\CIG-LICENSE.txt" -Force
    Copy-Item -LiteralPath "$sdkRoot\NOTICE" -Destination "$out\CIG-NOTICE.txt" -Force
    $notices = [System.Text.StringBuilder]::new()
    [void]$notices.AppendLine('BridgeOS uses unmodified sc-telemetry-client, sc-telemetry-proto and sc-field-catalog from Cloud Imperium Games. See CIG-LICENSE.txt and CIG-NOTICE.txt. No StarDeck art or fonts are included.')
    [void]$notices.AppendLine($sdk.source)
    $registry = $packages | Where-Object { $_.source -like 'registry+*' }
    foreach ($package in $registry) {
        $base = Split-Path $package.manifest_path
        # The tonic-prost package declares MIT and shares the gRPC project licence with tonic.
        if ($package.name -eq 'tonic-prost') {
            $base = Split-Path (($registry | Where-Object name -eq 'tonic').manifest_path)
        }
        if ($package.name -like 'webview2-com*') {
            # These three crates share the MIT licence from wravery/webview2-rs.
            $base = $PSScriptRoot
            $files = Get-Item -LiteralPath "$base/LICENSE-webview2-rs.txt"
        } else {
            $files = Get-ChildItem -LiteralPath $base -File -Recurse | Where-Object { $_.Name -match '^(LICENSE|LICENCE|COPYING|NOTICE)([._-]|$)' }
        }
        if (!$files) { throw "No license found for $($package.name)" }
        [void]$notices.AppendLine("`n===== $($package.name) $($package.version)    $($package.license) =====")
        [void]$notices.AppendLine($package.repository)
        foreach ($file in $files) {
            [void]$notices.AppendLine($file.FullName.Substring($base.Length+1))
            [void]$notices.AppendLine([System.IO.File]::ReadAllText($file.FullName))
        }
    }
    [System.IO.File]::WriteAllText("$out\THIRD-PARTY.txt",$notices.ToString())
    Compress-Archive -LiteralPath $out.FullName -DestinationPath (Join-Path $OutputDirectory "$release-Windows-x64.zip") -Force
    Get-FileHash "$out\BridgeOS.exe" | Format-List
} finally {
    Pop-Location
}
