# Retries enabling Tailscale Funnel until the tailnet admin has approved it,
# then writes the permanent public URL to ..\artifacts\permanent-url.txt
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$ts = 'C:\Program Files\Tailscale\tailscale.exe'
$log = Join-Path $root 'storage\logs\tailscale-funnel.log'
$out = Join-Path $root '..\artifacts\permanent-url.txt'
New-Item -ItemType Directory -Force -Path (Split-Path $log) | Out-Null
New-Item -ItemType Directory -Force -Path (Split-Path $out) | Out-Null

function Log([string]$message) {
  $line = "$(Get-Date -Format 'HH:mm:ss') $message"
  Add-Content -Path $log -Value $line
  Write-Host $line
}

for ($i = 1; $i -le 120; $i++) {
  $result = & $ts funnel --bg 3000 2>&1
  $code = $LASTEXITCODE
  if ($code -eq 0) {
    $json = (& $ts status --json) | ConvertFrom-Json
    $dnsName = $json.Self.DNSName.TrimEnd('.')
    $url = "https://$dnsName"
    Set-Content -Path $out -Value $url -Encoding UTF8
    Log "funnel enabled: $url"
    exit 0
  }
  if ($i -eq 1) {
    $result | ForEach-Object { Log $_ }
    Log 'waiting for Funnel approval in Tailscale admin...'
  }
  Start-Sleep -Seconds 10
}

Log 'Funnel still not enabled after 20 minutes'
exit 1
