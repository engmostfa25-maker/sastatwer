<#
  Installs the reception-camera bridge on the gym's reception PC.

  It copies the bridge next to its config in ProgramData, fetches ffmpeg if it is
  missing, writes bridge.config.json with the device key, and registers a
  scheduled task that starts the bridge when the machine boots (so a restart
  brings the camera back without anyone touching it).

  Run in PowerShell as Administrator:
    .\install-windows.ps1 -DeviceKey "cam_dev_..." -SystemUrl "https://sas-dusky.vercel.app"
#>
param(
  [Parameter(Mandatory = $true)][string]$DeviceKey,
  [Parameter(Mandatory = $true)][string]$SystemUrl,
  [string]$SourcePath = $PSScriptRoot,
  [int]$Port = 8787,
  [switch]$SkipFfmpegDownload
)

$ErrorActionPreference = 'Stop'
$installDir = Join-Path $env:ProgramData 'tatweer-camera'
$taskName = 'TatweerCameraBridge'

Write-Host "Installing the bridge into $installDir"
New-Item -ItemType Directory -Force -Path $installDir | Out-Null

# 1. the bridge itself: the exe when the installer shipped one, else the script
$exeSource = Join-Path $SourcePath 'camera-bridge.exe'
$scriptSource = Join-Path $SourcePath 'camera-bridge.mjs'
if (Test-Path $exeSource) {
  Copy-Item $exeSource (Join-Path $installDir 'camera-bridge.exe') -Force
  $launcher = Join-Path $installDir 'camera-bridge.exe'
  Write-Host "Bridge binary copied."
} elseif (Test-Path $scriptSource) {
  Copy-Item $scriptSource (Join-Path $installDir 'camera-bridge.mjs') -Force
  $node = (Get-Command node -ErrorAction SilentlyContinue).Source
  if (-not $node) { throw "camera-bridge.exe is missing and Node.js is not installed. Ship the exe, or install Node 18+." }
  $launcher = $node
  Write-Host "Bridge script copied, will run under Node at $node"
} else {
  throw "Neither camera-bridge.exe nor camera-bridge.mjs was found in $SourcePath"
}

# 2. ffmpeg: the bridge uses it to pull a frame out of the camera
$ffmpegExe = Join-Path $installDir 'ffmpeg.exe'
if (-not (Test-Path $ffmpegExe) -and -not $SkipFfmpegDownload) {
  Write-Host "Downloading ffmpeg (one time, needs internet)..."
  $zip = Join-Path $env:TEMP 'ffmpeg-release-essentials.zip'
  try {
    Invoke-WebRequest -Uri 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip' -OutFile $zip -UseBasicParsing
    $extract = Join-Path $env:TEMP 'ffmpeg-extract'
    if (Test-Path $extract) { Remove-Item $extract -Recurse -Force }
    Expand-Archive -Path $zip -DestinationPath $extract -Force
    $found = Get-ChildItem -Path $extract -Filter 'ffmpeg.exe' -Recurse | Select-Object -First 1
    if ($found) { Copy-Item $found.FullName $ffmpegExe -Force; Write-Host "ffmpeg installed." }
  } catch {
    Write-Warning "ffmpeg download failed: $($_.Exception.Message). Put ffmpeg.exe in $installDir by hand."
  }
}

# 3. config with the device key
$config = [ordered]@{
  systemUrl  = $SystemUrl.TrimEnd('/')
  deviceKey  = $DeviceKey
  port       = $Port
  ffmpegPath = if (Test-Path $ffmpegExe) { $ffmpegExe } else { 'ffmpeg' }
}
$configPath = Join-Path $installDir 'bridge.config.json'
$config | ConvertTo-Json | Set-Content -Path $configPath -Encoding UTF8
Write-Host "Config written to $configPath"

# 4. start with the machine, and start now
$arguments = if ($launcher -like '*node.exe') {
  "`"$(Join-Path $installDir 'camera-bridge.mjs')`""
} else {
  ""
}
$action = New-ScheduledTaskAction -Execute $launcher -Argument $arguments -WorkingDirectory $installDir
$trigger = New-ScheduledTaskTrigger -AtStartup
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Days 0)
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Write-Host "Scheduled task '$taskName' registered: starts at boot, restarts if it stops."

Start-ScheduledTask -TaskName $taskName
Start-Sleep -Seconds 3

try {
  $health = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/health" -TimeoutSec 10
  Write-Host "Bridge is up. connected=$($health.connected) lastError=$($health.lastError)"
} catch {
  Write-Warning "Bridge did not answer on port $Port yet. Check $installDir\bridge.log"
}

Write-Host ""
Write-Host "Next: open the camera screen in the system and press 'اختبار الاتصال'."
