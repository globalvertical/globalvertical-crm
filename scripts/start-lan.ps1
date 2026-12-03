# 一键把 Global Vertical CRM 开放给同一 WiFi / 局域网的同事
# 用法（在项目目录执行，PowerShell 以管理员身份运行可自动放行防火墙）：
#   powershell -ExecutionPolicy Bypass -File scripts/start-lan.ps1
#   powershell -ExecutionPolicy Bypass -File scripts/start-lan.ps1 -Port 3000
param([int]$Port = 3000)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host ''
Write-Host '=== Global Vertical CRM · 局域网共享启动 ===' -ForegroundColor Cyan

# 1) 当前电脑在 WiFi 里的地址
$config = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -ne $null } | Select-Object -First 1
if (-not $config) {
  Write-Host '未找到已联网的网卡，请先连接 WiFi / 网线。' -ForegroundColor Red
  exit 1
}
$ip = $config.IPv4Address.IPAddress
$alias = $config.InterfaceAlias
Write-Host "网卡：$alias    本机地址：$ip"

# 2) 防火墙放行（需要管理员权限；已存在则跳过）
$ruleName = "GlobalVertical CRM $Port"
$existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
if (-not $existing) {
  try {
    New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Private,Domain | Out-Null
    Write-Host "已放行防火墙 TCP $Port" -ForegroundColor Green
  } catch {
    Write-Host "防火墙放行失败（需要管理员 PowerShell）。请手动执行：" -ForegroundColor Yellow
    Write-Host "  New-NetFirewallRule -DisplayName '$ruleName' -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Private,Domain" -ForegroundColor Yellow
  }
} else {
  Write-Host "防火墙规则已存在：$ruleName"
}

# 3) 生产构建检查
if (-not (Test-Path '.next\BUILD_ID')) {
  Write-Host ''
  Write-Host '还没有生产构建，先执行一次构建（约 3-8 分钟）…' -ForegroundColor Yellow
  npm run build
}

# 4) 启动（0.0.0.0 表示同一 WiFi 内所有设备都能访问）
Write-Host ''
Write-Host '启动中…（保持此窗口打开，关闭即停止网站）' -ForegroundColor Green
Write-Host "同事访问：http://$ip`:$Port" -ForegroundColor Cyan
Write-Host "本机访问：http://localhost:$Port"
Write-Host ''

$env:PORT = "$Port"
npx next start -H 0.0.0.0 -p $Port
