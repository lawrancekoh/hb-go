import { describe, it, expect } from 'vitest';
import { parseText, normalizeDate, formatMemo } from './ocrUtils.js';

describe('ocrUtils', () => {
  it('interprets ambiguous numeric dates using dateFormat', () => {
    expect(normalizeDate('01/02/2026', 'DD/MM/YYYY')).toBe('2026-02-01');
    expect(normalizeDate('01/02/2026', 'MM/DD/YYYY')).toBe('2026-01-02');
    expect(normalizeDate('2026-03-04', 'YYYY-MM-DD')).toBe('2026-03-04');
  });

  it('handles unambiguous numeric and named-month dates', () => {
    expect(normalizeDate('25/04/26', 'MM/DD/YYYY')).toBe('2026-04-25');
    expect(normalizeDate('04/25/2026', 'DD/MM/YYYY')).toBe('2026-04-25');
    expect(normalizeDate('12 May 2026')).toBe('2026-05-12');
    expect(normalizeDate('May 12, 2026')).toBe('2026-05-12');
  });

  it('extracts merchant, date, time, and negative total (ignoring subtotal)', () => {
    const sample = [
      'STARBUCKS COFFEE',
      'Tax Invoice',
      '05/06/2026 14:35',
      'Subtotal 10.00',
      'GST 0.90',
      'TOTAL 10.90',
    ].join('\n');

    expect(parseText(sample, 'DD/MM/YYYY')).toEqual({
      merchant: 'STARBUCKS COFFEE',
      date: '2026-06-05',
      time: '14:35',
      amount: '-10.90',
    });

    expect(parseText(sample, 'MM/DD/YYYY').date).toBe('2026-05-06');
  });

  it('formats clean memos without injecting time or payment method', () => {
    expect(formatMemo({ summary: 'Latte, Bagel' })).toBe('Latte, Bagel');
    expect(formatMemo({ summary: 'Latte', notes: 'With oat milk' })).toBe('Latte With oat milk');
    expect(formatMemo({})).toBe('');
  });
});
