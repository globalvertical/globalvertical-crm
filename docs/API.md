# API 文档 · Global Vertical CRM

统一前缀 `/api`。除标注「公开」外均需登录 Cookie（`gv_session`，HttpOnly）。

**响应信封**

```json
{ "ok": true, "data": { } }
{ "ok": false, "error": { "code": "FORBIDDEN", "message": "当前角色没有该操作权限", "details": [] } }
```

常见错误码：`UNAUTHORIZED`(401)、`FORBIDDEN`(403)、`NOT_FOUND`(404)、`BAD_REQUEST`(400)、`VALIDATION_ERROR`(422)、`DUPLICATE`(409)、`PAYLOAD_TOO_LARGE`(413)、`EXPORT_IN_PROGRESS`(429)、`INTERNAL_ERROR`(500)。

所有写操作都会在服务端补录：`AuditLog`（操作人/角色/IP/UA/前后 JSON）+ 对应实体 `VersionSnapshot`，并在实时通道 `publishEvent`。

---

## 1. 认证

### `POST /api/auth/register` · 公开
| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| name | string | ✅ | 2–50 字符 |
| email | string | ✅ | 唯一 |
| password | string | ✅ | ≥8 位 |
| inviteCode | string | — | 与 `ADMIN_INVITE_CODE` 一致可注册为管理员 |

首个注册者自动成为 `ADMIN`；之后默认 `VIEWER`。成功即写入会话 Cookie。

### `POST /api/auth/login` · 公开
`{ account, password }` → `{ user: { id, name, email, role, roleName, permissions[] } }`，写 `LOGIN` 审计。`account` 可填登录名（如 `GlobalVertical`）或邮箱。

### `POST /api/auth/logout`
清除 Cookie。

### `GET /api/auth/me`
`{ user, unreadNotifications, reminders, settings, push: { publicKey, configured } }`

### `POST /api/locale` · 公开
`{ locale: "zh" | "en" }` → 设置 `gv_locale` Cookie（一年）。界面切换由前端写同一 Cookie；此接口供脚本 / 外部集成使用，同时决定后续 PDF 导出语言。

---

## 2. 客户

### `GET /api/customers` · `customer.read`
查询参数：`q`（名称/编号/联系人/电话/邮箱/微信 模糊）、`status=ACTIVE|ARCHIVED`、`overdue=1`、`level=A|B|C`、`ownerId`、`sort=lastFollowUpAt|name|createdAt|nextFollowUpAt`、`page`、`pageSize`。
带 `mode=suggest` 时返回轻量补全列表（最多 8 条）。

响应：
```json
{
  "items": [{
    "id": "clx…", "code": "CUS-0001", "name": "澳美精品家居",
    "company": "AUMEI HOME PTY LTD", "contactName": "陈静",
    "phone": "+61 412 345 678", "level": "A", "tags": ["A 类重点"],
    "ownerName": "李婷（采购）",
    "lastFollowUpAt": "2026-11-26T…", "nextFollowUpAt": "2026-11-29T…",
    "overdueDays": 0, "isOverdue": false,
    "counts": { "inquiries": 1, "purchaseOrders": 1, "logisticsOrders": 1, "orders": 1 },
    "lastNote": { "content": "客户确认圣诞档…", "createdAt": "…", "author": "李婷（采购）" }
  }],
  "total": 3, "page": 1, "pageSize": 20, "totalPages": 1
}
```
> 逾期客户强制置顶（`isOverdue desc, overdueDays desc`）。

### `POST /api/customers` · `customer.write`
`{ name*, company, contactName, phone, email, wechat, country, address, source, tags[], level, status, remark, ownerId }`
→ 自动生成 `CUS-0001` 编号、写审计 + v1 快照、生成 1/2/4/7 天任务、推送 `customer.created`。

### `GET /api/customers/:id` · `customer.read`
返回 `{ customer, inquiries, purchaseOrders, logisticsOrders, orders, notes, draftNote, pendingTasks, versions, exportLogs, stats }`。
采购订单内嵌 `order.logisticsOrders[].trackingEvents`（最近 3 条），物流订单内嵌 `order.purchaseOrder`，用于双板块互通展示。

### `PATCH /api/customers/:id` · `customer.write`
任意字段局部更新；生成字段级 diff 快照。

### `DELETE /api/customers/:id` · `customer.delete`
软删除（`deletedAt`），保留关联与审计。

### `GET /api/customers/:id/export/:format` · `customer.read`（pdf 需 `export.pdf`，json/csv 需 `export.data`）
`format = pdf | json | csv`；查询参数 `from`、`to`（`YYYY-MM-DD`，含当天）、`lang=en|zh`（覆盖 Cookie 语言）。
- PDF：`application/pdf`，A4 横向**全出血**（左右与底部零留白）、中文子集内嵌、页眉页脚 / 页码、货物表图片缩略图 + 高清图片附录（cover 裁切、无白边），**文件自动压缩到 ≤ 2MB**（响应头 `X-Pdf-Bytes`、`X-Pdf-Quality`）。
- JSON：完整结构化数据 + `hasImage` 标记。
- CSV：UTF-8 BOM，多板块行。
每次导出写 `ExportLog` 与 `AuditLog(EXPORT)`；PDF 同客户同用户 90s 内并发返回 `429 EXPORT_IN_PROGRESS`。

---

## 3. 采购板块

### `GET /api/customers/:id/inquiries` · `inquiry.read`
### `POST /api/customers/:id/inquiries` · `inquiry.write`
```json
{
  "inquiryAt": "2026-11-20", "source": "FAIR",
  "productRequirement": "胡桃木餐桌 1800mm，120 张",
  "quantity": "120 张", "targetPrice": 42000,
  "quotedAmount": 45600, "quotedCurrency": "USD",
  "quoteStatus": "QUOTED", "followUpStatus": "NEGOTIATING",
  "priority": "HIGH", "ownerId": "user_id", "nextFollowUpAt": "2026-11-27",
  "remark": "客户要求 12 月中到悉尼"
}
```
自动编号 `INQ-0001`，写审计 + 快照，刷新客户 `lastContactAt`。

### `PATCH /api/inquiries/:id` · `inquiry.write`
### `DELETE /api/inquiries/:id` · `inquiry.write`（软删除）

### `GET /api/customers/:id/purchase-orders` · `purchase.read`
### `POST /api/customers/:id/purchase-orders` · `purchase.write`
```json
{
  "productSummary": "胡桃木餐桌 120 张 + 餐椅 480 把",
  "supplier": "佛山顺德森屿家具", "quantity": "120 张 / 480 把",
  "amount": 41800, "currency": "USD", "status": "PRODUCTION",
  "orderedAt": "2026-11-10", "expectedAt": "2026-11-28",
  "ownerId": "user_id", "remark": "已付 30% 定金",
  "orderMasterId": null, "orderTitle": ""
}
```
`orderMasterId` 为空时自动创建统一订单 `SO-2026-0001` 并 1:1 挂接。

### `GET /api/purchase-orders/:id` · `purchase.read`
### `PATCH /api/purchase-orders/:id` · `purchase.write`
状态变化会触发统一订单重新推导并推送 `purchase.updated`。
### `DELETE /api/purchase-orders/:id` · `purchase.write`（软删除）

---

## 4. 物流板块

### `GET /api/customers/:id/logistics-orders` · `logistics.read`
### `POST /api/customers/:id/logistics-orders` · `logistics.write`
```json
{
  "mode": "SEA", "origin": "深圳蛇口", "destination": "Sydney Port Botany",
  "forwarder": "GV Logistics", "freightCost": 3850, "currency": "USD",
  "status": "INQUIRY", "quoteNo": "Q-2026-1108",
  "etd": "2026-11-22", "eta": "2026-12-20",
  "containerNo": "MSCU7845123", "blNo": "MEDUQ1234567",
  "trackingNo": "GVSZ20261108001", "trackingUrl": "https://…",
  "ownerId": "user_id", "remark": "", "orderMasterId": "order_id"
}
```
自动编号 `LO-2026-0001`；若 `orderMasterId` 指向已有采购单的订单，自动写 `OrderLink`（PURCHASE ↔ LOGISTICS）。

### `PATCH /api/logistics-orders/:id` · `logistics.write`
状态变更时：自动追加 `TrackingEvent(source=SYSTEM, 描述=状态更新为「运输中」)`、刷新 `lastTrackingAt`、同步统一订单状态。
### `DELETE /api/logistics-orders/:id` · `logistics.write`（软删除）

### `GET /api/logistics-orders/:id` · `logistics.read`
### `GET /api/logistics-orders/:id/tracking` · `logistics.read`
### `POST /api/logistics-orders/:id/tracking` · `tracking.write`
```json
{ "eventAt": "2026-11-25T10:00", "status": "IN_TRANSIT", "location": "南海",
  "description": "MSC ANNA 已开航", "source": "MANUAL", "isMilestone": false }
```
### `PATCH /api/tracking/:id` · `tracking.write`
### `DELETE /api/tracking/:id` · `tracking.write`（软删除）

---

## 5. 统一订单与关联

### `GET /api/orders` · `order.read`
`q`（订单号/采购单号/物流单号/客户）、`status`、`customerId`、`page`、`pageSize`。
### `GET /api/orders/:id` · `order.read`
含 `purchaseOrder`、`logisticsOrders`（含轨迹与批次）、`items`、`links`、`notes`、`versions`。
### `PATCH /api/orders/:id` · `order.write`
`title, status, totalAmount, currency, orderDate, promisedDate, ownerId, remark`。

### `POST /api/orders/:id/links` · `order.link`
```json
{ "customerId": "…", "fromType": "PURCHASE", "fromId": "po_id",
  "toType": "LOGISTICS", "toId": "lo_id", "relationType": "FULFILLMENT", "note": "整柜出运" }
```
若两侧属于不同统一订单，会把物流单迁移到采购单所在订单后建立关联（幂等 upsert）。

### `DELETE /api/orders/:id/links?linkId=…` · `order.link`

### `GET /api/orders/:id/items` · `order.read`
### `POST /api/orders/:id/items` · `order.write`
```json
{ "name": "胡桃木实木餐桌", "sku": "TBL-WAL-1800", "quantity": 120, "unit": "PCS",
  "unitWeightKg": 17.5, "totalWeightKg": 2100, "volumeCbm": 26.4,
  "packageCount": 120, "declaredValue": 27600, "currency": "USD",
  "hsCode": "9403.60", "imageUrl": "/api/files/…", "remark": "护角" }
```
### `PATCH /api/items/:id` · `order.write`
### `DELETE /api/items/:id` · `order.write`（软删除）

---

## 6. 备注与附件

### `GET /api/notes?customerId=…` · `note.read`
### `POST /api/notes` · `note.write`
`{ customerId*, content*, scope: CUSTOMER|PURCHASE|LOGISTICS|ORDER, orderMasterId }`
保存后刷新客户 `lastFollowUpAt`、重新生成任务、推送 `note.created`。
### `PATCH /api/notes/:id` · `note.write`
### `DELETE /api/notes/:id` · `note.write`（软删除）
### `POST /api/notes/draft` · `note.write`
`{ customerId, scope, content, orderMasterId }` → 每位作者每个 scope 一条草稿（upsert）。

### `POST /api/uploads` · `attachment.upload`（multipart/form-data）
字段：`file*`、`customerId?`、`orderMasterId?`、`logisticsOrderId?`、`orderItemId?`、`noteId?`
限制：≤10MB；`image/jpeg|png|webp|gif`、`application/pdf`、docx/xlsx/csv/txt。
若带 `orderItemId` 且为图片，会同步 `OrderItem.imageUrl / imageAttachmentId`。返回 Attachment 行。
### `GET /api/files/*` · `customer.read`
鉴权后流式返回（本地或 S3），防目录穿越。

---

## 7. 版本与审计

### `GET /api/versions?customerId=&entityType=&entityId=&take=` · `version.read`
```json
{ "items": [{ "id": "…", "entityType": "PURCHASE_ORDER", "entityId": "…", "version": 3,
  "action": "STATUS_CHANGE", "label": "采购订单 PO-… 状态：CONFIRMED → PRODUCTION",
  "snapshotJson": "{…}", "diffJson": "{\"status\":{\"from\":\"CONFIRMED\",\"to\":\"PRODUCTION\"}}",
  "createdAt": "…", "createdBy": { "name": "李婷（采购）" } }] }
```
### `POST /api/versions/:id/restore` · `version.restore`
白名单字段回写 + 写新的 RESTORE 快照与审计；返回 `{ entityType, entityId, restoredFromVersion, customerId }`。

### `GET /api/audit?customerId=&entityType=&take=` · `audit.read`
只读，无删除接口。

---

## 8. 提醒

### `GET /api/reminders?filter=today|overdue|upcoming|done|all&take=` · `reminder.read`
```json
{ "stats": { "dueToday": 2, "overdue": 2, "highOverdue": 2, "pendingTasks": 8,
  "completedToday": 0, "upcoming": 0, "totalCustomers": 3,
  "digestMessage": "今日需跟进客户 2 个，逾期客户 2 个" },
  "tasks": [{ "id": "…", "ruleDay": 4, "dueAt": "…", "status": "PENDING",
    "customer": { "id": "…", "name": "墨尔本母婴优选", "isOverdue": true, "overdueDays": 12 } }],
  "recentDone": [] }
```
### `POST /api/reminders/generate` · `reminder.write`
幂等生成；返回 `{ scanned, created, stats }`。
### `PATCH /api/reminders/:id` · `reminder.write`
`{ status: DONE }` → 完成并刷新客户跟进时间、生成下一轮；
`{ status: SNOOZED, snoozeDays: 1|3|… }` → 延后到 `N 天后 10:00`。

---

## 9. 统计 / 通知 / 实时

### `GET /api/stats` · `customer.read`
`{ dashboard, reminders, trends.months[7], totals, topCustomers, inquiryStatus }`
### `GET /api/notifications` · 登录
### `PATCH /api/notifications` · 登录
`{ id? }` 有 id 标记单条，否则全部已读；返回 `{ unread }`。
### `GET /api/realtime` · `customer.read`
- 默认：`text/event-stream`，`data: {"id":12,"type":"note.created",...}`，25s 心跳。
- `?poll=1&since=N`：`{ events: [...], seq }`，用于 SSE 不可用/断线补漏。

事件类型：`customer.* / inquiry.* / purchase.* / logistics.* / order.updated / order.linked / item.* / tracking.* / note.* / attachment.created / task.updated / version.restored`。

---

## 10. 管理

### 用户
- `GET /api/users` · `user.manage` → `{ users, roles, permissionLabels }`
- `POST /api/users` · `user.manage` → `{ name, email, password, role, phone, jobTitle }`
- `PATCH /api/users/:id` · `user.manage` → `{ name?, role?, isActive?, password?, … }`（不能停用自己 / 最后一个管理员）
- `DELETE /api/users/:id` · `user.manage`（停用而非物理删除）
- `GET /api/users/options` · `customer.read` → 负责人下拉（id/name/role）

### 设置
- `GET /api/settings` · `settings.read` → `{ settings, rules, runtime, latestBackup }`
- `PUT /api/settings` · `settings.write`
```json
{ "companyName": "Global Vertical", "companyContact": "…", "pdfFooter": "…",
  "dailyDigestTime": "09:00", "digestEnabled": true, "overdueHighlightDays": 7,
  "wecomWebhook": "", "dingtalkWebhook": "", "emailWebhook": "", "webhookEnabled": false }
```
- `GET/PUT /api/settings/followup-rules` · `settings.write`
`{ rules: [{ day: 1, label: "第 1 天跟进", template: "…", isActive: true }] }`

### 备份
- `GET /api/backups` · `backup.read` → `{ items, storage }`
- `POST /api/backups` · `backup.manage` → `{ note?, trigger }`
- `GET /api/backups/:id/download` · `backup.read` → JSON 附件
- `POST /api/backups/restore` · `backup.manage`
```json
{ "filename": "backup-20261127-151855.json", "confirm": "RESTORE" }
```

### 推送
- `GET /api/push` · `push.subscribe` → `{ publicKey, configured, subscriptions }`
- `POST /api/push` · `push.subscribe` → `{ endpoint, keys: { p256dh, auth } }`
- `DELETE /api/push` · `push.subscribe` → `{ endpoint }`
- `PUT /api/push` · `push.subscribe` → 给当前用户发测试推送

### 定时任务（`CRON_SECRET`）
`GET|POST /api/cron/:job?secret=…`
- `daily`：生成任务 + 刷新指标 + 站内通知 + Web Push + Webhook
- `followup`：只生成任务 + 刷新指标
- `backup`：全库备份

### 健康检查
`GET /api/health` · 公开 → `{ ok, status, database, latencyMs, counts, time, version }`，503 表示数据库不可用。

---

## 11. cURL 示例

```bash
# 登录并保存 Cookie
curl -c cookie.txt -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"account":"GlobalVertical","password":"GlobalVertical"}'

# 搜索客户
curl -b cookie.txt 'http://localhost:3000/api/customers?q=澳美&mode=suggest'

# 导出 PDF（含时间范围）
curl -b cookie.txt -o aumei.pdf \
  'http://localhost:3000/api/customers/<customerId>/export/pdf?from=2026-01-01&to=2026-12-31'

# 手动触发每日汇总
curl 'http://localhost:3000/api/cron/daily?secret=dev-cron-secret'
```
