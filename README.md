# Global Vertical · 客户询盘与订单跟踪平台

> 用数据库 + Web 应用替代共享表格：**一个客户视图，打通采购与物流**。  
> 询盘、采购订单、物流订单、货物图片、轨迹时间节点、备注、版本快照、审计日志、PDF 导出与艾宾浩斯式跟进提醒，全部落在同一个可持续演进的系统里。

![brand](public/brand/logo.png)

**界面风格**：米白 / 浅石色底 + 白色卡片 + 铜色与海军蓝点缀，明亮通透，不使用深色主视觉；PDF 使用同一套明亮版式（米白纸面、浅沙表头、铜色发丝线）。

**云端正式地址**：<https://globalvertical-crm.onrender.com>（登录账号 `globalvertical` / 密码 `GLOBALVERTICALraymond145`，GitHub → Render + Postgres 部署）

**技术栈**：Next.js 14（App Router）· React 18 · TypeScript · Tailwind CSS · Prisma · SQLite（本地）/ PostgreSQL（Docker）· PDFKit（内嵌中文字体）· SSE 实时协作（轮询降级）· PWA + Web Push · node-cron Worker · Vitest

---

## 目录

1. [30 秒启动](#30-秒启动)
2. [默认账号](#默认账号)
3. [功能地图](#功能地图)
4. [系统设计](#系统设计)
5. [数据库模型](#数据库模型)
6. [权限矩阵](#权限矩阵)
7. [实时协作](#实时协作)
8. [跟进提醒（艾宾浩斯）](#跟进提醒艾宾浩斯)
9. [PDF 导出](#pdf-导出)
10. [备份与恢复](#备份与恢复)
11. [PWA 与桌面通知](#pwa-与桌面通知)
12. [Docker 部署（PostgreSQL）](#docker-部署postgresql)
13. [环境变量](#环境变量)
14. [测试](#测试)
15. [API](#api)
16. [项目结构](#项目结构)
17. [验收清单](#验收清单)
18. [常见问题](#常见问题)
19. [已知限制与默认决策](#已知限制与默认决策)

---

## 30 秒启动

前置：Node.js ≥ 18.18（推荐 20 LTS）。

```bash
cd inquiry-tracker
npm install --legacy-peer-deps         # 首次安装（prisma / esbuild 的 engine 会在此下载）
cp .env.example .env                   # Windows: copy .env.example .env
npm run setup                          # prisma generate + db push + 种子数据
npm run dev                            # http://localhost:3000
```

另开一个终端启动定时任务（生成跟进任务 / 每日推送 / 自动备份）：

```bash
npm run worker
```

> 只启动 `npm run dev` 也能完整体验（提醒任务在种子数据中已生成，手动「重新生成任务」按钮可用）；`worker` 负责每天固定时间自动跑。

> 端到端验收脚本 `npm run smoke` 会在数据库中创建 `SMOKE-…` 临时客户并在结束时软删除，**不会修改三个演示客户**。

### 让同一 WiFi 的同事一起用（局域网共享）

网站已默认监听 `0.0.0.0:3000`：**同一 WiFi / 同一网段**下的电脑、手机打开 `http://<这台电脑的局域网IP>:3000` 即可，每人用自己的账号登录，看到的是同一个数据库、同一份实时状态（谁改了什么都实时同步）。

1. 查本机局域网 IP：`ipconfig`，找“IPv4 地址”（例如 `192.168.0.131`）。
2. 首次放行防火墙（管理员 PowerShell，只需一次）：
   ```powershell
   New-NetFirewallRule -DisplayName "GlobalVertical CRM 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private,Domain
   ```
3. 启动（任选其一）：
   ```bash
   npm run start:lan     # 自动检测 IP + 放行防火墙 + 以 0.0.0.0 启动生产服务
   npm run dev           # 开发模式，同样监听 0.0.0.0
   ```
4. 把 `http://192.168.0.131:3000` 发给同事，用各自的账号登录。

注意：

- 网站运行在**这台电脑**上：关机 / 睡眠 / 关闭终端后同事就访问不了。长期共享请保持开机与供电，电源设置里关闭“睡眠”。
- 数据在本机：`prisma/dev.db`（SQLite）+ `storage/`（图片与备份）。建议每天在「设置 → 备份与恢复」下载备份。
- 同一 WiFi 也可能因「访客网络 / AP 隔离」而互不可见；必须在同一网段，且 Windows 网络类型设为“专用”。
- 路由器 DHCP 可能更换 IP：给这台电脑做固定 IP 绑定，或每次启动看 `start:lan` 输出的地址。
- **桌面推送（Web Push）**：浏览器要求 HTTPS 或 localhost。局域网 HTTP 下，同事手机只能收到站内提醒与轮询更新（数据同步不受影响）；要全员桌面推送，请用 HTTPS 域名（Cloudflare Tunnel / Nginx + 证书）或内网自签证书。
- 不要把这个 3000 端口映射到公网；外网访问请用 Tailscale / Cloudflare Tunnel 等加密通道。

### 云端正式地址（GitHub → Render + Postgres，任何网络可访问）

**正式地址：https://globalvertical-crm.onrender.com**

| 项目 | 值 |
| --- | --- |
| 登录账号 | `globalvertical` |
| 登录密码 | `GLOBALVERTICALraymond145` |

架构：

- **代码**：GitHub 仓库 <https://github.com/globalvertical/globalvertical-crm>，Render 监听 `main` 自动部署；
- **运行**：Render Web Service（Singapore，free 计划，Node 22），`CLOUD_DEPLOY=1` 关闭 standalone 输出，`npx next start` 监听 `$PORT`；
- **数据库**：Render Postgres（Singapore），启动命令先执行 `scripts/cloud-bootstrap.mjs`：`prisma db push` → 空库时灌演示数据 → `scripts/cloud-admin.mjs` 校准管理员密码（不会清空客户数据）；
- **文件/备份**：云上没有持久磁盘，`STORAGE_DRIVER=db` 把上传图片、PDF 备份 JSON 存进 Postgres 的 `FileBlob` 表；
- **实时同步**：同一 Postgres + 进程内 SSE；断线自动轮询兜底；客户详情「更新动态」记录操作人、时间、字段前后值；
- **保活**：`.github/workflows/keepalive.yml` 每 5 分钟由 GitHub Actions 请求一次 `/api/health`，避免 Render 免费实例休眠（免费 Web 服务无流量 15 分钟会睡）；
- **PDF 云端精简模式**：`PDF_LITE=1` 只嵌入货物表缩略图、跳过 1600px 高清附录、只渲染一次，配合 1MB 中文字体子集（`SimHei-subset.ttf`）把导出从 7 分钟降到可用范围；本地/付费实例可去掉该变量获得完整高清版。

免费计划的限制（重要）：

- Render 免费 Web Service 15 分钟无请求会休眠，冷启动约 30-60 秒；打开一次即恢复；
- **Render 免费 Postgres 创建后 30 天到期（本次到期日 2027-01-02）**，到期前请在 Render 升级为付费 Postgres（约 $6/月），或把 `DATABASE_URL` 换成 Neon/Supabase 免费 Postgres 并重新部署（数据用备份 JSON 迁移）；
- 免费实例 512MB 内存，PDF 导出在冷启动后的第一次可能较慢，稍后重试即可。

维护：

```bash
# 代码更新：push 到 GitHub main，Render 自动部署
# 环境变量/日志/重启：Render Dashboard → globalvertical-crm
# 管理员密码：修改 Render 环境变量 ADMIN_LOGIN_PASSWORD 后重启服务
```

- 未登录访问任何页面都会跳转 `/login`，接口一律 401；自助注册关闭（`REGISTRATION_OPEN=false`），账号只由管理员创建。
- 登录框支持登录名（`globalvertical`，大小写不敏感）或邮箱。
- 旧的 Tailscale 固定地址与 `npm run start:public` 仅保留为备用，不再作为正式入口。

**重新灌入演示数据**（会清空业务表）：

```bash
# Windows PowerShell
$env:SEED_FORCE="1"; npm run db:seed
# macOS / Linux
SEED_FORCE=1 npm run db:seed
```

---

## 默认账号

种子数据（`prisma/seed.ts`）写了 3 个客户、4 个员工账号、完整采购/物流/货物/轨迹/备注/任务/版本：

| 角色 | 账号 / 邮箱 | 密码 | 能力 |
| --- | --- | --- | --- |
| 管理员 | `GlobalVertical`（邮箱 `admin@globalvertical.local`） | `GlobalVertical` | 全部数据 + 用户 + 备份 + 设置 |
| 采购 | `purchase@globalvertical.local` | `Staff@12345` | 询盘 / 采购订单 / 关联 / 备注 |
| 物流 | `logistics@globalvertical.local` | `Staff@12345` | 物流订单 / 轨迹 / 货物 / 备注 |
| 只读访客 | `viewer@globalvertical.local` | `Staff@12345` | 只能搜索与查看 |

> 登录框的「账号」可以填登录名（如 `GlobalVertical`）或邮箱；管理员在种子里就是 `GlobalVertical` / `GlobalVertical`。自助注册默认关闭，账号由管理员创建。

演示客户：

| 客户 | 编号 | 特点 |
| --- | --- | --- |
| 澳美精品家居 | `CUS-0001` | 采购生产中 + 海运在途，含 3 项货物、2 张图片、1 项缺图（PDF 占位图） |
| 墨尔本母婴优选 | `CUS-0002` | **逾期 12 天**（高逾期），待跟进任务 4 条 |
| 珀斯建材贸易 | `CUS-0003` | **逾期 8 天**，物流清关中，工程单 |

搜索 `澳美`、`CUS-0002` 或客户联系人即可命中。生产部署后请立刻修改默认密码（设置 → 用户与权限，或重建管理员）。

---

## 功能地图

| 模块 | 能力 |
| --- | --- |
| 登录 / 注册 | 邮箱密码登录、首个注册者为管理员、后续注册默认只读访客、HttpOnly Cookie 会话 |
| 顶部搜索 | 客户名称 / 编号 / 联系人 / 电话 模糊匹配，自动补全、键盘上下选择、查无结果时可「新建客户」 |
| 客户列表 | 最后跟进时间、下次跟进时间、逾期状态（逾期置顶）、采购/物流订单数量、最近备注摘要、筛选与分页 |
| 客户详情 | **采购板块** + **物流板块** 两个 Tab + 订单与关联 + 备注动态 + 版本与审计 |
| 采购板块 | 询盘 CRUD（来源/需求/数量/报价/跟进状态/跟进人/备注）、采购订单 CRUD、关联物流状态与最新轨迹 |
| 物流板块 | 物流订单/询价 CRUD、运输方式、起运地/目的地、货代、运费、柜号/提单/追踪号、货物图片、轨迹时间线 |
| 订单互通 | 统一订单主表 + 关联表；采购单与物流单状态自动推导、双向可见；可手动建立/解除关联 |
| 更新动态 | 每个客户一条「谁 · 何时 · 改了哪些字段（前 → 后）」时间线，实时推送到所有在线同事 |
| 中英双语 | 顶栏 / 登录页一键切换中文 / English；界面与导出 PDF 同步；PDF 语言跟随当前界面 |
| 备注 | 2.5 秒自动保存草稿 + 显式保存；保存后实时同步给其他在线同事；保存备注会刷新客户跟进时间 |
| 版本 | 每次新增/编辑/删除/状态变更生成快照，可查看字段级 before→after，可一键恢复到任意时间点 |
| 审计 | 操作人、角色、时间、IP、UA、实体、变更前后；只读、无删除接口 |
| PDF | 一键导出客户全量或时间范围记录，A4 横向、中文内嵌、页眉页脚、页码、图片缩略图、缺图占位 |
| 数据导出 | 单客户 JSON / CSV（带 BOM，Excel 直接打开） |
| 提醒中心 | 今日/逾期/未来/已完成筛选、完成任务、延后 1/3 天、重新生成（幂等） |
| 仪表盘 | 客户数、今日需跟进、逾期客户、订单/询盘统计、最近动态、阶段分布 |
| 跟进统计 | 询盘转化率、采购/运费金额、7 个月订单趋势、逾期分布、客户排行、状态对照 |
| 系统设置 | 公司信息与 PDF 页脚、提醒规则与节奏、用户权限、备份恢复、Webhook、桌面通知 |
| PWA | Service Worker 离线壳、桌面通知（Web Push）、推送点击跳转提醒中心 |

---

## 系统设计

```
                    ┌────────────────────────────┐
   浏览器 / PWA ───► │ Next.js App Router (RSC)   │
   SSE / 轮询 ◄───── │  + Route Handlers (API)    │
                    └──────────┬─────────────────┘
                               │ Prisma
                    ┌──────────▼─────────────────┐
                    │ SQLite (dev) / PostgreSQL  │
                    │ 统一订单主表 + 关联表       │
                    └──────────┬─────────────────┘
         ┌─────────────────────┼──────────────────────┐
         │                     │                      │
  ┌──────▼──────┐      ┌───────▼───────┐      ┌───────▼────────┐
  │ 本地存储/S3  │      │ PDFKit + 字体  │      │ node-cron Worker│
  │ 图片/备份    │      │ 中文 PDF 生成  │      │ 任务/推送/备份  │
  └─────────────┘      └───────────────┘      └────────────────┘
```

**统一订单状态推导**（`src/lib/services/orders.ts#deriveOrderStatus`）：采购与物流各自维护自己的状态，统一订单取「更靠后」的阶段，任一侧更新都会触发同步：

| 采购状态 | 映射 | 物流状态 | 映射 |
| --- | --- | --- | --- |
| DRAFT | DRAFT | INQUIRY / QUOTED / BOOKED | DRAFT / CONFIRMED / CONFIRMED |
| CONFIRMED | CONFIRMED | PICKED_UP | READY_TO_SHIP |
| PRODUCTION | IN_PRODUCTION | IN_TRANSIT | IN_TRANSIT |
| READY | READY_TO_SHIP | ARRIVED / CUSTOMS | ARRIVED |
| SHIPPED | IN_TRANSIT | DELIVERED | DELIVERED |
| COMPLETED | COMPLETED | COMPLETED | COMPLETED |
| CANCELLED | 仅双方都取消才取消 | CANCELLED | 同上 |

> 物流状态变更时会**自动写入一条轨迹节点**（source=SYSTEM），因此采购视图、客户总览与 PDF 中的轨迹永远一致。

---

## 数据库模型

`prisma/schema.prisma`（SQLite 与 PostgreSQL 同一份 schema：不使用 enum / json，端口性用 zod 在 API 边界校验）：

| 模型 | 说明 | 关键关系 |
| --- | --- | --- |
| `User` | 账号、加密密码、所属角色、启停 | → Role，拥有客户/订单/备注/审计 |
| `Role` | ADMIN / PURCHASING / LOGISTICS / VIEWER + 可追加权限 JSON | ← User |
| `Customer` | 客户主档、负责人、最后/下次跟进、逾期天数与标记 | 1—N 询盘/采购/物流/订单/任务/备注/附件/版本 |
| `Inquiry` | 询盘：时间、来源、需求、数量、报价、跟进状态、跟进人 | → Customer，可 → OrderMaster |
| `PurchaseOrder` | 采购订单：供应商、产品、数量、金额、状态、预计到货 | → Customer，1:1 → OrderMaster |
| `LogisticsOrder` | 物流订单/询价：方式、起运地、目的地、货代、运费、柜号/提单、状态 | → Customer，N:1 → OrderMaster |
| `OrderMaster` | **统一订单主表**：编号、状态、金额、交期、负责人 | 1:1 采购，1:N 物流，1:N 货物/笔记/附件 |
| `OrderLink` | **关联表**：采购 ↔ 物流（整单/部分/分批/参考），可解除 | → OrderMaster / Customer / User |
| `OrderItem` | 货物：品名、SKU、数量、重量、体积、货值、HS、图片 | → OrderMaster / 采购 / 物流 / Attachment |
| `Shipment` | 运输批次：船司、船名航次、柜号、封号、提单、港口、ETD/ETA | → LogisticsOrder，1:N 轨迹 |
| `TrackingEvent` | 轨迹时间节点：时间、状态、地点、描述、来源、里程碑 | → LogisticsOrder / Shipment |
| `FollowUpTask` | 跟进任务：第 N 天、到期日、状态、完成人 | → Customer，唯一键（客户+天数+日期）保证幂等 |
| `FollowUpRule` | 可配置的艾宾浩斯节奏 | — |
| `Note` | 备注：总览/采购/物流/订单、草稿/正式 | → Customer / OrderMaster / User |
| `Attachment` | 附件：图片/文档、存储驱动、URL、大小 | → 客户/订单/货物/物流/备注 |
| `AuditLog` | 审计日志（只追加，无删除接口） | → User / Customer |
| `VersionSnapshot` | 版本快照：实体、版本号、before/after 差异、快照 JSON | → Customer / OrderMaster / User |
| `Notification` | 站内通知（每日汇总去重键） | → User / Customer |
| `BackupRecord` | 备份记录：时间戳文件名、大小、表计数、状态 | → User |
| `WebPushSubscription` | 浏览器推送订阅（endpoint/p256dh/auth） | → User |
| `ExportLog` | PDF/JSON/CSV 导出日志（含失败原因） | → Customer / User |
| `Setting` | 键值设置（公司信息、Webhook、提醒时间） | — |

迁移：

```bash
npx prisma migrate dev --name init     # 生成迁移 + 应用到本地 SQLite
npm run db:push                        # 或直接同步 schema（演示最省事）
npm run db:provider:postgres           # 切换到 PostgreSQL（改写 provider）
npx prisma migrate dev --name init     # 为 PostgreSQL 生成一版迁移
```

`prisma/migrations/` 内含 SQLite 初始迁移（`20260101000000_init`），可直接 `prisma migrate deploy`。

---

## 权限矩阵

| 权限 | 管理员 | 采购 | 物流 | 只读访客 |
| --- | :-: | :-: | :-: | :-: |
| 查看客户 / 询盘 / 采购 / 物流 | ✅ | ✅ | ✅ | ✅ |
| 新建/编辑客户 | ✅ | ✅ | ✅ | ❌ |
| 删除客户 | ✅ | ❌ | ❌ | ❌ |
| 询盘 / 采购订单维护 | ✅ | ✅ | ❌ | ❌ |
| 物流订单 / 轨迹维护 | ✅ | ❌ | ✅ | ❌ |
| 关联采购 ↔ 物流 | ✅ | ✅ | ✅ | ❌ |
| 备注 / 上传图片 | ✅ | ✅ | ✅ | ❌ |
| 导出 PDF / JSON / CSV | ✅ | ✅ | ✅ | PDF ✅ / 数据 ❌ |
| 查看版本 / 恢复版本 | ✅ | 查看 | 查看 | 只看 |
| 审计日志 | ✅ | ✅ | ✅ | ❌ |
| 提醒任务处理 | ✅ | ✅ | ✅ | ❌ |
| 用户 / 设置 / 备份 | ✅ | ❌ | ❌ | ❌ |

实现：`src/lib/permissions.ts`（矩阵）→ `src/lib/auth.ts#requirePermission` → `src/lib/http.ts#api({ permission })`。**每个 API 都在服务端重新校验**，UI 隐藏只是体验优化。

---

## 实时协作

- 服务端：`src/lib/events.ts` 进程内 hub（环形缓冲 + 单调递增 id）；所有写操作调用 `publishEvent`。
- 客户端：`src/lib/client/hooks.ts#useRealtime` 优先 `EventSource('/api/realtime')`；连接失败自动降级为每 6 秒轮询 `/api/realtime?poll=1&since=N` 补漏。
- 客户详情页收到事件后自动 `mutate()` 重新拉取，并提示「王强 更新了物流订单」。
- 单进程限制：多副本部署时 SSE 事件不跨实例，轮询降级仍可拿到本实例数据；跨实例实时需换 Redis Pub/Sub（README「已知限制」）。

**其他同事能看到什么**

1. 客户详情顶部：「最近更新 王强 · 2 小时前」；
2. 「更新动态」Tab：逐条列出谁、什么时间、对哪个实体、哪些字段从什么改成什么（前 → 后），并标注「实时同步」；
3. 全局 Toast：其他账号保存备注 / 改采购状态 / 更新物流轨迹时，所有在线用户都会收到「王强 更新了物流订单」提示并自动刷新；
4. 仪表盘「最近操作动态」按操作人 + 动作 + 实体实时更新。

---

## 中英文切换

- 位置：顶栏右侧、登录 / 注册页右上角的「中文 / EN」分段按钮。
- 选择写入 Cookie `gv_locale`（一年）并刷新页面，**界面与 PDF 语言保持一致**；刷新、换页、重新登录都保持。
- 中文模式：界面文案、按钮、表头、状态、提示均为中文（品牌名、ETD/ETA 等技术缩写除外）。
- 英文模式：导航、表单、状态、空状态、提示、PDF 全部英文；客户名称、产品描述、备注等**业务数据保持录入原文**（不会强行翻译）。
- 英文首屏做了防闪烁处理：翻译完成前隐藏正文（最长 1.8s 兜底），避免先显示中文再切换。
- 实现：`src/i18n/` — 中文为源文案，`zh-en.json`（890 条完整翻译）+ `extra-en.json`（PDF / 动态补全）+ 数字/时间/人数等动态句式规则；切换时写入 Cookie 并刷新，PDF 在服务端按同一 Cookie 直接生成英文版本。

---

## 跟进提醒（艾宾浩斯）

- 默认节奏：首次咨询或**最后跟进**后的第 **1 / 2 / 4 / 7** 天（可增删、可停用、可改文案）。
- 幂等：`FollowUpTask` 唯一键 `(customerId, ruleDay, dueDateKey)`，worker 重复跑、手动点击、多个实例同时跑都不会重复生成。
- 完成跟进会：任务置 DONE → 刷新客户 `lastFollowUpAt` → 重新生成下一轮任务。
- 逾期：`overdueDays > 7` 即 `isOverdue`，客户列表置顶、仪表盘红色横幅、提醒中心「逾期」分类、顶部导航红点。
- 每日固定时间（默认 09:00，可在设置页修改）：
  1. 统计 `今日需跟进客户 X 个，逾期客户 Y 个`；
  2. 为每个启用用户写站内 `Notification`（按日期去重）；
  3. 通过 Web Push 推送到所有订阅浏览器；
  4. 若开启 Webhook，同时推送企业微信 / 钉钉 / 邮件中转。
- 触发方式三选一（可并存）：
  - `npm run worker`（node-cron，随服务常驻）；
  - `GET /api/cron/daily?secret=$CRON_SECRET`（Vercel Cron / k8s CronJob / GitHub Actions）；
  - 提醒中心「重新生成任务」按钮（只生成任务，不发推送）。

---

## PDF 导出

入口：客户详情右上角「一键导出 PDF」，可选时间范围；同一用户对同一客户 90 秒内重复点击会被服务端锁拒绝（`EXPORT_IN_PROGRESS`），前端按钮同步禁用。

**版面：全出血（full-bleed）+ 明亮高级风**

- 设计语言：米白纸面 `#FBF7EF` + 纯白卡片 + 浅沙色表头 `#F2E9D8` + 铜色细线与点缀，**不使用大块深色背景**；
- 页面左右与底部**零页边距**：白色页眉通栏 + 铜色发丝线、米白页脚通栏贴到纸张底边，表格从纸边延伸到另一侧纸边；
- A4 横向 842×595pt，表格列宽按 842 精确分配，首列/末列自带内边距，文字不贴边；
- 页眉：Logo、公司名、记录标题、客户 / 编号、时间范围；页脚：导出时间、记录范围、`第 X 页 / 共 Y 页`、公司页脚；
- 每个章节独立分页、表头自动重复；章节标题与首行数据绑定，不会出现“标题在页底、表格在下一页”的孤行；
- 图片附录两张一行、左右贴纸边（无左右留白），高清大图可放大查看。

**图片：高清、可放大、零空白**

- 货物表内嵌 40×44pt 缩略图；文末附「货物图片（高清，可放大查看）」两列大图（每张约 387×196pt，源图最高 1600px），PDF 阅读器可继续放大；
- 所有图片使用 **cover 裁切**（按目标框铺满、居中裁边），不出现留白或拉伸变形；
- 缺图时绘制满框的品牌色斜纹占位图（非白块），并标注「无图片 / No image」；
- 上传原图经 `sharp` 自动旋转、缩放、转 JPEG（quality 82），再交给 PDFKit。

**体积：≤ 2 MB**

- 首轮 high 质量渲染；若超过 2 MB 自动降级为 medium（1000px）→ low（不嵌大图）重新渲染；
- 响应头返回 `X-Pdf-Bytes` / `X-Pdf-Quality`，导出日志记录最终大小与质量；
- 验收脚本会断言文件 < 2,097,152 字节。

**中文 / 英文**

- PDF 语言跟随界面语言 Cookie（`gv_locale`），也可用 `?lang=en` 强制指定；
- 中文模式全部中文；英文模式标题、表头、状态、页脚均为英文（客户录入内容保持原文）；
- 中文字体子集内嵌（默认 SimHei，可换 Noto Sans SC），英文与数字同样能渲染。

内容顺序：

1. 客户名称、编号、公司、负责人、状态、导出时间、记录范围
2. 联系人 / 电话 / 邮箱 / 微信 / 国家 / 地址
3. 客户总览 KPI（询盘数、采购订单与金额、物流订单与运费、逾期/最近跟进）
4. 采购询盘汇总
5. 采购订单汇总
6. 物流订单汇总
7. **货物信息明细**：图片缩略图、品名/规格、数量、重量/体积、对应订单号、订单情况（统一/采购/物流三层）、物流查询轨迹、备注、时间节点、跟进人、最后更新时间
8. 物流查询轨迹（全部节点）
9. 跟进备注
10. **货物高清图片附录**
11. 导出人 / 导出时间 / 系统说明

> 手机与电脑均可查看：A4 横向在手机上横屏阅读、可双指放大；高清附录保证放大后依旧清晰。网页本身已做移动端适配（卡片列表、横向滚动表格、可折叠侧栏）。

---

## 备份与恢复

- 手动：设置 → 备份与恢复 → 立即备份；自动：worker 每日 `BACKUP_CRON`（默认 02:30）。
- 文件名：`backup-YYYYMMDD-HHmmss.json`（Asia/Shanghai 时间），包含全部 22 张表；同时写 `BackupRecord`（大小、表计数、触发方式）。
- 保留最近 `BACKUP_KEEP`（默认 30）份，超出自动清理（文件和记录）。
- 下载：备份列表「下载」；恢复：输入 `RESTORE` 确认 → 单事务清空并按外键顺序重建 → 校验当前登录账号是否在备份中（不在则拒绝，避免锁死）→ 写审计。
- 建议：恢复前先手动备份当前库；恢复期间停止写入。

---

## PWA 与桌面通知

**授权步骤（Chrome / Edge）**

1. 用 `https://` 或 `http://localhost` 打开系统（Service Worker 仅在这两种环境注册）。
2. 登录后首页会出现「开启浏览器桌面提醒」横幅（或到设置 → 桌面通知）。
3. 点击「开启桌面通知」→ 浏览器地址栏左侧弹窗选择「允许」。
4. 订阅成功后点「发送测试」，系统通知中心应出现测试推送。
5. 每日 09:00（可配置）worker 推送「今日需跟进客户 X 个，逾期客户 Y 个」，点击通知直接进入提醒中心。

**VAPID 密钥生成**

```bash
npx web-push generate-vapid-keys
# 填入 .env：VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT
```

未配置密钥时：前端提示「服务器未配置 VAPID」，功能自动降级，不影响站内提醒。

**降级链**：桌面推送不可用 → 站内提醒中心 + 仪表盘统计卡 → 企业微信/钉钉/邮件 Webhook（设置页开启）→ 外部 Cron 调 `/api/cron/daily`。

---

## Docker 部署（PostgreSQL）

```bash
cp .env.example .env
# 至少修改：AUTH_SECRET、CRON_SECRET、POSTGRES_PASSWORD、VAPID_*（可选）
docker compose up -d --build
docker compose --profile seed run --rm seed     # 首次灌入演示数据（可选）
open http://localhost:3000
```

服务说明：

| 服务 | 作用 |
| --- | --- |
| `db` | PostgreSQL 16（volume `pgdata`） |
| `migrate` | 一次性 `prisma db push`（服务端 provider 已在镜像构建时切到 postgresql） |
| `web` | Next.js standalone（`server.js`），端口 `${WEB_PORT:-3000}`，healthcheck `/api/health` |
| `worker` | node-cron：任务生成 / 每日推送 / 自动备份 |
| `seed` | profile `seed`，一次性写入演示数据 |

常用命令：

```bash
docker compose logs -f web
docker compose --profile seed run --rm seed    # 重新灌演示数据（SEED_FORCE=1 可覆盖）
docker compose down            # 停止（保留数据）
docker compose down -v         # 删除数据库与上传文件（谨慎）
```

**外置 S3**：把 `STORAGE_DRIVER=s3` 与 `S3_*` 填好；镜像包含 `@aws-sdk/client-s3`（动态导入），如使用裁剪镜像请确认该依赖被打包（`next.config.mjs` 可加 `outputFileTracingIncludes`）。

---

## 环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | `file:./dev.db` | SQLite 路径或 PostgreSQL DSN |
| `AUTH_SECRET` | 开发占位 | **必须修改**，JWT 签名密钥（`openssl rand -base64 48`） |
| `AUTH_COOKIE_NAME` | `gv_session` | 会话 Cookie 名 |
| `SESSION_TTL_HOURS` | `168` | 会话有效期 |
| `COOKIE_SECURE` | 生产默认 true | 纯 HTTP 内网演示设为 `false`，否则浏览器/脚本可能丢弃 Cookie |
| `APP_URL` / `APP_NAME` | localhost / Global Vertical | 站点地址与品牌名 |
| `STORAGE_DRIVER` | `local` | `local` 或 `s3` |
| `UPLOAD_DIR` | `./storage/uploads` | 本地上传目录 |
| `BACKUP_DIR` | `./storage/backups` | 备份目录 |
| `MAX_UPLOAD_MB` | `10` | 单文件上限（服务端强校验） |
| `S3_*` | — | endpoint / region / bucket / key / secret / path-style |
| `PDF_FONT_PATH` | `./public/fonts/SimHei.ttf` | 中文字体（内嵌） |
| `PDF_LOGO_PATH` | `./public/brand/logo.png` | PDF 页眉 Logo |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | — | Web Push |
| `CRON_SECRET` | — | `/api/cron/*` 校验 |
| `DAILY_DIGEST_CRON` / `FOLLOWUP_CRON` / `BACKUP_CRON` | 09:00 / 08:00 / 02:30 | Asia/Shanghai |
| `BACKUP_KEEP` | `30` | 备份保留份数 |
| `WECOM_WEBHOOK_URL` / `DINGTALK_WEBHOOK_URL` / `EMAIL_WEBHOOK_URL` | — | 降级通知；也可在设置页填写 |
| `REGISTRATION_OPEN` | 开启 | `false` 关闭自助注册 |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | admin@… / GlobalVertical | 种子管理员（登录名 GlobalVertical） |

---

## 测试

```bash
npm run typecheck     # TypeScript 全量类型检查（0 error）
npm test              # Vitest：跟进节奏、权限矩阵、状态推导、表单校验、CSV、版本差异
npm run smoke         # 端到端验收（需服务已启动）：20 项 API + PDF + 备份 + 权限
```

覆盖点：

- `tests/followup.test.ts`：1/2/4/7 天到期计算、下次跟进、逾期天数、高逾期阈值、snooze。
- `tests/permissions.test.ts`：四种角色的读写边界、额外权限 JSON、损坏 JSON 容错。
- `tests/order-status.test.ts`：采购/物流状态 → 统一订单状态（含取消、未知状态）。
- `tests/validators.test.ts`：客户/询盘/货物/轨迹/登录注册的必填与默认值。
- `tests/export-csv.test.ts`：BOM、板块行、引号与换行转义。
- `tests/versions.test.ts`：快照序列化、字段级 diff、噪声过滤。
- `tests/i18n.test.ts`：词典完整性（>900 条、无中文泄露）、动态句式、PDF 标签、未命中时数据不被改写。

界面验收按 [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md) 逐条执行（含「他人搜索同一客户看到最新备注」「导出 PDF 含图片/轨迹」等）。

---

## API

完整清单（方法、权限、参数、示例响应）见 **[docs/API.md](docs/API.md)**。全部接口统一信封：

```json
{ "ok": true, "data": { } }
{ "ok": false, "error": { "code": "FORBIDDEN", "message": "当前角色没有该操作权限" } }
```

核心路由：

```
POST   /api/auth/register | login | logout        GET /api/auth/me
GET    /api/customers?q=&overdue=1&page=          POST   /api/customers
GET    /api/customers/:id                          PATCH  /api/customers/:id   DELETE /api/customers/:id
GET    /api/customers/:id/export/pdf|json|csv?from=&to=
GET    /api/customers/:id/inquiries                POST   /api/customers/:id/inquiries
GET    /api/customers/:id/purchase-orders          POST   /api/customers/:id/purchase-orders
GET    /api/customers/:id/logistics-orders         POST   /api/customers/:id/logistics-orders
POST   /api/logistics-orders/:id/tracking          PATCH  /api/tracking/:id
GET    /api/orders?q=&status=                      GET    /api/orders/:id
POST   /api/orders/:id/items                       POST   /api/orders/:id/links
GET    /api/reminders?filter=today|overdue|...     POST   /api/reminders/generate
POST   /api/uploads                                GET    /api/files/*
GET    /api/versions?customerId=                   POST   /api/versions/:id/restore
GET    /api/audit?customerId=                      GET    /api/stats
GET    /api/settings | PUT                         GET/PUT /api/settings/followup-rules
GET/POST /api/users                                PATCH/DELETE /api/users/:id
GET/POST /api/backups                              GET /api/backups/:id/download   POST /api/backups/restore
GET/POST/DELETE /api/push                          GET    /api/notifications
GET    /api/realtime (SSE) | ?poll=1&since=N       GET    /api/cron/daily|followup|backup?secret=
GET    /api/health                                  POST   /api/notes/draft
```

---

## 项目结构

```
inquiry-tracker/
├─ prisma/
│  ├─ schema.prisma            # 22 个模型，SQLite/PostgreSQL 通用
│  ├─ seed.ts                  # 3 客户完整演示数据（含图片、轨迹、快照、基线备份）
│  ├─ demo-images.ts           # 零依赖 PNG 生成器（演示货物图片）
│  └─ migrations/              # 初始迁移（SQLite）
├─ public/
│  ├─ brand/logo.png           # 公司 Logo（UI + PDF 页眉）
│  ├─ fonts/SimHei.ttf         # PDF 中文字体（可替换为 Noto Sans SC）
│  ├─ icons/                   # PWA 图标 192/512
│  ├─ manifest.webmanifest     # PWA 清单
│  ├─ sw.js                    # Service Worker（离线壳 + push）
│  └─ offline.html
├─ src/
│  ├─ app/
│  │  ├─ (app)/                # 登录后布局与页面
│  │  │  ├─ dashboard/ customers/ customers/[id]/ orders/ orders/[id]/
│  │  │  ├─ reminders/ stats/ settings/
│  │  ├─ api/                  # Route Handlers（auth/customers/orders/...）
│  │  ├─ login/ register/ layout.tsx globals.css page.tsx
│  ├─ components/
│  │  ├─ app-shell.tsx global-search.tsx toast.tsx push-setup.tsx
│  │  ├─ customers/            # 列表、详情、采购/物流/订单/备注/版本、表单
│  │  ├─ orders/ reminders/ settings/ ui/
│  ├─ lib/
│  │  ├─ prisma.ts auth.ts permissions.ts http.ts errors.ts validators.ts
│  │  ├─ audit.ts versions.ts followup.ts push.ts settings.ts backup.ts
│  │  ├─ pdf.ts export-data.ts storage.ts s3.ts events.ts sequence.ts types.ts utils.ts
│  │  ├─ services/             # customers / purchasing / logistics / orders / notes
│  │  └─ client/               # api.ts hooks.ts
│  ├─ types/api.ts             # API DTO
│  ├─ worker/index.ts          # node-cron worker
│  └─ middleware.ts            # Edge 路由守卫
├─ tests/                      # Vitest
├─ docs/API.md  docs/ACCEPTANCE.md
├─ Dockerfile  docker-compose.yml  .dockerignore
├─ scripts/db-provider.mjs
├─ package.json  tsconfig.json  next.config.mjs  tailwind.config.ts  vitest.config.ts
└─ .env.example
```

---

## 验收清单

完整版见 [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md)。核心 6 条：

| # | 验收项 | 期望 |
| --- | --- | --- |
| 1 | 顶部输入客户名 | 自动补全出现客户；进入详情看到「采购板块 / 物流板块」两个 Tab |
| 2 | 采购/物流合作订单互通 | 采购单显示关联物流状态与最新轨迹；物流改状态后采购侧与统一订单同步变化 |
| 3 | 每次更新有版本快照 | 编辑客户/改状态后，「版本与审计」出现新快照，可查看 before→after 并恢复 |
| 4 | 他人搜索同一客户看到最新备注 | 两个浏览器登录不同账号，A 保存备注，B 在客户详情无需刷新即收到更新（或 ≤6s 轮询） |
| 5 | 导出 PDF | 包含客户信息、询盘/采购/物流汇总、货物表（品名、图片、订单号、订单情况、轨迹、备注、时间节点）、分页与页码 |
| 6 | 超过 7 天未跟进 | 客户出现在提醒中心「逾期」、首页统计与列表置顶；每日汇总推送「今日需跟进 X 个，逾期 Y 个」 |

---

## 常见问题

**1. `npm install` 报 ERESOLVE / react@undefined**  
使用 `npm install --legacy-peer-deps`（README 已默认）。若 C 盘空间不足导致半安装，删除 `node_modules` 与 `package-lock.json` 后重试。

**2. PDF 中文变方块或空白**  
确认 `public/fonts/SimHei.ttf` 存在且 `PDF_FONT_PATH` 指向它；也可换成 Noto Sans SC。字体缺失时服务端会打印警告并回退 Helvetica（中文不可见）。

**3. Windows 下 PDF 导出 500**  
检查 `public/fonts` 读取权限与 `storage/` 写入权限；`pdfkit` 需要 Node 运行时（路由已声明 `runtime = 'nodejs'`）。

**4. 实时更新不生效**  
反向代理（Nginx）需关闭对 `/api/realtime` 的缓冲：`proxy_buffering off;` 且允许长连接；前端会自动降级为轮询。

**5. 桌面通知收不到**  
必须 HTTPS 或 localhost；浏览器站点设置中允许通知；确认 `VAPID_*` 已配置且 `worker` 在跑；用「发送测试」排查。

**6. 切换 PostgreSQL 后 Prisma 报 provider 不匹配**  
执行 `npm run db:provider:postgres && npx prisma generate && npx prisma db push`；切回 SQLite 用 `npm run db:provider:sqlite`。

**7. 备份恢复后无法登录**  
恢复接口会校验当前账号是否在备份中并拒绝不安全恢复；请使用包含该账号的备份，或先在备份库中创建同邮箱管理员。

**8. 时间显示与本地差 8 小时**  
系统统一按 `Asia/Shanghai` 格式化（`src/lib/utils.ts` 常量），服务器 `TZ` 建议设为 `Asia/Shanghai`。

---

## 已知限制与默认决策

| 项 | 默认实现 | 说明 |
| --- | --- | --- |
| 实时通道 | SSE + 轮询降级（非原生 WebSocket） | Next.js App Router 无内置 WS；需求允许「WebSocket 或轮询」，SSE 更贴合部署。多副本需外接 Redis |
| 数据库 | SQLite 本地 / PostgreSQL 容器 | 同一份 schema；未使用 enum/json 以保证双库兼容 |
| 图片处理 | sharp 缩放 + JPEG 压缩 + PDF cover 裁切 | 上传原图仍完整保存；PDF 内为压缩后的高清副本 |
| 双语实现 | 中文源文案 + 运行时英文 copy deck + 服务端 PDF 词典 | 业务数据（客户名、备注、产品描述）保持原文，不做机器翻译 |
| 备份粒度 | 全库 JSON | 单客户导出用 JSON/CSV；未做增量备份 |
| 审计不可删除 | 无删除 API；仅管理员可查看 | 满足「审计日志不可随意删除」 |
| 删除语义 | 业务实体软删除 | 保留关系与审计；`deletedAt` 过滤查询 |
| 时区 | Asia/Shanghai 固定 | 多时区部署可改为按用户时区 |
| 上传校验 | MIME + 大小（10MB）+ 扩展名白名单 | 未做病毒扫描；公网部署建议接入对象存储 + 安全扫描 |
| 密码策略 | ≥ 8 位（注册），bcrypt 10 轮 | 可接企业 SSO |
| 通知去重 | `Notification.dedupeKey` + 任务唯一键 | worker 多实例同时跑也安全 |

---

**License**：演示项目，图片与字体仅用于本地演示；商用请替换为自有素材与开源字体（如 Noto Sans SC / 思源黑体）。
