[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$DeviceName,

    [Parameter(Mandatory = $true)]
    [string]$Output,

    [ValidateRange(1, 16)]
    [int]$Channels = 2,

    [ValidateRange(8000, 192000)]
    [int]$SampleRate = 48000,

    [ValidateRange(0, 86400)]
    [int]$DurationSeconds = 0
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$ffmpeg = Get-Command ffmpeg -ErrorAction Stop
$ffprobe = Get-Command ffprobe -ErrorAction SilentlyContinue
$fullOutput = [System.IO.Path]::GetFullPath($Output)
$parent = Split-Path -Parent $fullOutput
if (-not $parent) {
    throw "Output must have a parent directory: $Output"
}
New-Item -ItemType Directory -Force -Path $parent | Out-Null

if (Test-Path -LiteralPath $fullOutput) {
    throw "Refusing to overwrite existing evidence: $fullOutput"
}

$metadataPath = "$fullOutput.capture.json"
if (Test-Path -LiteralPath $metadataPath) {
    throw "Refusing to overwrite existing evidence: $metadataPath"
}

$arguments = @(
    '-hide_banner',
    '-f', 'dshow',
    '-audio_buffer_size', '10',
    '-i', "audio=$DeviceName",
    '-ac', $Channels.ToString(),
    '-ar', $SampleRate.ToString(),
    '-c:a', 'pcm_s16le'
)
if ($DurationSeconds -gt 0) {
    $arguments += @('-t', $DurationSeconds.ToString())
}
$arguments += @($fullOutput)

$startedAt = [DateTimeOffset]::UtcNow
Write-Host "Capturing physical input '$DeviceName' to '$fullOutput'."
if ($DurationSeconds -eq 0) {
    Write-Host "Press q in ffmpeg to stop cleanly and finalize the WAV."
}

& $ffmpeg.Source @arguments
$exitCode = $LASTEXITCODE
$endedAt = [DateTimeOffset]::UtcNow

$metadata = [ordered]@{
    schema = 'mpqa.capture.v1'
    status = if ($exitCode -eq 0) { 'CAPTURED' } else { 'FFMPEG_ERROR' }
    device_name = $DeviceName
    output = $fullOutput
    channels = $Channels
    sample_rate = $SampleRate
    codec = 'pcm_s16le'
    started_at_utc = $startedAt.ToString('o')
    ended_at_utc = $endedAt.ToString('o')
    duration_requested_s = if ($DurationSeconds -gt 0) { $DurationSeconds } else { $null }
    ffmpeg = $ffmpeg.Source
    ffmpeg_arguments = $arguments
    ffmpeg_exit_code = $exitCode
    sha256 = $null
    bytes = $null
    ffprobe = $null
}

if (Test-Path -LiteralPath $fullOutput) {
    $item = Get-Item -LiteralPath $fullOutput
    $metadata.bytes = $item.Length
    $metadata.sha256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $fullOutput).Hash.ToLowerInvariant()
    if ($null -ne $ffprobe) {
        $probeText = & $ffprobe.Source -v error -show_format -show_streams -of json -- $fullOutput
        if ($LASTEXITCODE -eq 0 -and $probeText) {
            $metadata.ffprobe = $probeText | ConvertFrom-Json
        }
    }
}

$metadata | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath $metadataPath -Encoding utf8NoBOM

if ($exitCode -ne 0) {
    throw "ffmpeg failed with exit code $exitCode; metadata saved to $metadataPath"
}

Write-Host "Capture finalized. SHA-256: $($metadata.sha256)"
Write-Host "Metadata: $metadataPath"
