# Proves the auto-update works end to end on a real Windows machine:
# installs the previous published version, starts it, and waits for the app to
# find the release this run just published, install it and restart on it.
param(
  [string]$PreviousMsiUrl = 'https://github.com/engmostfa25-maker/sastatwer/releases/download/desktop-v1.0.1/Tatweer.SAS_1.0.1_x64_en-US.msi',
  [string]$ExpectVersion = '1.0.2'
)
$ErrorActionPreference = 'Stop'

# The app checks for updates the second it starts, and GitHub's 'latest release'
# can still be the previous one for a minute after a release is created. Wait
# for the feed to name the new version before installing anything.
$feed = 'https://github.com/engmostfa25-maker/sastatwer/releases/latest/download/latest.json'
$deadline = (Get-Date).AddSeconds(240)
$feedVersion = ''
while ((Get-Date) -lt $deadline) {
  try {
    $json = Invoke-RestMethod -Uri $feed -Headers @{ 'Cache-Control' = 'no-cache' } -UseBasicParsing
    $feedVersion = $json.version
    if ($feedVersion -eq $ExpectVersion) { break }
  } catch { }
  Write-Host "feed still says '$feedVersion', waiting for $ExpectVersion"
  Start-Sleep -Seconds 15
}
Write-Host "update feed version: $feedVersion"
if ($feedVersion -ne $ExpectVersion) { throw "the update feed never offered $ExpectVersion (last: $feedVersion)" }

$msi = Join-Path $PWD 'previous.msi'
Write-Host "downloading the previous build: $PreviousMsiUrl"
Invoke-WebRequest -Uri $PreviousMsiUrl -OutFile $msi -UseBasicParsing
Write-Host ("previous installer: {0} MB" -f [math]::Round((Get-Item $msi).Length / 1MB, 1))

$install = Start-Process msiexec.exe -ArgumentList "/i `"$msi`" /qn" -Wait -PassThru
if ($install.ExitCode -ne 0) { throw "installing the previous build failed: $($install.ExitCode)" }

$dir = Join-Path $env:ProgramFiles 'Tatweer SAS'
$exe = Get-ChildItem $dir -Filter *.exe | Select-Object -First 1
$before = (Get-Item $exe.FullName).VersionInfo.ProductVersion
Write-Host "installed version before the update: $before"

$log = Join-Path $env:APPDATA 'com.tatweer.sas.desktop\desktop.log'
Remove-Item $log -ErrorAction SilentlyContinue

# GitHub's 'latest release' redirect is cached for a few minutes, so the app can
# still be handed the previous feed on its first check. Start it, and if it says
# it is up to date, close it and try again: that is what a real machine does when
# it is opened the next morning.
$installedUpdate = $false
for ($attempt = 1; $attempt -le 4; $attempt++) {
  Write-Host "attempt $attempt"
  $app = Start-Process $exe.FullName -PassThru
  $deadline = (Get-Date).AddSeconds(150)
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 5
    if (Test-Path $log) {
      $text = Get-Content $log -Raw
      if ($text -match 'update installed, restarting') { $installedUpdate = $true; break }
      if ($text -match 'update install failed') { break }
    }
  }
  if ($installedUpdate) { break }
  Stop-Process -Id $app.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 60
}

# give the restarted app time to write its own start line
Start-Sleep -Seconds 20
$logText = if (Test-Path $log) { Get-Content $log -Raw } else { '(no log)' }
Write-Host '--- desktop.log ---'
Write-Host $logText

$after = (Get-Item $exe.FullName).VersionInfo.ProductVersion
Write-Host "installed version after the update: $after"
$logText | Out-File -FilePath (Join-Path $PWD 'update-desktop-log.txt') -Encoding utf8

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$bmp = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
$bmp.Save((Join-Path $PWD 'after-update.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()

if (-not $installedUpdate) { throw 'the app never reported installing the update within four minutes' }
if ($logText -notmatch "start version=$([regex]::Escape($ExpectVersion))") { throw "the restarted app did not come up as $ExpectVersion" }
Write-Host "update proof passed: $before -> $after"
