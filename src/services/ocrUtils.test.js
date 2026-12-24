import { describe, it, expect } from 'vitest';
import { parseText, parseBoxes, normalizeDate, formatMemo } from './ocrUtils.js';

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

  it('extracts merchant, date, time, payment mode, and negative total (ignoring subtotal)', () => {
    const sample = [
      'STARBUCKS COFFEE',
      'Tax Invoice',
      '05/06/2026 14:35',
      'Subtotal 10.00',
      'GST 0.90',
      'TOTAL 10.90',
      'Paid via PayNow',
    ].join('\n');

    expect(parseText(sample, 'DD/MM/YYYY')).toEqual({
      merchant: 'STARBUCKS COFFEE',
      date: '2026-06-05',
      time: '14:35',
      amount: '-10.90',
      mode: 12,
    });

    expect(parseText(sample, 'MM/DD/YYYY').date).toBe('2026-05-06');
  });

  it('clusters multi-column PaddleOCR bounding boxes into horizontal rows', () => {
    // Intentionally out-of-order boxes simulating skewed 2-column thermal receipt
    const boxes = [
      { text: '18.90', box: { x: 260, y: 204, width: 60, height: 22 } },
      { text: 'SPRINGLEAF PRATA PLACE', box: { x: 40, y: 20, width: 260, height: 24 } },
      { text: '17.34', box: { x: 260, y: 150, width: 60, height: 20 } },
      { text: 'SUBTOTAL', box: { x: 30, y: 148, width: 100, height: 20 } },
      { text: 'GRAND TOTAL', box: { x: 30, y: 200, width: 130, height: 22 } },
      { text: '1.56', box: { x: 270, y: 175, width: 50, height: 20 } },
      { text: 'GST 9%', box: { x: 30, y: 175, width: 80, height: 20 } },
      { text: 'CHANGE', box: { x: 30, y: 260, width: 80, height: 20 } },
      { text: '31.10', box: { x: 260, y: 262, width: 60, height: 20 } },
      { text: '14/08/2026', box: { x: 30, y: 70, width: 110, height: 18 } },
      { text: '12:15', box: { x: 220, y: 72, width: 60, height: 18 } },
      { text: 'Apple Pay', box: { x: 30, y: 235, width: 90, height: 18 } },
    ];

    expect(parseBoxes(boxes, 'DD/MM/YYYY')).toEqual({
      merchant: 'SPRINGLEAF PRATA PLACE',
      date: '2026-08-14',
      time: '12:15',
      amount: '-18.90',
      mode: 12,
    });
  });

  it('formats clean memos without injecting time or payment method', () => {
    expect(formatMemo({ summary: 'Latte, Bagel' })).toBe('Latte, Bagel');
    expect(formatMemo({ summary: 'Latte', notes: 'With oat milk' })).toBe('Latte With oat milk');
    expect(formatMemo({})).toBe('');
  });
});
