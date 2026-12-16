# Proves the app's own storage path on a real Windows machine:
#   1. start the app in self-test mode: the console opens, a payment is queued
#      with the payment route cut off, and the queue is read back from SQLite;
#   2. close it and start it again: the queue has to come back from the database,
#      which is what survives a crash, a power cut or a Windows update.
$ErrorActionPreference = 'Stop'

$dir = Join-Path $env:ProgramFiles 'Tatweer SAS'
$exe = Get-ChildItem $dir -Filter *.exe | Select-Object -First 1
$dataDir = Join-Path $env:APPDATA 'com.tatweer.sas.desktop'
$log = Join-Path $dataDir 'desktop.log'
$db = Join-Path $dataDir 'tatweer.db'
Remove-Item $log -ErrorAction SilentlyContinue
Remove-Item $db -ErrorAction SilentlyContinue

function Wait-ForLine([string]$pattern, [int]$seconds) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 3
    if (Test-Path $log) {
      $t = Get-Content $log -Raw
      if ($t -match $pattern) { return $t }
    }
  }
  $last = ''
  if (Test-Path $log) { $last = Get-Content $log -Raw }
  return $last
}

Write-Host '--- first run: offline collection into SQLite ---'
$first = Start-Process $exe.FullName -ArgumentList '--selftest' -PassThru
$text = Wait-ForLine 'selftest-done|selftest-failed|selftest-unavailable' 150
Write-Host $text
Stop-Process -Id $first.Id -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 5
if (Test-Path $db) { Copy-Item $db (Join-Path $PWD 'tatweer-after-first-run.db') }
$dbSize = 0
if (Test-Path $db) { $dbSize = (Get-Item $db).Length }
Write-Host ("database after the first run: exists={0} size={1}" -f (Test-Path $db), $dbSize)

Write-Host '--- second run: the queue has to come back from SQLite ---'
Remove-Item $log -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2
$second = Start-Process $exe.FullName -ArgumentList '--selftest-verify' -PassThru
$text2 = Wait-ForLine 'verify-done|verify-failed' 120
Write-Host $text2
Stop-Process -Id $second.Id -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 3
if (Test-Path $db) { Copy-Item $db (Join-Path $PWD 'tatweer-after-restart.db') }
$text2 | Out-File -FilePath (Join-Path $PWD 'selftest-desktop-log.txt') -Encoding utf8

if ($text -notmatch 'selftest-done') { throw 'the app never finished the offline collection step' }
if ($text -notmatch 'rows_in_sqlite=1') { throw 'the queued payment is not in SQLite' }
if ($text2 -notmatch 'verify-done pending=1 rows_in_sqlite=1') { throw 'the queue did not come back from SQLite after the restart' }
Write-Host 'offline payment proof passed: queued offline, written to SQLite, restored after a restart'
