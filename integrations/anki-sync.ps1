<#
  Propojeni Anki -> aplikace 2027 (Windows PowerShell 5.1+).
  Cte AnkiConnect pouze pro cteni a posila souhrny podle balicku.
  Token se uklada sifrovane (DPAPI) do profilu uzivatele, nikdy do tohoto souboru.

  Prvni spusteni:  powershell -ExecutionPolicy Bypass -File .\anki-sync.ps1 -Setup
  Dalsi spusteni:  powershell -ExecutionPolicy Bypass -File .\anki-sync.ps1
#>
param(
  [switch]$Setup,
  [string]$Endpoint = 'https://fsbuccsnbwxjxzshfndu.supabase.co/functions/v1/link-ingest',
  [string]$AnkiUrl = 'http://127.0.0.1:8765',
  [string]$TokenFile = (Join-Path $env:APPDATA 'os2027-link\anki-token.xml')
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

if ($Setup) {
  $dir = Split-Path $TokenFile
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
  $secure = Read-Host 'Vlozte token pro Anki z obrazovky Propojeni' -AsSecureString
  $secure | Export-Clixml -Path $TokenFile
  Write-Host 'Token je ulozeny.'
}
if (-not (Test-Path $TokenFile)) { throw 'Nejdriv spustte skript s prepinacem -Setup.' }
$secure = Import-Clixml -Path $TokenFile
$token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))

$allowed = @('deckNames', 'findCards', 'getNumCardsReviewedByDay', 'multi')
function Invoke-Anki([string]$action, $params = @{}) {
  if ($allowed -notcontains $action) { throw "Nepovolena akce $action" }
  $body = @{ action = $action; version = 6; params = $params } | ConvertTo-Json -Depth 8 -Compress
  $res = Invoke-RestMethod -Uri $AnkiUrl -Method Post -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 60
  if ($res.error) { throw "AnkiConnect: $($res.error)" }
  return ,$res.result
}

function Quote-Deck([string]$name) {
  $esc = $name.Replace('\', '\\').Replace('"', '\"').Replace('*', '\*').Replace('_', '\_')
  return 'deck:"' + $esc + '"'
}

$names = Invoke-Anki 'deckNames'
$decks = New-Object System.Collections.ArrayList
foreach ($name in $names) {
  $q = Quote-Deck $name
  # Jen karty primo v tomto balicku, aby se podbalicky nepocitaly dvakrat.
  $children = @($names | Where-Object { $_.StartsWith($name + '::') -and ($_.Substring($name.Length + 2) -notmatch '::') })
  foreach ($c in $children) { $q += ' -' + (Quote-Deck $c) }
  $queries = [ordered]@{
    total    = $q
    new      = "$q is:new"
    learning = "$q is:learn"
    young    = "$q is:review -is:learn prop:ivl<21"
    mature   = "$q is:review -is:learn prop:ivl>=21"
    due      = "$q is:due"
    reviewed = "$q rated:1"
  }
  $actions = @($queries.Values | ForEach-Object { @{ action = 'findCards'; version = 6; params = @{ query = $_ } } })
  $results = Invoke-Anki 'multi' @{ actions = $actions }
  $row = [ordered]@{ deck = $name }
  $i = 0
  foreach ($k in $queries.Keys) {
    $r = $results[$i]
    if ($r.error) { throw "AnkiConnect: $($r.error)" }
    $row[$k] = @($r.result).Count
    $i++
  }
  if ($row.total -gt 0) { [void]$decks.Add($row) }
}

$since = (Get-Date).AddDays(-14).ToString('yyyy-MM-dd')
$reviews = New-Object System.Collections.ArrayList
$byDay = Invoke-Anki 'getNumCardsReviewedByDay'
foreach ($pair in $byDay) {
  if ($pair[0] -ge $since -and [int]$pair[1] -gt 0) { [void]$reviews.Add(@{ day = [string]$pair[0]; count = [int]$pair[1] }) }
}

$payload = @{ source = 'anki'; decks = $decks.ToArray(); reviews = $reviews.ToArray() } | ConvertTo-Json -Depth 6 -Compress
$answer = Invoke-RestMethod -Uri $Endpoint -Method Post -Headers @{ 'x-link-token' = $token } -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -TimeoutSec 60
Write-Host ("Odeslano balicku: {0}, hodnot: {1}" -f $decks.Count, $answer.values)
