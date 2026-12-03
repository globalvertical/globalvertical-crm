import { describe, expect, it } from 'vitest';
import { buildCustomerCsv, type CustomerExportData } from '@/lib/export-data';

function fixture(): CustomerExportData {
  return {
    generatedAt: new Date('2026-11-27T10:00:00+08:00'),
    range: { from: '', to: '', label: '全部时间' },
    brand: { companyName: 'Global Vertical', contact: '', footer: 'footer' },
    customer: {
      id: 'c1',
      code: 'CUS-0001',
      name: '澳美精品家居',
      company: 'AUMEI HOME',
      contactName: '陈静',
      phone: '+61 412 345 678',
      email: 'jessica@example.com',
      wechat: 'jessica',
      country: 'Australia',
      address: 'Chatswood NSW',
      level: 'A',
      source: '展会',
      status: '合作中',
      ownerName: '李婷',
      createdAt: new Date('2026-10-01T10:00:00+08:00'),
      lastFollowUpAt: new Date('2026-11-26T10:00:00+08:00'),
      nextFollowUpAt: null,
      overdueDays: 0,
      isOverdue: false,
      remark: '含"引号"与,逗号的备注'
    },
    totals: {
      inquiries: 1,
      purchaseOrders: 1,
      purchaseAmount: 41800,
      purchaseCurrency: 'USD',
      logisticsOrders: 1,
      freightAmount: 3850,
      freightCurrency: 'USD',
      items: 1,
      trackingEvents: 1
    },
    inquiries: [
      {
        no: 'INQ-0001',
        at: new Date('2026-11-20T10:00:00+08:00'),
        source: '展会',
        requirement: '胡桃木餐桌\n120 张',
        quantity: '120 张',
        quote: '$45,600.00',
        status: '谈判中',
        owner: '李婷',
        nextFollowUpAt: null,
        remark: ''
      }
    ],
    purchaseOrders: [
      {
        no: 'PO-2026-0001',
        orderedAt: new Date('2026-11-10T10:00:00+08:00'),
        product: '胡桃木餐桌',
        supplier: '森屿家具',
        quantity: '120 张',
        amount: '$41,800.00',
        status: '生产中',
        orderNo: 'SO-2026-0001',
        expectedAt: null,
        owner: '李婷',
        remark: ''
      }
    ],
    logisticsOrders: [
      {
        no: 'LO-2026-0001',
        mode: '海运',
        origin: '深圳蛇口',
        destination: 'Sydney',
        forwarder: 'GV Logistics',
        freight: '$3,850.00',
        status: '运输中',
        etd: new Date('2026-11-22T10:00:00+08:00'),
        eta: null,
        containerNo: 'MSCU7845123',
        blNo: 'MEDUQ1234567',
        orderNo: 'SO-2026-0001',
        owner: '王强',
        remark: ''
      }
    ],
    items: [
      {
        id: 'i1',
        name: '胡桃木实木餐桌',
        sku: 'TBL-WAL-1800',
        description: '1800mm',
        quantity: 120,
        unit: 'PCS',
        weight: '2100 kg',
        volume: '26.4 m³',
        packageCount: 120,
        orderNo: 'SO-2026-0001',
        orderStatus: '在途',
        purchaseStatus: '生产中',
        logisticsStatus: '运输中',
        trackingSummary: '2026-11-25 在途 南海',
        remark: '护角',
        timeline: '下单 2026-11-10 / ETD 2026-11-22',
        ownerName: '王强',
        updatedAt: new Date('2026-11-25T10:00:00+08:00'),
        image: null,
        imageUrl: ''
      }
    ],
    tracking: [
      {
        logisticsNo: 'LO-2026-0001',
        at: new Date('2026-11-25T10:00:00+08:00'),
        status: '在途',
        location: '南海',
        description: '船舶正常航行',
        source: 'MANUAL'
      }
    ],
    notes: [
      {
        at: new Date('2026-11-26T10:00:00+08:00'),
        author: '李婷',
        scope: 'CUSTOMER',
        content: '客户确认"圣诞档"必须 12/18 前到仓'
      }
    ]
  };
}

describe('客户 CSV 导出', () => {
  it('带 UTF-8 BOM，Excel 直接打开不乱码', () => {
    const csv = buildCustomerCsv(fixture());
    expect(csv.charCodeAt(0)).toBe(0xfeff);
  });

  it('输出客户表头与各板块数据行', () => {
    const csv = buildCustomerCsv(fixture());
    expect(csv).toContain('客户编号');
    expect(csv).toContain('CUS-0001');
    expect(csv).toContain('采购询盘');
    expect(csv).toContain('采购订单');
    expect(csv).toContain('物流订单');
    expect(csv).toContain('货物明细');
    expect(csv).toContain('物流轨迹');
    expect(csv).toContain('SO-2026-0001');
  });

  it('引号与换行被正确转义（不破坏列结构）', () => {
    const csv = buildCustomerCsv(fixture());
    expect(csv).toContain('""引号""');
    expect(csv).not.toContain('胡桃木餐桌\n120 张');
  });

  it('每条业务记录以 CRLF 分隔', () => {
    const csv = buildCustomerCsv(fixture());
    expect(csv.split('\r\n').length).toBeGreaterThan(10);
  });
});
