import { describe, expect, it } from 'vitest';
import { normalizeLocale } from '@/i18n/config';
import { ZH_EN, pdfTranslate, translateDynamic, translateString } from '@/i18n/dictionary';

const CJK = /[\u4e00-\u9fa5]/;

describe('中英文 copy deck', () => {
  it('归一化语言值', () => {
    expect(normalizeLocale('en')).toBe('en');
    expect(normalizeLocale('EN')).toBe('zh');
    expect(normalizeLocale(null)).toBe('zh');
    expect(normalizeLocale('zh')).toBe('zh');
  });

  it('词典覆盖所有 UI 文案（>900 条）且没有空值', () => {
    const entries = Object.entries(ZH_EN);
    expect(entries.length).toBeGreaterThan(900);
    for (const [key, value] of entries) {
      expect(key.trim().length).toBeGreaterThan(0);
      expect(value.trim().length).toBeGreaterThan(0);
    }
  });

  it('英文值不含中文，保证英文模式无中文泄露', () => {
    const offenders = Object.entries(ZH_EN).filter(([, value]) => CJK.test(value));
    expect(offenders.map(([key]) => key)).toEqual([]);
  });

  it('核心导航与状态已翻译', () => {
    expect(translateString('客户')).toBeTruthy();
    expect(translateString('物流订单')).toBeTruthy();
    expect(translateString('运输中')).toBeTruthy();
    expect(translateString('已订舱')).toBeTruthy();
    expect(translateString('提醒中心')).toBeTruthy();
  });

  it('动态句子支持数字与日期', () => {
    expect(translateDynamic('逾期 12 天')).toBe('12 days overdue');
    expect(translateDynamic('第 4 天')).toBe('Day 4');
    expect(translateDynamic('3 天前')).toBe('3 days ago');
    expect(translateDynamic('共 3 个客户')).toBe('3 customers');
    expect(translateDynamic('展开全部 30 条')).toBe('Show all 30');
    expect(translateDynamic('5 个节点')).toBe('5 events');
  });

  it('人员操作动态可本地化', () => {
    const result = translateDynamic('王强 更新了物流订单');
    expect(result).toContain('updated');
    expect(result).toContain('logistics order');
  });

  it('PDF 标签与章节标题有英文', () => {
    expect(pdfTranslate('一、采购询盘汇总')).toContain('Purchase inquiries');
    expect(pdfTranslate('货物图片（高清，可放大查看）')).toContain('Cargo images');
    expect(pdfTranslate('无图片')).toBe('No image');
  });

  it('未知文案保持原样（不会吞掉业务数据）', () => {
    expect(translateString('澳美精品家居')).toBeNull();
    expect(pdfTranslate('AUMEI HOME PTY LTD')).toBe('AUMEI HOME PTY LTD');
  });
});
