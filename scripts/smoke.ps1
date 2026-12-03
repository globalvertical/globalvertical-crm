# Global Vertical CRM — automated end-to-end acceptance script
# Server must be running (npm run dev / npm run start / docker compose up).
#   powershell -ExecutionPolicy Bypass -File scripts/smoke.ps1
#   powershell -File scripts/smoke.ps1 -BaseUrl http://localhost:3000 -Account GlobalVertical -Password GlobalVertical
#
# The script uses a dedicated "SMOKE-…" customer for all writes, so demo data
# (澳美 / 墨尔本 / 珀斯) is only read, never mutated.
param(
  [string]$BaseUrl = 'http://localhost:3000',
  [string]$Account = 'GlobalVertical',
  [string]$Password = 'GlobalVertical'
)

$ErrorActionPreference = 'Stop'
$script:Session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$script:Results = @()
$stamp = Get-Date -Format 'MMdd-HHmmss'
$script:TestCustomerId = $null

function Check([string]$Name, [scriptblock]$Test) {
  try {
    $detail = & $Test
    $script:Results += [pscustomobject]@{ Name = $Name; Pass = $true; Detail = $detail }
    Write-Host ("  [PASS] {0} — {1}" -f $Name, $detail) -ForegroundColor Green
  } catch {
    $script:Results += [pscustomobject]@{ Name = $Name; Pass = $false; Detail = $_.Exception.Message }
    Write-Host ("  [FAIL] {0} — {1}" -f $Name, $_.Exception.Message) -ForegroundColor Red
  }
}

function Invoke-Api([string]$Method, [string]$Path, $Body) {
  $params = @{
    Uri         = "$BaseUrl$Path"
    Method      = $Method
    WebSession  = $script:Session
    ErrorAction = 'Stop'
  }
  if ($null -ne $Body) {
    $params.ContentType = 'application/json; charset=utf-8'
    $params.Body = ($Body | ConvertTo-Json -Depth 8 -Compress)
  }
  $response = Invoke-RestMethod @params
  if ($null -eq $response.ok -or $response.ok -ne $true) {
    $message = 'unknown error'
    if ($response.error) { $message = $response.error.message }
    throw "API $Method $Path failed: $message"
  }
  return $response.data
}

Write-Host ''
Write-Host '=== Global Vertical CRM — end-to-end acceptance ===' -ForegroundColor Cyan
Write-Host "Base URL: $BaseUrl"

Check '01 健康检查 / 数据库连接' {
  $health = Invoke-RestMethod -uri "$BaseUrl/api/health" -Method Get
  if ($health.status -ne 'healthy') { throw 'database not healthy' }
  "customers=$($health.counts.customers) orders=$($health.counts.orders) users=$($health.counts.users)"
}

Check '02 管理员登录 + 权限加载' {
  $login = Invoke-Api 'POST' '/api/auth/login' @{ account = $Account; password = $Password }
  if (-not $login.user.permissions -or $login.user.permissions.Count -lt 20) { throw 'permissions missing' }
  "user=$($login.user.name) role=$($login.user.roleName) permissions=$($login.user.permissions.Count)"
}

Check '03 会话 /api/auth/me（未读通知 + 提醒统计）' {
  $me = Invoke-Api 'GET' '/api/auth/me' $null
  if (-not $me.user.email) { throw 'no user in session' }
  "unread=$($me.unreadNotifications) dueToday=$($me.reminders.dueToday) overdue=$($me.reminders.overdue)"
}

$encodedQuery = [uri]::EscapeDataString('澳美')
Check '04 顶部搜索：自动补全 / 模糊匹配' {
  $suggest = Invoke-Api 'GET' "/api/customers?mode=suggest&q=$encodedQuery" $null
  if ($suggest.items.Count -lt 1) { throw 'no suggestion for 澳美' }
  "命中 $($suggest.items.Count) 条：$($suggest.items[0].name) ($($suggest.items[0].code))"
}

Check '05 演示客户详情：采购/物流双板块与货物图片' {
  $suggest = Invoke-Api 'GET' "/api/customers?mode=suggest&q=$encodedQuery" $null
  $demo = Invoke-Api 'GET' "/api/customers/$($suggest.items[0].id)" $null
  if ($demo.inquiries.Count -lt 1) { throw 'no inquiry' }
  if ($demo.purchaseOrders.Count -lt 1) { throw 'no purchase order' }
  if ($demo.logisticsOrders.Count -lt 1) { throw 'no logistics order' }
  $itemCount = 0
  foreach ($order in $demo.orders) { $itemCount += $order.items.Count }
  if ($itemCount -lt 1) { throw 'no goods' }
  "询盘 $($demo.inquiries.Count) · 采购 $($demo.purchaseOrders.Count) · 物流 $($demo.logisticsOrders.Count) · 货物 $itemCount · 版本 $($demo.versions.Count) · 轨迹 $($demo.stats.trackingEvents)"
}

Check '06 新建客户（验收专用，稍后删除）' {
  $created = Invoke-Api 'POST' '/api/customers' @{
    name        = "SMOKE-$stamp 验收客户"
    company     = 'SMOKE TEST PTY LTD'
    contactName = '验收脚本'
    phone       = '+61 400 000 000'
    email       = 'smoke@example.com'
    country     = 'Australia'
    source      = 'OTHER'
    level       = 'C'
    remark      = '自动化验收临时客户，脚本结束会软删除'
  }
  $script:TestCustomerId = $created.id
  "customer=$($created.code) / $($created.name)"
}

Check '07 新增询盘（采购板块）' {
  $inquiry = Invoke-Api 'POST' "/api/customers/$script:TestCustomerId/inquiries" @{
    inquiryAt          = (Get-Date -Format 'yyyy-MM-dd')
    source             = 'EMAIL'
    productRequirement = 'SMOKE 胡桃木餐桌 12 张'
    quantity           = '12 张'
    quotedAmount       = 1200
    quotedCurrency     = 'USD'
    quoteStatus        = 'QUOTED'
    followUpStatus     = 'NEGOTIATING'
    priority           = 'HIGH'
    remark             = '自动化验收'
  }
  $script:InquiryId = $inquiry.id
  "inquiry=$($inquiry.inquiryNo) status=$($inquiry.followUpStatus)"
}

Check '08 新建采购订单（自动生成统一订单）' {
  $purchase = Invoke-Api 'POST' "/api/customers/$script:TestCustomerId/purchase-orders" @{
    productSummary = 'SMOKE 胡桃木餐桌 12 张'
    supplier       = 'SMOKE 家具厂'
    quantity       = '12 张'
    amount         = 1000
    currency       = 'USD'
    status         = 'PRODUCTION'
    orderedAt      = (Get-Date -Format 'yyyy-MM-dd')
    expectedAt     = (Get-Date).AddDays(10).ToString('yyyy-MM-dd')
    remark         = '自动化验收'
  }
  if (-not $purchase.orderMasterId) { throw 'no unified order created' }
  $script:PurchaseId = $purchase.id
  $script:OrderId = $purchase.orderMasterId
  "po=$($purchase.poNo) master=$($purchase.orderMasterId)"
}

Check '09 新建物流订单并关联同一统一订单' {
  $logistics = Invoke-Api 'POST' "/api/customers/$script:TestCustomerId/logistics-orders" @{
    mode          = 'SEA'
    origin        = '深圳蛇口'
    destination   = 'Sydney'
    forwarder     = 'SMOKE 货代'
    freightCost   = 300
    currency      = 'USD'
    status        = 'BOOKED'
    etd           = (Get-Date).AddDays(-1).ToString('yyyy-MM-dd')
    eta           = (Get-Date).AddDays(20).ToString('yyyy-MM-dd')
    containerNo   = 'SMOKE1234567'
    blNo          = 'SMOKEBL001'
    orderMasterId = $script:OrderId
    remark        = '自动化验收'
  }
  $script:LogisticsId = $logistics.id
  "lo=$($logistics.loNo) master=$($logistics.orderMasterId)"
}

Check '10 采购↔物流状态互通（物流 DELIVERED → 统一订单 DELIVERED → 采购视图可见）' {
  Invoke-Api 'PATCH' "/api/logistics-orders/$script:LogisticsId" @{ status = 'DELIVERED' } | Out-Null
  $order = Invoke-Api 'GET' "/api/orders/$script:OrderId" $null
  if ($order.status -ne 'DELIVERED') { throw "expected DELIVERED, got $($order.status)" }
  $purchaseView = Invoke-Api 'GET' "/api/customers/$script:TestCustomerId/purchase-orders" $null
  $linkedStatus = $null
  foreach ($po in $purchaseView.items) {
    if ($po.order -and $po.order.id -eq $script:OrderId) { $linkedStatus = $po.order.logisticsOrders[0].status }
  }
  if ($linkedStatus -ne 'DELIVERED') { throw "purchase view does not show logistics status ($linkedStatus)" }
  $orderTracking = $order.logisticsOrders[0].trackingEvents.Count
  if ($orderTracking -lt 1) { throw 'status change did not write a tracking event' }
  "order=$($order.orderNo) status=DELIVERED 采购视图物流=DELIVERED 自动轨迹=$orderTracking 条"
}

Check '11 货物明细 + 重量体积（订单主表）' {
  $item = Invoke-Api 'POST' "/api/orders/$script:OrderId/items" @{
    name          = 'SMOKE 餐桌'
    sku           = 'SMOKE-TBL'
    quantity      = 12
    unit          = 'PCS'
    unitWeightKg  = 17.5
    totalWeightKg = 210
    volumeCbm     = 2.6
    declaredValue = 1000
    currency      = 'USD'
    hsCode        = '9403.60'
    remark        = '自动化验收货物'
  }
  $script:ItemId = $item.id
  "item=$($item.name) qty=$($item.quantity)$($item.unit) weight=$($item.totalWeightKg)kg volume=$($item.volumeCbm)"
}

Check '12 备注保存 + 版本快照 + 审计日志' {
  $note = Invoke-Api 'POST' '/api/notes' @{
    customerId = $script:TestCustomerId
    scope      = 'CUSTOMER'
    content    = "SMOKE TEST $stamp 自动化验收备注"
  }
  $script:NoteId = $note.id
  $versions = Invoke-Api 'GET' "/api/versions?customerId=$script:TestCustomerId&entityType=NOTE&take=5" $null
  if ($versions.items.Count -lt 1) { throw 'no version snapshot for note' }
  $latestVersion = $versions.items[0]
  if (-not $latestVersion.createdBy -or -not $latestVersion.createdBy.name) { throw 'version actor missing' }
  if (-not $latestVersion.diffJson -or $latestVersion.diffJson -eq '{}') { throw 'field-level diff missing' }
  $audit = Invoke-Api 'GET' "/api/audit?customerId=$script:TestCustomerId&take=50" $null
  if ($audit.items.Count -lt 3) { throw 'audit log too short' }
  $customer = Invoke-Api 'GET' "/api/customers/$script:TestCustomerId" $null
  "note=$($note.id) snapshot=v$($latestVersion.version) by=$($latestVersion.createdBy.name) 审计=$($audit.items.Count)条 最后跟进=$($customer.customer.lastFollowUpAt)"
}

Check '13 实时通道（SSE 降级轮询接口可补漏）' {
  $events = Invoke-Api 'GET' '/api/realtime?poll=1&since=0' $null
  $noteEvent = $null
  $trackingEvent = $null
  foreach ($event in $events.events) {
    if ($event.type -eq 'note.created' -and $event.entityId -eq $script:NoteId) { $noteEvent = $event }
    if ($event.type -eq 'tracking.created') { $trackingEvent = $event }
  }
  if (-not $noteEvent) { throw 'note.created event missing' }
  if (-not $trackingEvent) { throw 'tracking.created event missing' }
  "seq=$($events.seq) events=$($events.events.Count) noteBy=$($noteEvent.actor)"
}

$pdfPath = Join-Path $env:TEMP ("smoke-{0}.pdf" -f $stamp)
$pdfEnPath = Join-Path $env:TEMP ("smoke-en-{0}.pdf" -f $stamp)
Check '14 一键导出 PDF（全出血 / 中文字体 / 高清图 / ≤2MB / 中英双语）' {
  Invoke-WebRequest -Uri "$BaseUrl/api/customers/$script:TestCustomerId/export/pdf" -WebSession $script:Session -OutFile $pdfPath | Out-Null
  $info = Get-Item $pdfPath
  if ($info.Length -lt 20000) { throw "pdf too small: $($info.Length) bytes" }
  $bytes = [System.IO.File]::ReadAllBytes($pdfPath)
  $magic = [System.Text.Encoding]::ASCII.GetString($bytes[0..3])
  if ($magic -ne '%PDF') { throw 'not a PDF file' }
  if ($info.Length -gt 2097152) { throw "pdf exceeds 2MB budget: $($info.Length)" }

  Invoke-WebRequest -Uri "$BaseUrl/api/customers/$script:TestCustomerId/export/pdf?lang=en" -WebSession $script:Session -OutFile $pdfEnPath | Out-Null
  $enInfo = Get-Item $pdfEnPath
  $enBytes = [System.IO.File]::ReadAllBytes($pdfEnPath)
  if ([System.Text.Encoding]::ASCII.GetString($enBytes[0..3]) -ne '%PDF') { throw 'EN pdf invalid' }
  if ($enInfo.Length -gt 2097152) { throw 'EN pdf exceeds 2MB' }

  $locale = Invoke-Api 'POST' '/api/locale' @{ locale = 'en' }
  if ($locale.locale -ne 'en') { throw 'locale switch failed' }
  Invoke-Api 'POST' '/api/locale' @{ locale = 'zh' } | Out-Null

  "中文 PDF $([math]::Round($info.Length/1024,0)) KB / EN PDF $([math]::Round($enInfo.Length/1024,0)) KB · 均 ≤2MB ✓"
}

Check '15 JSON / CSV 导出（CSV 带 BOM）与导出日志' {
  $json = Invoke-WebRequest -Uri "$BaseUrl/api/customers/$script:TestCustomerId/export/json" -WebSession $script:Session
  $csv = Invoke-WebRequest -Uri "$BaseUrl/api/customers/$script:TestCustomerId/export/csv" -WebSession $script:Session
  $csvText = [System.Text.Encoding]::UTF8.GetString($csv.RawContentStream.ToArray())
  if (-not $csvText.StartsWith([char]0xFEFF)) { throw 'csv missing BOM' }
  $detail = Invoke-Api 'GET' "/api/customers/$script:TestCustomerId" $null
  if ($detail.exportLogs.Count -lt 2) { throw 'export log not recorded' }
  "json=$([math]::Round($json.RawContentLength/1024,1))KB csv=$([math]::Round($csv.RawContentLength/1024,1))KB 导出日志=$($detail.exportLogs.Count)"
}

Check '16 版本恢复（恢复到最近一版客户快照）' {
  $versions = Invoke-Api 'GET' "/api/versions?customerId=$script:TestCustomerId&entityType=CUSTOMER&take=1" $null
  if ($versions.items.Count -lt 1) { throw 'no customer version' }
  $restore = Invoke-Api 'POST' "/api/versions/$($versions.items[0].id)/restore" @{}
  "restore $($restore.entityType) v$($restore.restoredFromVersion)"
}

Check '17 提醒中心与每日汇总文案' {
  $reminders = Invoke-Api 'GET' '/api/reminders?filter=overdue' $null
  if (-not $reminders.stats.digestMessage) { throw 'digest message missing' }
  "今日需跟进 $($reminders.stats.dueToday) · 逾期 $($reminders.stats.overdue) · 高逾期 $($reminders.stats.highOverdue) · 逾期任务 $($reminders.tasks.Count)"
}

Check '18 备份列表 + 下载校验' {
  $backups = Invoke-Api 'GET' '/api/backups' $null
  if ($backups.items.Count -lt 1) { throw 'no backup record' }
  $first = $backups.items[0]
  $download = Invoke-WebRequest -Uri "$BaseUrl/api/backups/$($first.id)/download" -WebSession $script:Session
  $text = [System.Text.Encoding]::UTF8.GetString($download.RawContentStream.ToArray())
  if (-not $text.Contains('"tables"')) { throw 'backup json malformed' }
  "最新 $($first.filename) $([math]::Round($first.sizeBytes/1024,0))KB"
}

Check '19 权限拒绝：匿名访问客户接口返回 401' {
  try {
    Invoke-RestMethod -Uri "$BaseUrl/api/customers" -Method Get -ErrorAction Stop | Out-Null
    throw 'anonymous request unexpectedly succeeded'
  } catch {
    $status = $null
    if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
    if ($status -ne 401) { throw "expected 401, got $status" }
    '401 Unauthorized ✓'
  }
}

Check '20 清理验收客户（软删除，保留审计）' {
  Invoke-Api 'DELETE' "/api/customers/$script:TestCustomerId" $null | Out-Null
  $remaining = Invoke-Api 'GET' "/api/customers?q=$([uri]::EscapeDataString('SMOKE-'))" $null
  "已软删除；剩余可见 SMOKE 客户 $($remaining.total) 个"
}

$failed = @($script:Results | Where-Object { -not $_.Pass })
Write-Host ''
Write-Host ('=== 结果: {0}/{1} 通过 ===' -f ($script:Results.Count - $failed.Count), $script:Results.Count) -ForegroundColor $(if ($failed.Count -eq 0) { 'Green' } else { 'Red' })
if (Test-Path $pdfPath) { Remove-Item $pdfPath -Force -ErrorAction SilentlyContinue }
if (Test-Path $pdfEnPath) { Remove-Item $pdfEnPath -Force -ErrorAction SilentlyContinue }
if ($failed.Count -gt 0) {
  $failed | Format-Table Name, Detail -AutoSize
  exit 1
}
exit 0
