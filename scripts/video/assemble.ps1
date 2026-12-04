# Joins the recorded clips and the voiceover into video-out/possessed-demo.mp4,
# and writes matching captions (possessed-demo.srt). Needs ffmpeg on PATH.
# Usage: powershell -File scripts/video/assemble.ps1
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$out = Join-Path $root 'video-out'
$audio = Join-Path $out 'audio'
$clips = Join-Path $out 'clips'
$data = Get-Content (Join-Path $out 'scenes.json') -Raw | ConvertFrom-Json
$dur = Get-Content (Join-Path $out 'durations.json') -Raw | ConvertFrom-Json
$marks = Get-Content (Join-Path $out 'marks.json') -Raw | ConvertFrom-Json
$gap = [int]$data.sentenceGapMs
$tail = [int]$data.tailMs

$clipScenes = [ordered]@{
  A = @('01-cold-open'); B = @('02-title'); C = @('03-spirits', '04-void', '05-exorcism', '06-after')
  D = @('07-grimoire'); E = @('08-kiro'); F = @('09-end')
}

function SceneTimeline($scene) {
  $d = $dur.($scene.id)
  $narr = @($d.narration)
  $readerCount = @($scene.reader | Where-Object { $_ }).Count
  $t = $readerCount * [int]$scene.readerGapMs + [int]$scene.leadMs
  $starts = @()
  for ($i = 0; $i -lt $narr.Count; $i++) {
    $starts += $t
    $t += [int]$narr[$i]
    if ($i -lt $narr.Count - 1) { $t += $gap }
  }
  return @{ starts = $starts; narr = $narr; length = $t + $tail; readerCount = $readerCount }
}

function SrtTime([double]$ms) {
  $ts = [TimeSpan]::FromMilliseconds($ms)
  return '{0:00}:{1:00}:{2:00},{3:000}' -f [int][Math]::Floor($ts.TotalHours), $ts.Minutes, $ts.Seconds, $ts.Milliseconds
}

$parts = @()
$srt = @()
$cue = 1
$global = 0.0
foreach ($clip in $clipScenes.Keys) {
  $inputs = @('-ss', ([double]$marks.$clip / 1000).ToString([Globalization.CultureInfo]::InvariantCulture), '-i', (Join-Path $clips "$clip.webm"))
  $filters = @()
  $labels = @()
  $n = 1
  $offset = 0
  foreach ($id in $clipScenes[$clip]) {
    $scene = $data.scenes | Where-Object { $_.id -eq $id }
    $tl = SceneTimeline $scene
    for ($r = 0; $r -lt $tl.readerCount; $r++) {
      $at = $offset + $r * [int]$scene.readerGapMs
      $inputs += @('-i', (Join-Path $audio "$id-reader-$r.wav"))
      $filters += "[$($n):a]adelay=$($at)|$($at)[a$n]"
      $labels += "[a$n]"
      $srt += "$cue`n$(SrtTime ($global + $at)) --> $(SrtTime ($global + $at + [int]$scene.readerGapMs - 100))`n[Screen reader] $($scene.reader[$r])`n"
      $cue++; $n++
    }
    for ($i = 0; $i -lt $tl.narr.Count; $i++) {
      $at = $offset + $tl.starts[$i]
      $inputs += @('-i', (Join-Path $audio "$id-n-$i.wav"))
      $filters += "[$($n):a]adelay=$($at)|$($at)[a$n]"
      $labels += "[a$n]"
      $srt += "$cue`n$(SrtTime ($global + $at)) --> $(SrtTime ($global + $at + [int]$tl.narr[$i]))`n$($scene.narration[$i])`n"
      $cue++; $n++
    }
    $offset += $tl.length
  }
  $len = $offset / 1000.0
  $lenS = $len.ToString([Globalization.CultureInfo]::InvariantCulture)
  $fadeOut = ($len - 0.35).ToString([Globalization.CultureInfo]::InvariantCulture)
  $mix = ($filters -join ';') + ";$($labels -join '')amix=inputs=$($labels.Count):normalize=0,apad[aout]"
  $video = "[0:v]fps=30,scale=1280:720:flags=lanczos,format=yuv420p,tpad=stop_mode=clone:stop_duration=5,fade=t=in:st=0:d=0.35,fade=t=out:st=$($fadeOut):d=0.35[vout]"
  $part = Join-Path $out "part-$clip.mp4"
  & ffmpeg -y -loglevel error @inputs -filter_complex "$video;$mix" -map '[vout]' -map '[aout]' -t $lenS -c:v libx264 -preset medium -crf 20 -c:a aac -b:a 160k -ar 44100 -ac 2 $part
  if ($LASTEXITCODE -ne 0) { throw "ffmpeg failed on clip $clip" }
  $parts += $part
  $global += $offset
  Write-Output ("part {0}: {1:N1} s" -f $clip, $len)
}

$listFile = Join-Path $out 'parts.txt'
($parts | ForEach-Object { "file '$($_ -replace '\\', '/')'" }) | Set-Content $listFile -Encoding ascii
$final = Join-Path $out 'possessed-demo.mp4'
& ffmpeg -y -loglevel error -f concat -safe 0 -i $listFile -c copy -movflags +faststart $final
if ($LASTEXITCODE -ne 0) { throw 'ffmpeg concat failed' }
($srt -join "`n") | Set-Content (Join-Path $out 'possessed-demo.srt') -Encoding utf8
Write-Output ("Wrote {0} ({1:N1} s) and possessed-demo.srt" -f $final, ($global / 1000))
