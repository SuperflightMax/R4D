param([switch]$Check)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$RuntimeRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$ProjectRoot = (Resolve-Path (Join-Path $RuntimeRoot '..')).Path
$MasterSource = Join-Path $ProjectRoot 'design\rev2\masters\observatory-screen-master.png'
$AtlasSource = Join-Path $ProjectRoot 'design\rev2\assets\observatory-state-atlas.png'
$TargetRoot = Join-Path $RuntimeRoot 'assets\ui\rev2'
$SpriteRoot = Join-Path $TargetRoot 'sprites'
$ExpectedMasterHash = '7921871007fe02642ed684719edb6f77aca64f5dabe94a5f88994a9c918ed4e7'
$ExpectedAtlasHash = 'e13485d8f580046d1b01ecadec81780f421efff1e850b035aac78c3898ce3d90'
$ManifestPath = Join-Path $TargetRoot 'ui-manifest.json'

function Hash-Lower([string]$Path) {
  return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}

if ((Hash-Lower $MasterSource) -ne $ExpectedMasterHash) { throw 'UI master hash mismatch' }
if ((Hash-Lower $AtlasSource) -ne $ExpectedAtlasHash) { throw 'UI atlas hash mismatch' }

if ($Check) {
  $Manifest = Get-Content -LiteralPath $ManifestPath -Raw | ConvertFrom-Json
  if ((Hash-Lower (Join-Path $TargetRoot $Manifest.master.file)) -ne $ExpectedMasterHash) { throw 'runtime UI master mismatch' }
  if ((Hash-Lower (Join-Path $TargetRoot $Manifest.atlas.file)) -ne $ExpectedAtlasHash) { throw 'runtime UI atlas mismatch' }
  foreach ($Sprite in $Manifest.sprites) {
    $SpritePath = Join-Path $TargetRoot $Sprite.file
    if ((Hash-Lower $SpritePath) -ne $Sprite.sha256) { throw "runtime sprite mismatch: $($Sprite.id)" }
  }
  [ordered]@{
    status = 'PASS'
    mode = 'check'
    masterSha256 = $ExpectedMasterHash
    atlasSha256 = $ExpectedAtlasHash
    sprites = $Manifest.sprites.Count
  } | ConvertTo-Json
  exit 0
}

[System.IO.Directory]::CreateDirectory($SpriteRoot) | Out-Null
[System.IO.File]::Copy($MasterSource, (Join-Path $TargetRoot 'observatory-screen-master.png'), $true)
[System.IO.File]::Copy($AtlasSource, (Join-Path $TargetRoot 'observatory-state-atlas.png'), $true)

$Cells = @(
  @{ id='short-normal'; x=0; y=0; width=286; height=458; anchor='bottom' },
  @{ id='short-down'; x=286; y=0; width=286; height=458; anchor='bottom' },
  @{ id='hold-normal'; x=572; y=0; width=286; height=458; anchor='bottom' },
  @{ id='hold-active'; x=858; y=0; width=286; height=458; anchor='bottom' },
  @{ id='hold-release'; x=0; y=458; width=286; height=458; anchor='center' },
  @{ id='success-consumed'; x=286; y=458; width=286; height=458; anchor='center' },
  @{ id='short-miss'; x=572; y=458; width=286; height=458; anchor='center' },
  @{ id='empty-tap'; x=858; y=458; width=286; height=458; anchor='center' },
  @{ id='contact-left'; x=0; y=916; width=286; height=459; anchor='center' },
  @{ id='contact-right'; x=286; y=916; width=286; height=459; anchor='center' },
  @{ id='contact-two-finger'; x=572; y=916; width=286; height=459; anchor='center' },
  @{ id='interrupted-sigil'; x=858; y=916; width=286; height=459; anchor='center' }
)

$Atlas = [System.Drawing.Bitmap]::FromFile($AtlasSource)
$Sprites = @()
try {
  foreach ($Cell in $Cells) {
    $MinX = $Cell.width
    $MinY = $Cell.height
    $MaxX = -1
    $MaxY = -1
    for ($Y = 0; $Y -lt $Cell.height; $Y += 1) {
      for ($X = 0; $X -lt $Cell.width; $X += 1) {
        if ($Atlas.GetPixel($Cell.x + $X, $Cell.y + $Y).A -ge 16) {
          if ($X -lt $MinX) { $MinX = $X }
          if ($X -gt $MaxX) { $MaxX = $X }
          if ($Y -lt $MinY) { $MinY = $Y }
          if ($Y -gt $MaxY) { $MaxY = $Y }
        }
      }
    }
    if ($MaxX -lt $MinX -or $MaxY -lt $MinY) { throw "sprite $($Cell.id) has no alpha bounds" }
    $Width = $MaxX - $MinX + 1
    $Height = $MaxY - $MinY + 1
    $Rectangle = [System.Drawing.Rectangle]::new($Cell.x + $MinX, $Cell.y + $MinY, $Width, $Height)
    $SpriteBitmap = $Atlas.Clone($Rectangle, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $RelativeFile = "sprites/$($Cell.id).png"
    $OutputPath = Join-Path $TargetRoot $RelativeFile
    try {
      $SpriteBitmap.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
      $SpriteBitmap.Dispose()
    }
    $AnchorX = 143 - $MinX
    $AnchorY = if ($Cell.anchor -eq 'bottom') { $Cell.height - $MinY } else { [Math]::Round($Cell.height / 2) - $MinY }
    $Sprites += [ordered]@{
      id = $Cell.id
      file = $RelativeFile
      sha256 = Hash-Lower $OutputPath
      width = $Width
      height = $Height
      trim = [ordered]@{ x=$MinX; y=$MinY; width=$Width; height=$Height }
      origin = [ordered]@{ x=$AnchorX; y=$AnchorY; mode=$Cell.anchor }
    }
  }
} finally {
  $Atlas.Dispose()
}

$Manifest = [ordered]@{
  schema = 'r4d.music-performance.ui-runtime.rev2'
  designCommit = 'dea5d05e363b13ef4100fd7cd021c72ae19454e8'
  sampling = 'nearest-neighbor'
  alphaTrimThreshold = 16
  master = [ordered]@{ file='observatory-screen-master.png'; sha256=$ExpectedMasterHash; width=941; height=1672 }
  atlas = [ordered]@{ file='observatory-state-atlas.png'; sha256=$ExpectedAtlasHash; width=1144; height=1375 }
  sprites = $Sprites
}
$Manifest | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $ManifestPath -Encoding utf8

[ordered]@{
  status = 'PASS'
  mode = 'integrate'
  masterSha256 = $ExpectedMasterHash
  atlasSha256 = $ExpectedAtlasHash
  sprites = $Sprites.Count
} | ConvertTo-Json
