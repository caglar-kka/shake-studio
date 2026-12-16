@echo off
rem Liest Bilder aus "bilder-original" und speichert sie als JPEG (hoechstens 1200 px breit)
rem nach "src\bilder\rezepte". Braucht nur Windows (PowerShell und System.Drawing).
setlocal
set "BILDER_CMD=%~f0"
powershell -NoProfile -Command "iex (([IO.File]::ReadAllText($env:BILDER_CMD) -split '(?m)^#PS#\r?$')[1])"
set "ERGEBNIS=%errorlevel%"
pause
exit /b %ERGEBNIS%
#PS#
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $env:BILDER_CMD
$quelle = Join-Path $root 'bilder-original'
$ziel = Join-Path $root 'src\bilder\rezepte'
New-Item -ItemType Directory -Force -Path $quelle, $ziel | Out-Null

$rezepte = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $root 'src\inhalte\rezepte.json') | ConvertFrom-Json
$namen = @($rezepte.recipes | ForEach-Object { $_.id }) + 'start'

$dateien = @(Get-ChildItem -LiteralPath $quelle -File)
if ($dateien.Count -eq 0) { Write-Host "Keine Dateien in $quelle"; exit 0 }

$jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$optionen = New-Object System.Drawing.Imaging.EncoderParameters 1
$optionen.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]85)

$fehler = 0
$fertig = @{}
foreach ($datei in $dateien) {
  $name = $datei.BaseName.ToLowerInvariant()
  if (@('.jpg', '.jpeg', '.png', '.bmp') -notcontains $datei.Extension.ToLowerInvariant()) {
    Write-Host "FEHLER $($datei.Name): Format nicht lesbar. Bitte als PNG oder JPG speichern."
    $fehler++
    continue
  }
  if ($namen -notcontains $name) {
    Write-Host "FEHLER $($datei.Name): Name ist keine Rezept-ID und nicht 'start'."
    $fehler++
    continue
  }
  if ($fertig.ContainsKey($name)) {
    Write-Host "FEHLER $($datei.Name): '$name' gibt es doppelt ($($fertig[$name]))."
    $fehler++
    continue
  }

  $bild = $null; $neu = $null; $flaeche = $null
  try {
    $bild = [System.Drawing.Image]::FromFile($datei.FullName)
    # Drehung aus den Kameradaten anwenden (EXIF 0x0112), sonst liegt das Foto quer.
    if ($bild.PropertyIdList -contains 0x0112) {
      $drehung = @{ 3 = 'Rotate180FlipNone'; 6 = 'Rotate90FlipNone'; 8 = 'Rotate270FlipNone' }
      $wert = [int]$bild.GetPropertyItem(0x0112).Value[0]
      if ($drehung.ContainsKey($wert)) { $bild.RotateFlip($drehung[$wert]) }
    }
    $breite = [Math]::Min(1200, $bild.Width)
    $hoehe = [int][Math]::Round($bild.Height * $breite / $bild.Width)
    $neu = New-Object System.Drawing.Bitmap $breite, $hoehe
    $flaeche = [System.Drawing.Graphics]::FromImage($neu)
    $flaeche.Clear([System.Drawing.Color]::White)
    $flaeche.InterpolationMode = 'HighQualityBicubic'
    $flaeche.PixelOffsetMode = 'HighQuality'
    $flaeche.DrawImage($bild, 0, 0, $breite, $hoehe)
    $neu.Save((Join-Path $ziel "$name.jpg"), $jpeg, $optionen)
    $fertig[$name] = $datei.Name
    Write-Host "OK     $($datei.Name) -> $name.jpg ($breite x $hoehe)"
  } catch {
    Write-Host "FEHLER $($datei.Name): $($_.Exception.Message)"
    $fehler++
  } finally {
    if ($flaeche) { $flaeche.Dispose() }
    if ($neu) { $neu.Dispose() }
    if ($bild) { $bild.Dispose() }
  }
}
Write-Host "$($fertig.Count) Bilder gespeichert, $fehler Fehler."
if ($fehler -gt 0) { exit 1 }
exit 0
