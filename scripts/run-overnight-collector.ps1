param([string]$ExistingBatch = '', [switch]$Retry)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$logs = Join-Path $root 'collector\runs\scheduled'
$null = New-Item -Path $logs -ItemType Directory -Force
$today = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([datetime]::UtcNow, 'Central Standard Time').Date
$date = $today.ToString('yyyy-MM-dd')
$log = Join-Path $logs ($date + '.log')
$marker = Join-Path $logs ($date + '.ok')
$auditMarker = Join-Path $logs ($date + '.reviewed')
$auditReport = Join-Path $logs 'source-report.html'
$origin = ([string]$env:LIBRARY_LOOP_ORIGIN).TrimEnd('/')
if (-not [Uri]::IsWellFormedUriString($origin, [UriKind]::Absolute) -or $origin -notmatch '^https://[^/?#@]+$') {
  throw 'Set LIBRARY_LOOP_ORIGIN to the HTTPS origin of your calendar.'
}
$lock = New-Object System.Threading.Mutex($false, 'Local\LibraryLoop60457Daily')
try { $got = $lock.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $got = $true }
if (-not $got) { exit 0 }
function Write-CalendarStatus([string]$line) {
  $line = (Get-Date -Format o) + ' ' + $line
  Add-Content -LiteralPath $log -Value $line -Encoding UTF8
  Write-Output $line
}
function Update-SourceReport {
  $checker = Join-Path $PSScriptRoot 'audit-calendar.mjs'
  Write-CalendarStatus 'Checking the published calendar against the source directory.'
  & $node $checker $date | ForEach-Object { Write-CalendarStatus $_ }
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $auditReport)) {
    throw 'Source report could not be verified.'
  }
  Set-Content -LiteralPath $auditMarker -Value (Get-Date -Format o)
}
try {
  $node = (Get-Command node.exe -ErrorAction Stop).Source
  if ($Retry -and (Test-Path -LiteralPath $marker)) {
    if ((Test-Path -LiteralPath $auditMarker) -and (Test-Path -LiteralPath $auditReport)) {
      Write-CalendarStatus 'Collection and source review already completed.'
    } else {
      try { Update-SourceReport } catch {
        Write-CalendarStatus 'Collection complete. Source report still needs review.'
        exit 1
      }
    }
    exit 0
  }
  $token = $env:LIBRARY_LOOP_INGEST_TOKEN
  if ([string]::IsNullOrWhiteSpace($token)) { throw 'Set LIBRARY_LOOP_INGEST_TOKEN for this installation.' }
  $env:LIBRARY_LOOP_INGEST_TOKEN = $null
  Set-Location -LiteralPath $root
  $failed = 0
  if (-not (Test-Path (Join-Path $logs ($date + '.browser')))) {
    try {
      $env:LIBRARY_LOOP_INGEST_TOKEN = $token
      $env:LIBRARY_LOOP_INGEST_URL = $origin + '/api/collector/ingest'
      if ($ExistingBatch) {
        $argsList = @('collector/upload.mjs', $ExistingBatch)
      } else {
        $argsList = @('collector/run.mjs','--upload')
      }
      & $node @argsList
      if ($LASTEXITCODE -ne 0) { throw 'Upload failed' }
      Set-Content -LiteralPath (Join-Path $logs ($date + '.browser')) -Value (Get-Date -Format o)
      Write-CalendarStatus 'Browser batch accepted.'
    } catch {
      Write-CalendarStatus 'Browser update failed. Continuing with the independent feed update.'
      $failed = 1
    } finally { Remove-Item Env:\LIBRARY_LOOP_INGEST_TOKEN -ErrorAction SilentlyContinue }
  }
  if (-not (Test-Path (Join-Path $logs ($date + '.feeds')))) {
    $client = $null
    try {
      Add-Type -AssemblyName System.Net.Http
      $handler = New-Object System.Net.Http.HttpClientHandler
      $handler.AllowAutoRedirect = $false
      $client = New-Object System.Net.Http.HttpClient($handler)
      $client.Timeout = [timespan]::FromMinutes(6)
      $client.DefaultRequestHeaders.Authorization = [System.Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer', $token)
      $uri = $origin + '/api/events?start=' + $date + '&days=60&refresh=1'
      $result = $client.GetAsync($uri).GetAwaiter().GetResult()
      Write-CalendarStatus ('Structured feed update returned HTTP ' + [int]$result.StatusCode)
      if (-not $result.IsSuccessStatusCode) { throw 'No refresh receipt' }
      $data = $result.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json
      if ($data.persisted -ne $true -or $data.window.start -ne $date -or $data.window.end -ne $today.AddDays(59).ToString('yyyy-MM-dd') -or $data.events.Count -eq 0) { throw 'Unconfirmed dates or count' }
      Write-CalendarStatus ('Saved ' + $data.events.Count + ' listings through ' + $data.window.end + '. Sources responded ' + $data.sourceStatus.connected + ' of ' + $data.sourceStatus.attempted)
      Set-Content -LiteralPath (Join-Path $logs ($date + '.feeds')) -Value (Get-Date -Format o)
    } catch {
      Write-CalendarStatus ('Feed update unconfirmed at line ' + $_.InvocationInfo.ScriptLineNumber + ' (' + $_.Exception.GetType().Name + ').')
      $failed = 1
    } finally { if($client) { $client.Dispose() } }
  }
  if (-not $failed) {
    Set-Content -LiteralPath $marker -Value (Get-Date -Format o)
    try { Update-SourceReport } catch {
      Write-CalendarStatus 'Collection complete. Source report still needs review.'
      $failed = 1
    }
  }
  exit $failed
} finally { $lock.ReleaseMutex(); $lock.Dispose() }
