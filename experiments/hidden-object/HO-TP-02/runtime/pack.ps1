param()
$ErrorActionPreference = 'Stop'
$tp02SourcePath = 'K:\Agents\R4D\Review\HO-AF-01\C-ship-bakery\HO-AF-01_C_selected-master_from-C2-correction01_20261119T085657Z.png'
$tp02TargetPath = 'K:\Agents\R4D\Review\HO-TP-02\runtime'
$tp02ExpectedHash = 'f6f96897290470778067ae15cba408418673f7578c38195736bee60fb822a65e'
$tp02Bytes = [IO.File]::ReadAllBytes($tp02SourcePath)
$tp02Provider = [Security.Cryptography.SHA256]::Create()
try { $tp02Hash = ([BitConverter]::ToString($tp02Provider.ComputeHash($tp02Bytes))).Replace('-','').ToLowerInvariant() }
finally { $tp02Provider.Dispose() }
if ($tp02Hash -ne $tp02ExpectedHash) { throw 'STOP: exact C2 bytes/hash mismatch.' }
$tp02Files = @('index.html','style.css','app.js','pack.ps1','author-check.cjs','README.md','ART_CONTRACT.md')
foreach ($tp02Name in $tp02Files) { if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot $tp02Name))) { throw ('Missing source: '+$tp02Name) } }
if (-not (Test-Path -LiteralPath $tp02TargetPath)) { New-Item -ItemType Directory -Path $tp02TargetPath | Out-Null }
foreach ($tp02Name in $tp02Files) {
  $tp02From = Join-Path $PSScriptRoot $tp02Name
  $tp02To = Join-Path $tp02TargetPath $tp02Name
  if ([IO.Path]::GetFullPath($tp02From) -ne [IO.Path]::GetFullPath($tp02To)) { Copy-Item -LiteralPath $tp02From -Destination $tp02To }
}
$tp02Payload = [ordered]@{ path=$tp02SourcePath; bytes=$tp02Bytes.Length; sha256=$tp02Hash; dataUrl='data:image/png;base64,'+[Convert]::ToBase64String($tp02Bytes) }
$tp02Utf8 = New-Object Text.UTF8Encoding($false)
[IO.File]::WriteAllText((Join-Path $tp02TargetPath 'assets.js'),'window.HOTP02_SOURCE = '+($tp02Payload | ConvertTo-Json -Compress)+';'+[Environment]::NewLine,$tp02Utf8)
$tp02Inventory = foreach ($tp02Name in (@($tp02Files)+'assets.js')) {
  $tp02FilePath = Join-Path $tp02TargetPath $tp02Name
  [ordered]@{ path=$tp02Name; bytes=(Get-Item -LiteralPath $tp02FilePath).Length; sha256=(Get-FileHash -LiteralPath $tp02FilePath -Algorithm SHA256).Hash.ToLowerInvariant() }
}
$tp02Manifest = [ordered]@{
  checkpoint='ART_PENDING';createdUtc=[DateTime]::UtcNow.ToString('o')
  sourcePath=$tp02SourcePath;sourceSha256=$tp02Hash;sourceSize=@(1672,941)
  admittedRoi=@(650,560,330,255);detailViewRect=@(760,610,170,100)
  availableStates=@('both');artistManifest=$null;files=@($tp02Inventory)
}
[IO.File]::WriteAllText((Join-Path $tp02TargetPath 'PACKAGE_MANIFEST.json'),($tp02Manifest | ConvertTo-Json -Depth 5)+[Environment]::NewLine,$tp02Utf8)
Write-Output (Join-Path $tp02TargetPath 'index.html')
