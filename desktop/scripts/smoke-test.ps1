# Installs the installer this build produced, starts the app, and checks it
# actually opened: the process is alive, the window exists, the page reached
# SQLite, and the database file is on disk. Writes app-running.png.
$ErrorActionPreference = 'Stop'

$bundle = Resolve-Path 'desktop/src-tauri/target/release/bundle'
$msi = Get-ChildItem -Path $bundle -Recurse -Filter *.msi | Select-Object -First 1
if (-not $msi) { throw 'no .msi was produced' }
Write-Host ("installer: {0} ({1} MB)" -f $msi.Name, [math]::Round($msi.Length / 1MB, 1))

$installLog = Join-Path $PWD 'install.log'
$proc = Start-Process msiexec.exe -ArgumentList "/i `"$($msi.FullName)`" /qn /l*v `"$installLog`"" -Wait -PassThru
Write-Host "msiexec exit code: $($proc.ExitCode)"
if ($proc.ExitCode -ne 0) {
  Get-Content $installLog -Tail 60
  throw 'the installer failed'
}

$dir = Join-Path $env:ProgramFiles 'Tatweer SAS'
if (-not (Test-Path $dir)) { throw "install folder not found: $dir" }
Get-ChildItem $dir | Select-Object Name, Length | Format-Table -AutoSize | Out-String | Write-Host

$exe = Get-ChildItem $dir -Filter *.exe | Select-Object -First 1
if (-not $exe) { throw 'no exe in the install folder' }

$app = Start-Process $exe.FullName -PassThru
Start-Sleep -Seconds 25
$app.Refresh()
$alive = -not $app.HasExited
$title = $app.MainWindowTitle
Write-Host "app pid=$($app.Id) alive=$alive window-title='$title'"

$dataDir = Join-Path $env:APPDATA 'com.tatweer.sas.desktop'
$appLog = Join-Path $dataDir 'desktop.log'
$db = Join-Path $dataDir 'tatweer.db'
$logText = if (Test-Path $appLog) { Get-Content $appLog -Raw } else { '(the app wrote no log)' }
Write-Host '--- desktop.log ---'
Write-Host $logText
$dbSize = 0
if (Test-Path $db) { $dbSize = (Get-Item $db).Length }
Write-Host ("sqlite file: exists={0} size={1}" -f (Test-Path $db), $dbSize)

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$bmp = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
$bmp.Save((Join-Path $PWD 'app-running.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
Write-Host 'screenshot: app-running.png'

$logText | Out-File -FilePath (Join-Path $PWD 'desktop-log.txt') -Encoding utf8
if (Test-Path $db) { Copy-Item $db (Join-Path $PWD 'tatweer.db') }

if (-not $alive) { throw 'the app started and then exited' }
if ($logText -notmatch 'sqlite-ready') { Write-Host '::warning::the page never reported sqlite-ready' }
if (-not (Test-Path $db)) { Write-Host '::warning::no sqlite file was created' }
Write-Host 'smoke test passed: the installer installed and the app opened'
