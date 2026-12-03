# 启动「公网可访问」的 Global Vertical CRM
#  - 本机 Next.js 服务监听 0.0.0.0:3000
#  - cloudflared 反向隧道生成 https://xxx.trycloudflare.com 公网地址
#  - 页面有登录门禁：账号 GlobalVertical / 密码 GlobalVertical
#
# 用法（项目目录，保持窗口打开）：
#   powershell -ExecutionPolicy Bypass -File scripts/start-public.ps1
param([int]$Port = 3000)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$logDir = Join-Path $root 'storage\logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$tunnelLog = Join-Path $logDir 'cloudflared.err.log'
$tunnelOut = Join-Path $logDir 'cloudflared.out.log'
$serverOut = Join-Path $logDir 'server.out.log'
$serverErr = Join-Path $logDir 'server.err.log'

Write-Host ''
Write-Host '=== Global Vertical CRM · 公网访问启动 ===' -ForegroundColor Cyan

# 1) 依赖 cloudflared
$cloudflared = Join-Path $root 'tools\cloudflared.exe'
if (-not (Test-Path $cloudflared)) {
  Write-Host '首次运行：下载 cloudflared…' -ForegroundColor Yellow
  New-Item -ItemType Directory -Force -Path (Join-Path $root 'tools') | Out-Null
  $ProgressPreference = 'SilentlyContinue'
  Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile $cloudflared -UseBasicParsing
}

# 2) 生产构建检查
if (-not (Test-Path '.next\BUILD_ID')) {
  Write-Host '没有生产构建，先执行 npm run build…' -ForegroundColor Yellow
  npm run build
}

# 3) 已运行的 3000 端口先停掉
$listeners = netstat -ano | Select-String ":$Port\s" | Select-String 'LISTENING'
foreach ($line in $listeners) {
  $parts = ($line.ToString().Trim() -split '\s+')
  $target = [int]$parts[-1]
  Stop-Process -Id $target -Force -ErrorAction SilentlyContinue
  Write-Host "已停止旧的 3000 端口进程 $target"
}
Start-Sleep -Seconds 1

# 4) 启动 Next.js（后台）
Write-Host '启动网站服务…'
$server = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "npx next start -H 0.0.0.0 -p $Port" -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput $serverOut -RedirectStandardError $serverErr
Start-Sleep -Seconds 6
try {
  Invoke-RestMethod -Uri "http://localhost:$Port/api/health" -TimeoutSec 15 | Out-Null
  Write-Host "网站服务已就绪：http://localhost:$Port" -ForegroundColor Green
} catch {
  Write-Host '网站服务启动失败，请查看 storage/logs/server.err.log' -ForegroundColor Red
  exit 1
}

# 5) 启动公网隧道
if (Test-Path $tunnelLog) { Remove-Item $tunnelLog -Force -ErrorAction SilentlyContinue }
if (Test-Path $tunnelOut) { Remove-Item $tunnelOut -Force -ErrorAction SilentlyContinue }
Write-Host '建立公网隧道（约 5-10 秒）…'
$tunnel = Start-Process -FilePath $cloudflared -ArgumentList 'tunnel', '--url', "http://localhost:$Port", '--no-autoupdate' -PassThru -WindowStyle Hidden -RedirectStandardError $tunnelLog -RedirectStandardOutput $tunnelOut

$publicUrl = $null
foreach ($attempt in 1..30) {
  Start-Sleep -Seconds 2
  $candidates = @()
  if (Test-Path $tunnelLog) { $candidates += Select-String -Path $tunnelLog -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -ErrorAction SilentlyContinue }
  if (Test-Path $tunnelOut) { $candidates += Select-String -Path $tunnelOut -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -ErrorAction SilentlyContinue }
  if ($candidates.Count -gt 0) {
    $publicUrl = [regex]::Match($candidates[-1].Line, 'https://[a-z0-9-]+\.trycloudflare\.com').Value
    break
  }
}

Write-Host ''
if ($publicUrl) {
  Write-Host '============================================================' -ForegroundColor Green
  Write-Host ' 公网地址：' $publicUrl -ForegroundColor Cyan
  Write-Host ' 登录账号：GlobalVertical' -ForegroundColor White
  Write-Host ' 登录密码：GlobalVertical' -ForegroundColor White
  Write-Host " 同一 WiFi 也可访问：http://192.168.0.131:$Port" -ForegroundColor Gray
  Write-Host '============================================================' -ForegroundColor Green
} else {
  Write-Host '隧道地址未解析出来，请查看 storage/logs/cloudflared.log' -ForegroundColor Yellow
}

Write-Host ''
Write-Host '保持此窗口打开；关闭窗口会停止公网访问。' -ForegroundColor Yellow
Write-Host '按 Ctrl+C 可同时停止网站与隧道。'
try { Wait-Process -Id $tunnel.Id } finally {
  Stop-Process -Id $tunnel.Id -Force -ErrorAction SilentlyContinue
  Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
}
