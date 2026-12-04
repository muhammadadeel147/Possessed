# Generates the voiceover with the voices built into Windows (self-made audio,
# no third-party recordings). One WAV per reader line and per narration
# sentence, plus video-out/durations.json with each clip's length in ms.
# Usage: powershell -File scripts/video/voice.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$out = Join-Path $root 'video-out'
$audio = Join-Path $out 'audio'
New-Item -ItemType Directory -Force $audio | Out-Null
$data = Get-Content (Join-Path $out 'scenes.json') -Raw | ConvertFrom-Json

$narratorVoice = 'Microsoft Zira Desktop'
$readerVoice = 'Microsoft David Desktop'

function Speak([string]$voice, [int]$rate, [string]$text, [string]$file) {
  $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
  $s.SelectVoice($voice)
  $s.Rate = $rate
  $fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(44100, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
  $s.SetOutputToWaveFile($file, $fmt)
  $s.Speak($text)
  $s.Dispose()
  $bytes = (Get-Item $file).Length - 44
  return [int]($bytes / (44100 * 2) * 1000)
}

$durations = @{}
foreach ($scene in $data.scenes) {
  $d = @{ reader = @(); narration = @() }
  $i = 0
  foreach ($line in @($scene.reader)) {
    if (-not $line) { continue }
    $d.reader += Speak $readerVoice 3 $line (Join-Path $audio "$($scene.id)-reader-$i.wav")
    $i++
  }
  $i = 0
  foreach ($sentence in $scene.narration) {
    $d.narration += Speak $narratorVoice 0 $sentence (Join-Path $audio "$($scene.id)-n-$i.wav")
    $i++
  }
  $durations[$scene.id] = $d
  Write-Output "$($scene.id): narration $([int](($d.narration | Measure-Object -Sum).Sum / 1000)) s"
}
$durations | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $out 'durations.json') -Encoding utf8

