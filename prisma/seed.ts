/* eslint-disable no-console */
import bcrypt from 'bcryptjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../src/lib/prisma';
import { recordAudit } from '../src/lib/audit';
import { generateFollowUpTasks, refreshCustomerMetrics } from '../src/lib/followup';
import { createBackup } from '../src/lib/backup';
import { uploadRoot } from '../src/lib/storage';
import { deriveOrderStatus } from '../src/lib/services/orders';
import { demoProductPng } from './demo-images';
import { DEFAULT_RULES } from '../src/lib/followup';

const ADMIN_EMAIL = (process.env.SEED_ADMIN_EMAIL || 'admin@globalvertical.local').toLowerCase();
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'GlobalVertical';
const STAFF_PASSWORD = 'Staff@12345';

const DAY = 86_400_000;
const now = new Date();
const daysAgo = (n: number) => new Date(now.getTime() - n * DAY);
const daysAhead = (n: number) => new Date(now.getTime() + n * DAY);

async function main() {
  const customerCount = await prisma.customer.count();
  if (customerCount > 0 && process.env.SEED_FORCE !== '1') {
    console.log(`⚠️  数据库中已有 ${customerCount} 个客户，跳过种子数据。`);
    console.log('   如需重新灌入演示数据：$env:SEED_FORCE="1"; npm run db:seed');
    return;
  }

  console.log('🌱 正在写入 Global Vertical 演示数据…');

  // ---------------------------------------------------------------- roles
  const roleSeed = [
    { key: 'ADMIN', name: '管理员', description: '管理全部客户、订单、用户、备份与系统设置' },
    { key: 'PURCHASING', name: '采购', description: '维护采购板块（询盘、采购订单）并联动物流订单' },
    { key: 'LOGISTICS', name: '物流', description: '维护物流板块（询价、运输、货物、轨迹）' },
    { key: 'VIEWER', name: '只读访客', description: '只能搜索与查看，不能做任何修改' }
  ];
  const roles: Record<string, { id: number }> = {};
  for (const role of roleSeed) {
    roles[role.key] = await prisma.role.upsert({
      where: { key: role.key },
      update: { name: role.name, description: role.description },
      create: { ...role, isSystem: true }
    });
  }

  // ---------------------------------------------------------------- users
  const admin = await prisma.user.upsert({
    where: { email: ADMIN_EMAIL },
    update: {},
    create: {
      email: ADMIN_EMAIL,
      name: 'GlobalVertical',
      passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10),
      roleId: roles.ADMIN.id,
      jobTitle: 'Operations Director',
      phone: '+86 138 0000 0001'
    }
  });
  const purchaser = await prisma.user.upsert({
    where: { email: 'purchase@globalvertical.local' },
    update: {},
    create: {
      email: 'purchase@globalvertical.local',
      name: '李婷（采购）',
      passwordHash: await bcrypt.hash(STAFF_PASSWORD, 10),
      roleId: roles.PURCHASING.id,
      jobTitle: '采购跟单',
      phone: '+86 138 0000 0002'
    }
  });
  const logistician = await prisma.user.upsert({
    where: { email: 'logistics@globalvertical.local' },
    update: {},
    create: {
      email: 'logistics@globalvertical.local',
      name: '王强（物流）',
      passwordHash: await bcrypt.hash(STAFF_PASSWORD, 10),
      roleId: roles.LOGISTICS.id,
      jobTitle: '澳洲线操作',
      phone: '+86 138 0000 0003'
    }
  });
  const viewer = await prisma.user.upsert({
    where: { email: 'viewer@globalvertical.local' },
    update: {},
    create: {
      email: 'viewer@globalvertical.local',
      name: 'Emily（访客）',
      passwordHash: await bcrypt.hash(STAFF_PASSWORD, 10),
      roleId: roles.VIEWER.id,
      jobTitle: '实习生'
    }
  });

  // ------------------------------------------------------- follow-up rules
  for (const [index, rule] of DEFAULT_RULES.entries()) {
    await prisma.followUpRule.upsert({
      where: { day: rule.day },
      update: { label: rule.label, template: rule.template ?? '' },
      create: {
        day: rule.day,
        label: rule.label,
        template: rule.template ?? '',
        isActive: true,
        sortOrder: index
      }
    });
  }

  // ------------------------------------------------------------- settings
  await prisma.setting.upsert({
    where: { key: 'app.settings' },
    update: {},
    create: {
      key: 'app.settings',
      value: JSON.stringify({
        companyName: 'Global Vertical',
        companyContact: 'Global Vertical · 中澳专线 & 跨境采购',
        pdfFooter: 'Global Vertical · 客户订单信息记录 · 内部资料，请妥善保管',
        dailyDigestTime: '09:00',
        digestEnabled: true,
        overdueHighlightDays: 7,
        webhookEnabled: false
      })
    }
  });

  // --------------------------------------------------------------- images
  const imageDir = path.join(uploadRoot(), 'demo');
  await fs.mkdir(imageDir, { recursive: true });
  const demoImages: Record<string, { file: string; buffer: Buffer }> = {};
  for (const [key, kind] of Object.entries({
    table: 'table',
    chair: 'chair',
    stroller: 'stroller',
    window: 'window'
  }) as Array<[string, 'table' | 'chair' | 'stroller' | 'window']>) {
    const buffer = demoProductPng(kind, 480, 360);
    const file = `demo-${key}.png`;
    await fs.writeFile(path.join(imageDir, file), buffer);
    demoImages[key] = { file, buffer };
  }

  // -------------------------------------------------------------- helpers
  async function attachItemImage(opts: {
    customerId: string;
    orderMasterId: string;
    orderItemId: string;
    key: string;
    caption: string;
  }) {
    const image = demoImages[opts.key];
    const attachment = await prisma.attachment.create({
      data: {
        customerId: opts.customerId,
        orderMasterId: opts.orderMasterId,
        orderItemId: opts.orderItemId,
        filename: `${opts.caption}.png`,
        storedName: `demo/${image.file}`,
        mimeType: 'image/png',
        size: image.buffer.byteLength,
        kind: 'IMAGE',
        url: `/api/files/demo/${image.file}`,
        storageDriver: 'local',
        uploadedById: admin.id
      }
    });
    await prisma.orderItem.update({
      where: { id: opts.orderItemId },
      data: { imageUrl: attachment.url, imageAttachmentId: attachment.id }
    });
    return attachment;
  }

  async function auditSnapshot(input: {
    entityType: string;
    entityId: string;
    customerId: string;
    action: string;
    summary: string;
    after: unknown;
    before?: unknown;
    orderMasterId?: string;
  }) {
    await recordAudit(prisma, {
      userId: admin.id,
      actorName: admin.name,
      actorRole: '管理员',
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      customerId: input.customerId,
      orderMasterId: input.orderMasterId,
      summary: input.summary,
      before: input.before,
      after: input.after
    });
  }

  // ============================================================ 客户 1
  const c1 = await prisma.customer.create({
    data: {
      code: 'CUS-0001',
      name: '澳美精品家居',
      company: 'AUMEI HOME PTY LTD',
      contactName: '陈静 / Jessica Chen',
      phone: '+61 412 345 678',
      email: 'jessica@aumeihome.com.au',
      wechat: 'jessica_chen_au',
      country: 'Australia',
      address: '12 Harbour View Rd, Chatswood NSW 2067',
      source: 'FAIR',
      tags: JSON.stringify(['A 类重点', '家具', '悉尼']),
      level: 'A',
      status: 'ACTIVE',
      remark: '2026 悉尼家具展现场开发，主推北美胡桃木餐桌椅套装，赶圣诞档期。',
      ownerId: purchaser.id,
      createdById: admin.id,
      lastFollowUpAt: daysAgo(1),
      lastContactAt: daysAgo(1)
    }
  });
  await auditSnapshot({
    entityType: 'CUSTOMER',
    entityId: c1.id,
    customerId: c1.id,
    action: 'CREATE',
    summary: `新建客户 ${c1.name}`,
    after: c1
  });

  const c1Inquiry = await prisma.inquiry.create({
    data: {
      inquiryNo: 'INQ-0001',
      customerId: c1.id,
      inquiryAt: daysAgo(20),
      source: 'FAIR',
      productRequirement: '北欧风实木餐桌 1800×900mm，胡桃木色，OEM 贴牌，首批 120 张；配套餐椅 480 把。',
      quantity: '120 张 + 480 把',
      targetPrice: 42000,
      quotedAmount: 45600,
      quotedCurrency: 'USD',
      quoteStatus: 'ACCEPTED',
      followUpStatus: 'WON',
      priority: 'HIGH',
      ownerId: purchaser.id,
      createdById: purchaser.id,
      remark: '客户要求 12 月中前到悉尼，赶圣诞档期；包装需印客户 Logo。'
    }
  });

  const c1Master = await prisma.orderMaster.create({
    data: {
      orderNo: 'SO-2026-0001',
      customerId: c1.id,
      title: 'AUMEI · 胡桃木餐桌椅套装（圣诞档）',
      status: deriveOrderStatus('PRODUCTION', ['IN_TRANSIT']),
      totalAmount: 41800,
      currency: 'USD',
      orderDate: daysAgo(18),
      promisedDate: daysAhead(30),
      ownerId: purchaser.id,
      createdById: purchaser.id,
      remark: '统一订单主表：采购生产 + 海运在途，状态自动联动。'
    }
  });

  const c1PO = await prisma.purchaseOrder.create({
    data: {
      poNo: 'PO-2026-0001',
      customerId: c1.id,
      orderMasterId: c1Master.id,
      supplier: '佛山顺德森屿家具制造有限公司',
      productSummary: '胡桃木实木餐桌 120 张 + 配套布艺餐椅 480 把',
      quantity: '120 张 / 480 把',
      amount: 41800,
      currency: 'USD',
      status: 'PRODUCTION',
      orderedAt: daysAgo(18),
      expectedAt: daysAhead(10),
      ownerId: purchaser.id,
      remark: '已付 30% 定金，尾款见提单副本。'
    }
  });

  const c1LO = await prisma.logisticsOrder.create({
    data: {
      loNo: 'LO-2026-0001',
      customerId: c1.id,
      orderMasterId: c1Master.id,
      mode: 'SEA',
      origin: '深圳蛇口',
      destination: 'Sydney Port Botany',
      forwarder: 'GV Logistics · 中澳专线',
      freightCost: 3850,
      currency: 'USD',
      status: 'IN_TRANSIT',
      quoteNo: 'Q-2026-1108',
      etd: daysAgo(5),
      eta: daysAhead(23),
      containerNo: 'MSCU7845123',
      blNo: 'MEDUQ1234567',
      trackingNo: 'GVSZ20261108001',
      trackingUrl: 'https://www.msc.com/track?bl=MEDUQ1234567',
      ownerId: logistician.id,
      remark: '整柜 40HQ，客户指定 12 月 18 日前送到仓库。'
    }
  });

  const c1Shipment = await prisma.shipment.create({
    data: {
      shipmentNo: 'SHP-2026-0001',
      logisticsOrderId: c1LO.id,
      mode: 'SEA',
      carrier: 'MSC',
      containerNo: 'MSCU7845123',
      sealNo: 'SL887120',
      blNo: 'MEDUQ1234567',
      vessel: 'MSC ANNA',
      voyage: 'QJ123A',
      portOfLoading: 'CNSHK',
      portOfDischarge: 'AUSYD',
      etd: daysAgo(5),
      eta: daysAhead(23),
      status: 'IN_TRANSIT',
      packageCount: 240,
      grossWeightKg: 5300,
      volumeCbm: 41.2
    }
  });

  const c1Item1 = await prisma.orderItem.create({
    data: {
      customerId: c1.id,
      orderMasterId: c1Master.id,
      purchaseOrderId: c1PO.id,
      logisticsOrderId: c1LO.id,
      name: '胡桃木实木餐桌 1800mm',
      description: '北美胡桃木，哑光木蜡油，OEM 客户 Logo 钢印',
      sku: 'TBL-WAL-1800',
      quantity: 120,
      unit: 'PCS',
      unitWeightKg: 17.5,
      totalWeightKg: 2100,
      volumeCbm: 26.4,
      packageCount: 120,
      declaredValue: 27600,
      currency: 'USD',
      hsCode: '9403.60',
      remark: '易刮花，需珍珠棉护角。'
    }
  });
  await attachItemImage({ customerId: c1.id, orderMasterId: c1Master.id, orderItemId: c1Item1.id, key: 'table', caption: '胡桃木餐桌-实拍' });

  const c1Item2 = await prisma.orderItem.create({
    data: {
      customerId: c1.id,
      orderMasterId: c1Master.id,
      purchaseOrderId: c1PO.id,
      logisticsOrderId: c1LO.id,
      name: '北欧布艺餐椅',
      description: '深灰亚麻布，实木椅脚，可拆洗座套',
      sku: 'CHR-NRD-01',
      quantity: 480,
      unit: 'PCS',
      unitWeightKg: 6.2,
      totalWeightKg: 2976,
      volumeCbm: 14.8,
      packageCount: 120,
      declaredValue: 14200,
      currency: 'USD',
      hsCode: '9401.61',
      remark: '与餐桌同柜，按 4 把/箱打包。'
    }
  });
  await attachItemImage({ customerId: c1.id, orderMasterId: c1Master.id, orderItemId: c1Item2.id, key: 'chair', caption: '布艺餐椅-样品' });

  const c1Item3 = await prisma.orderItem.create({
    data: {
      customerId: c1.id,
      orderMasterId: c1Master.id,
      purchaseOrderId: c1PO.id,
      logisticsOrderId: c1LO.id,
      name: '实木茶几（无图片示例）',
      description: '1200×600mm，用于演示 PDF 中的缺图占位',
      sku: 'TBL-COF-1200',
      quantity: 30,
      unit: 'PCS',
      unitWeightKg: 12,
      totalWeightKg: 360,
      volumeCbm: 4.2,
      declaredValue: 2400,
      currency: 'USD',
      hsCode: '9403.60',
      remark: '图片待工厂补拍。'
    }
  });

  const c1Tracking = [
    { days: 6, status: 'PICKED_UP', location: '佛山顺德工厂', desc: '工厂装柜完成，拖车提货离厂', milestone: true },
    { days: 5, status: 'DEPARTED', location: '深圳蛇口港', desc: '重柜还码头，完成报关放行', milestone: true },
    { days: 4, status: 'IN_TRANSIT', location: '南海海域', desc: 'MSC ANNA 已开航，预计 23 天后抵达悉尼' },
    { days: 2, status: 'INFO', location: '新加坡中转', desc: '船舶按计划经新加坡加油，未延误' }
  ];
  for (const event of c1Tracking) {
    await prisma.trackingEvent.create({
      data: {
        logisticsOrderId: c1LO.id,
        shipmentId: c1Shipment.id,
        eventAt: daysAgo(event.days),
        status: event.status,
        location: event.location,
        description: event.desc,
        source: 'MANUAL',
        isMilestone: Boolean(event.milestone),
        createdById: logistician.id
      }
    });
  }
  await prisma.logisticsOrder.update({ where: { id: c1LO.id }, data: { lastTrackingAt: daysAgo(2) } });

  await prisma.orderLink.create({
    data: {
      customerId: c1.id,
      orderMasterId: c1Master.id,
      fromType: 'PURCHASE',
      fromId: c1PO.id,
      toType: 'LOGISTICS',
      toId: c1LO.id,
      relationType: 'FULFILLMENT',
      note: '整柜出运，采购单与物流单一一对应',
      createdById: admin.id
    }
  });
  await prisma.inquiry.update({ where: { id: c1Inquiry.id }, data: { orderId: c1Master.id } });

  await prisma.note.createMany({
    data: [
      {
        customerId: c1.id,
        orderMasterId: c1Master.id,
        scope: 'CUSTOMER',
        content: '客户确认圣诞档期必须 12/18 前到仓，已与货代锁定 11/22 船期，ETD 11/23。',
        authorId: purchaser.id,
        createdAt: daysAgo(9)
      },
      {
        customerId: c1.id,
        orderMasterId: c1Master.id,
        scope: 'LOGISTICS',
        content: '柜号 MSCU7845123，40HQ，已买一切险，保费 USD 420 已计入成本。',
        authorId: logistician.id,
        createdAt: daysAgo(4)
      },
      {
        customerId: c1.id,
        orderMasterId: c1Master.id,
        scope: 'PURCHASE',
        content: '工厂反馈餐桌木蜡油需静置 48 小时，预计 11/20 全部完工，不影响到港。',
        authorId: purchaser.id,
        createdAt: daysAgo(2)
      }
    ]
  });

  await auditSnapshot({
    entityType: 'ORDER',
    entityId: c1Master.id,
    customerId: c1.id,
    orderMasterId: c1Master.id,
    action: 'CREATE',
    summary: `创建统一订单 ${c1Master.orderNo}`,
    after: c1Master
  });
  await auditSnapshot({
    entityType: 'PURCHASE_ORDER',
    entityId: c1PO.id,
    customerId: c1.id,
    orderMasterId: c1Master.id,
    action: 'STATUS_CHANGE',
    summary: `采购订单 ${c1PO.poNo} 状态：CONFIRMED → PRODUCTION`,
    before: { ...c1PO, status: 'CONFIRMED' },
    after: c1PO
  });
  await auditSnapshot({
    entityType: 'LOGISTICS_ORDER',
    entityId: c1LO.id,
    customerId: c1.id,
    orderMasterId: c1Master.id,
    action: 'STATUS_CHANGE',
    summary: `物流订单 ${c1LO.loNo} 状态：BOOKED → IN_TRANSIT`,
    before: { ...c1LO, status: 'BOOKED' },
    after: c1LO
  });

  // 客户资料的一次历史版本（演示按时间点恢复）
  const c1Before = { ...c1 };
  const c1Updated = await prisma.customer.update({
    where: { id: c1.id },
    data: { level: 'A', tags: JSON.stringify(['A 类重点', '家具', '悉尼', '圣诞档']), remark: c1.remark + ' 2026-11 追加：圣诞档加急，需每周两次进度同步。' }
  });
  await auditSnapshot({
    entityType: 'CUSTOMER',
    entityId: c1.id,
    customerId: c1.id,
    action: 'UPDATE',
    summary: '补充客户标签与加急说明',
    before: c1Before,
    after: c1Updated
  });

  // ============================================================ 客户 2
  const c2 = await prisma.customer.create({
    data: {
      code: 'CUS-0002',
      name: '墨尔本母婴优选',
      company: 'MELB MUM & BABY PTY LTD',
      contactName: 'Linda Wang',
      phone: '+61 433 998 210',
      email: 'linda@melbmum.com.au',
      wechat: 'lindawang_melb',
      country: 'Australia',
      address: '88 Spencer St, Melbourne VIC 3000',
      source: 'WEBSITE',
      tags: JSON.stringify(['母婴', '复购', '账期 30 天']),
      level: 'B',
      remark: '复购客户，账期 30 天；上一单因清关文件延误 5 天，本次需提前准备。',
      ownerId: purchaser.id,
      createdById: admin.id,
      lastFollowUpAt: daysAgo(12),
      lastContactAt: daysAgo(12)
    }
  });
  await auditSnapshot({
    entityType: 'CUSTOMER',
    entityId: c2.id,
    customerId: c2.id,
    action: 'CREATE',
    summary: `新建客户 ${c2.name}`,
    after: c2
  });

  const c2Inquiry = await prisma.inquiry.create({
    data: {
      inquiryNo: 'INQ-0002',
      customerId: c2.id,
      inquiryAt: daysAgo(14),
      source: 'WEBSITE',
      productRequirement: '婴儿推车 3 合 1（欧标 EN1888）200 台；婴儿床 120 张，需 SGS 报告。',
      quantity: '200 台 + 120 张',
      targetPrice: 17000,
      quotedAmount: 18600,
      quotedCurrency: 'USD',
      quoteStatus: 'QUOTED',
      followUpStatus: 'QUOTED',
      priority: 'HIGH',
      ownerId: purchaser.id,
      createdById: purchaser.id,
      remark: '客户正在比价，需强调 EN1888 + SGS 双认证。'
    }
  });

  const c2Master = await prisma.orderMaster.create({
    data: {
      orderNo: 'SO-2026-0002',
      customerId: c2.id,
      title: 'MELB MUM · 婴儿推车 + 婴儿床',
      status: deriveOrderStatus('CONFIRMED', ['BOOKED']),
      totalAmount: 14800,
      currency: 'USD',
      orderDate: daysAgo(10),
      promisedDate: daysAhead(30),
      ownerId: purchaser.id,
      createdById: purchaser.id,
      remark: '客户要求分两批出运，首批推车先走。'
    }
  });

  const c2PO = await prisma.purchaseOrder.create({
    data: {
      poNo: 'PO-2026-0002',
      customerId: c2.id,
      orderMasterId: c2Master.id,
      supplier: '宁波贝儿婴童用品有限公司',
      productSummary: '婴儿推车 200 台 + 实木婴儿床 120 张',
      quantity: '200 台 / 120 张',
      amount: 14800,
      currency: 'USD',
      status: 'CONFIRMED',
      orderedAt: daysAgo(10),
      expectedAt: daysAhead(14),
      ownerId: purchaser.id,
      remark: '需提供 EN1888 + SGS 报告，包装贴澳洲进口商标签。'
    }
  });

  const c2LO = await prisma.logisticsOrder.create({
    data: {
      loNo: 'LO-2026-0002',
      customerId: c2.id,
      orderMasterId: c2Master.id,
      mode: 'SEA',
      origin: '宁波北仑',
      destination: 'Melbourne Port',
      forwarder: '澳链国际物流',
      freightCost: 2650,
      currency: 'USD',
      status: 'BOOKED',
      quoteNo: 'Q-2026-1112',
      etd: daysAhead(3),
      eta: daysAhead(28),
      containerNo: 'COSU6612784',
      blNo: 'COSU8891120',
      trackingNo: 'GCNB20261126002',
      ownerId: logistician.id,
      remark: '订舱确认，等客户确认装柜时间。'
    }
  });

  await prisma.shipment.create({
    data: {
      shipmentNo: 'SHP-2026-0002',
      logisticsOrderId: c2LO.id,
      mode: 'SEA',
      carrier: 'COSCO',
      containerNo: 'COSU6612784',
      blNo: 'COSU8891120',
      vessel: 'COSCO TAURUS',
      voyage: '018E',
      portOfLoading: 'CNNGB',
      portOfDischarge: 'AUMEL',
      etd: daysAhead(3),
      eta: daysAhead(28),
      status: 'PLANNED',
      packageCount: 160,
      grossWeightKg: 3850,
      volumeCbm: 28.4
    }
  });

  const c2Item1 = await prisma.orderItem.create({
    data: {
      customerId: c2.id,
      orderMasterId: c2Master.id,
      purchaseOrderId: c2PO.id,
      logisticsOrderId: c2LO.id,
      name: '三合一婴儿推车',
      description: '铝合金车架，可平躺，五点式安全带',
      sku: 'STR-3IN1-GY',
      quantity: 200,
      unit: 'PCS',
      unitWeightKg: 9.8,
      totalWeightKg: 1960,
      volumeCbm: 18.2,
      declaredValue: 9800,
      currency: 'USD',
      hsCode: '8715.00',
      remark: '需随货附 EN1888 检测报告。'
    }
  });
  await attachItemImage({ customerId: c2.id, orderMasterId: c2Master.id, orderItemId: c2Item1.id, key: 'stroller', caption: '婴儿推车-样品' });

  const c2Item2 = await prisma.orderItem.create({
    data: {
      customerId: c2.id,
      orderMasterId: c2Master.id,
      purchaseOrderId: c2PO.id,
      logisticsOrderId: c2LO.id,
      name: '实木婴儿床',
      description: '新西兰松木，可调三档床板',
      sku: 'BED-PINE-01',
      quantity: 120,
      unit: 'PCS',
      unitWeightKg: 15.7,
      totalWeightKg: 1884,
      volumeCbm: 10.2,
      declaredValue: 5000,
      currency: 'USD',
      hsCode: '9403.50',
      remark: '缺图片，PDF 中显示占位图。'
    }
  });

  for (const event of [
    { days: 9, status: 'INFO', location: '宁波北仑', desc: '收到客户装柜指示，开始订舱' },
    { days: 6, status: 'INFO', location: '宁波北仑', desc: 'COSCO 订舱确认，柜号 COSU6612784' },
    { days: 3, status: 'PICKED_UP', location: '宁波工厂', desc: '工厂备货完成，等待拖车' }
  ]) {
    await prisma.trackingEvent.create({
      data: {
        logisticsOrderId: c2LO.id,
        eventAt: daysAgo(event.days),
        status: event.status,
        location: event.location,
        description: event.desc,
        source: 'MANUAL',
        createdById: logistician.id
      }
    });
  }

  await prisma.orderLink.create({
    data: {
      customerId: c2.id,
      orderMasterId: c2Master.id,
      fromType: 'PURCHASE',
      fromId: c2PO.id,
      toType: 'LOGISTICS',
      toId: c2LO.id,
      relationType: 'FULFILLMENT',
      createdById: admin.id
    }
  });
  await prisma.inquiry.update({ where: { id: c2Inquiry.id }, data: { orderId: c2Master.id } });

  await prisma.note.createMany({
    data: [
      {
        customerId: c2.id,
        scope: 'CUSTOMER',
        content: '客户 12 天未回复报价，需要电话跟进确认是否还在比价。',
        authorId: purchaser.id,
        createdAt: daysAgo(12)
      },
      {
        customerId: c2.id,
        scope: 'LOGISTICS',
        content: '上票清关文件延误 5 天，本次提前准备原产地证与 SGS 报告。',
        authorId: logistician.id,
        createdAt: daysAgo(7)
      }
    ]
  });

  // ============================================================ 客户 3
  const c3 = await prisma.customer.create({
    data: {
      code: 'CUS-0003',
      name: '珀斯建材贸易',
      company: 'PERTH BUILD SUPPLY PTY LTD',
      contactName: 'Michael Chen',
      phone: '+61 488 120 776',
      email: 'michael@perthbuild.com.au',
      wechat: 'michael_perth',
      country: 'Australia',
      address: '25 Kewdale Rd, Perth WA 6105',
      source: 'REFERRAL',
      tags: JSON.stringify(['建材', '工程单', 'AS2047']),
      level: 'A',
      remark: '工程渠道客户，单量大、账期长，需财务复核额度。',
      ownerId: logistician.id,
      createdById: admin.id,
      lastFollowUpAt: daysAgo(8),
      lastContactAt: daysAgo(8)
    }
  });
  await auditSnapshot({
    entityType: 'CUSTOMER',
    entityId: c3.id,
    customerId: c3.id,
    action: 'CREATE',
    summary: `新建客户 ${c3.name}`,
    after: c3
  });

  await prisma.inquiry.create({
    data: {
      inquiryNo: 'INQ-0003',
      customerId: c3.id,
      inquiryAt: daysAgo(3),
      source: 'REFERRAL',
      productRequirement: '断桥铝合金门窗系统，需 AS2047 认证，500 套（含五金配件）。',
      quantity: '500 套',
      targetPrice: 88000,
      quotedAmount: 92000,
      quotedCurrency: 'USD',
      quoteStatus: 'PENDING',
      followUpStatus: 'CONTACTED',
      priority: 'MEDIUM',
      ownerId: purchaser.id,
      createdById: purchaser.id,
      remark: '需提供 AS2047 检测报告与澳洲安装说明。'
    }
  });

  const c3Master = await prisma.orderMaster.create({
    data: {
      orderNo: 'SO-2026-0003',
      customerId: c3.id,
      title: 'PERTH BUILD · 铝合金门窗工程单',
      status: deriveOrderStatus('READY', ['CUSTOMS']),
      totalAmount: 86000,
      currency: 'USD',
      orderDate: daysAgo(25),
      promisedDate: daysAhead(7),
      ownerId: logistician.id,
      createdById: admin.id,
      remark: '工程进度要求 12 月初进场安装。'
    }
  });

  const c3PO = await prisma.purchaseOrder.create({
    data: {
      poNo: 'PO-2026-0003',
      customerId: c3.id,
      orderMasterId: c3Master.id,
      supplier: '广州亚铝门窗系统有限公司',
      productSummary: '断桥铝合金门窗 500 套（含五金）',
      quantity: '500 套',
      amount: 86000,
      currency: 'USD',
      status: 'READY',
      orderedAt: daysAgo(25),
      expectedAt: daysAhead(2),
      ownerId: purchaser.id,
      remark: '已验货，等待装柜。'
    }
  });

  const c3LO = await prisma.logisticsOrder.create({
    data: {
      loNo: 'LO-2026-0003',
      customerId: c3.id,
      orderMasterId: c3Master.id,
      mode: 'SEA',
      origin: '广州南沙',
      destination: 'Fremantle Port',
      forwarder: '西澳专线 · OceanLink',
      freightCost: 5200,
      currency: 'USD',
      status: 'CUSTOMS',
      quoteNo: 'Q-2026-1025',
      etd: daysAgo(20),
      eta: daysAgo(2),
      actualArrival: daysAgo(2),
      containerNo: 'OOLU5521987',
      blNo: 'OOLU7788123',
      trackingNo: 'GZNS20261028003',
      ownerId: logistician.id,
      remark: '已到港，清关中；客户催送安装现场。'
    }
  });

  await prisma.shipment.create({
    data: {
      shipmentNo: 'SHP-2026-0003',
      logisticsOrderId: c3LO.id,
      mode: 'SEA',
      carrier: 'OOCL',
      containerNo: 'OOLU5521987',
      blNo: 'OOLU7788123',
      vessel: 'OOCL PERTH',
      voyage: '045W',
      portOfLoading: 'CNSHA',
      portOfDischarge: 'AUFRE',
      etd: daysAgo(20),
      eta: daysAgo(2),
      status: 'ARRIVED',
      packageCount: 500,
      grossWeightKg: 12600,
      volumeCbm: 58.6
    }
  });

  const c3Item1 = await prisma.orderItem.create({
    data: {
      customerId: c3.id,
      orderMasterId: c3Master.id,
      purchaseOrderId: c3PO.id,
      logisticsOrderId: c3LO.id,
      name: '断桥铝合金平开窗',
      description: '1.5m×1.2m，双层中空玻璃，AS2047 认证',
      sku: 'WIN-AL-1512',
      quantity: 380,
      unit: 'PCS',
      unitWeightKg: 22,
      totalWeightKg: 8360,
      volumeCbm: 42.8,
      declaredValue: 68000,
      currency: 'USD',
      hsCode: '7610.10',
      remark: '玻璃易碎，需木架加固。'
    }
  });
  await attachItemImage({ customerId: c3.id, orderMasterId: c3Master.id, orderItemId: c3Item1.id, key: 'window', caption: '铝合金窗-工程样窗' });

  await prisma.orderItem.create({
    data: {
      customerId: c3.id,
      orderMasterId: c3Master.id,
      purchaseOrderId: c3PO.id,
      logisticsOrderId: c3LO.id,
      name: '门窗五金配件包',
      description: '执手、铰链、密封胶条，按套打包',
      sku: 'HW-KIT-01',
      quantity: 500,
      unit: 'SET',
      unitWeightKg: 2.4,
      totalWeightKg: 1200,
      volumeCbm: 8.2,
      declaredValue: 6800,
      currency: 'USD',
      hsCode: '8302.41',
      remark: '随窗发运，分 10 箱。'
    }
  });

  for (const event of [
    { days: 22, status: 'PICKED_UP', location: '广州南沙工厂', desc: '装柜完成，柜号 OOLU5521987' },
    { days: 20, status: 'DEPARTED', location: '广州南沙港', desc: 'OOCL PERTH 离港，预计 18 天到 Fremantle' },
    { days: 8, status: 'IN_TRANSIT', location: '印度洋', desc: '航行正常，无中转' },
    { days: 2, status: 'ARRIVED', location: 'Fremantle Port', desc: '船舶抵港，等待卸船', milestone: true },
    { days: 1, status: 'CUSTOMS_CLEARED', location: 'Fremantle 清关行', desc: '已递交清关资料，等待海关放行', milestone: true }
  ]) {
    await prisma.trackingEvent.create({
      data: {
        logisticsOrderId: c3LO.id,
        eventAt: daysAgo(event.days),
        status: event.status,
        location: event.location,
        description: event.desc,
        source: 'MANUAL',
        isMilestone: Boolean(event.milestone),
        createdById: logistician.id
      }
    });
  }
  await prisma.logisticsOrder.update({ where: { id: c3LO.id }, data: { lastTrackingAt: daysAgo(1) } });

  await prisma.orderLink.create({
    data: {
      customerId: c3.id,
      orderMasterId: c3Master.id,
      fromType: 'PURCHASE',
      fromId: c3PO.id,
      toType: 'LOGISTICS',
      toId: c3LO.id,
      relationType: 'FULFILLMENT',
      createdById: admin.id
    }
  });

  await prisma.note.createMany({
    data: [
      {
        customerId: c3.id,
        scope: 'CUSTOMER',
        content: '客户 8 天未回复，今日必须电话跟进清关进度与尾款。',
        authorId: logistician.id,
        createdAt: daysAgo(8)
      },
      {
        customerId: c3.id,
        scope: 'LOGISTICS',
        content: '柜子已到港，清关资料齐全；预计 48 小时内放行。',
        authorId: logistician.id,
        createdAt: daysAgo(1)
      }
    ]
  });

  // ---------------------------------------------------- follow-up & metrics
  const generated = await generateFollowUpTasks();
  await refreshCustomerMetrics();

  // one completed task for a realistic reminder history
  const firstTask = await prisma.followUpTask.findFirst({
    where: { customerId: c1.id, ruleDay: 1 },
    orderBy: { dueAt: 'asc' }
  });
  if (firstTask) {
    await prisma.followUpTask.update({
      where: { id: firstTask.id },
      data: {
        status: 'DONE',
        completedAt: daysAgo(1),
        completedById: admin.id,
        note: '已电话回访，客户确认继续推进圣诞档订单。'
      }
    });
  }

  // extra audit entries so the dashboards have a live activity feed
  await recordAudit(prisma, {
    userId: logistician.id,
    actorName: logistician.name,
    actorRole: '物流',
    action: 'UPDATE',
    entityType: 'TRACKING_EVENT',
    entityId: c1LO.id,
    customerId: c1.id,
    orderMasterId: c1Master.id,
    summary: `物流订单 ${c1LO.loNo} 新增轨迹：新加坡中转`,
    after: { loNo: c1LO.loNo, status: 'IN_TRANSIT' },
    snapshot: false
  });
  await recordAudit(prisma, {
    userId: purchaser.id,
    actorName: purchaser.name,
    actorRole: '采购',
    action: 'STATUS_CHANGE',
    entityType: 'INQUIRY',
    entityId: c1Inquiry.id,
    customerId: c1.id,
    summary: `询盘 ${c1Inquiry.inquiryNo} 状态：QUOTED → WON`,
    before: { followUpStatus: 'QUOTED' },
    after: { followUpStatus: 'WON' },
    snapshot: false
  });

  // -------------------------------------------------------------- backup
  try {
    const backup = await createBackup({ note: 'Seed 基线备份（3 个演示客户）', trigger: 'MANUAL' });
    console.log(`💾 已生成基线备份：${backup.filename}`);
  } catch (error) {
    console.warn('基线备份生成失败（不影响演示）：', (error as Error).message);
  }

  const stats = {
    customers: await prisma.customer.count(),
    inquiries: await prisma.inquiry.count(),
    purchaseOrders: await prisma.purchaseOrder.count(),
    logisticsOrders: await prisma.logisticsOrder.count(),
    items: await prisma.orderItem.count(),
    tracking: await prisma.trackingEvent.count(),
    notes: await prisma.note.count(),
    tasks: await prisma.followUpTask.count(),
    versions: await prisma.versionSnapshot.count(),
    audit: await prisma.auditLog.count(),
    generatedTasks: generated.created
  };

  console.log('✅ 演示数据写入完成：', stats);
  console.log('');
  console.log('   登录账号：');
  console.log(`   管理员    登录名 GlobalVertical / ${ADMIN_PASSWORD}（邮箱 ${ADMIN_EMAIL}）`);
  console.log(`   采购      purchase@globalvertical.local / ${STAFF_PASSWORD}`);
  console.log(`   物流      logistics@globalvertical.local / ${STAFF_PASSWORD}`);
  console.log(`   只读访客  viewer@globalvertical.local / ${STAFF_PASSWORD}`);
  console.log('');
  console.log('   演示入口：http://localhost:3000  → 搜索「澳美」或「CUS-0002」');
  console.log('   逾期高亮：墨尔本母婴优选（12 天）、珀斯建材贸易（8 天）');
  void viewer;
  void c1Item3;
}

main()
  .catch((error) => {
    console.error('❌ 种子数据失败：', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
