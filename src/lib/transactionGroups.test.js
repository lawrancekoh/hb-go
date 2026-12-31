import { describe, it, expect } from 'vitest';
import { groupTransactionsByDate } from './transactionGroups';

describe('groupTransactionsByDate', () => {
  it('returns an empty array for empty or non-array input', () => {
    expect(groupTransactionsByDate([])).toEqual([]);
    expect(groupTransactionsByDate(null)).toEqual([]);
    expect(groupTransactionsByDate(undefined)).toEqual([]);
  });

  it('groups transactions by date and computes accurate subtotals', () => {
    const txs = [
      { id: '1', date: '2026-05-02', amount: '-12.50', exported: false },
      { id: '2', date: '2026-05-02', amount: '50.00', exported: false },
      { id: '3', date: '2026-05-01', amount: 'not-a-number', exported: false },
      { id: '4', date: '', amount: '-5.25', exported: false },
      { id: '5', date: undefined, amount: undefined, exported: false },
    ];

    const groups = groupTransactionsByDate(txs);

    expect(groups).toHaveLength(3);
    expect(groups[0].dateKey).toBe('2026-05-02');
    expect(groups[0].rawDate).toBe('2026-05-02');
    expect(groups[0].subtotal).toBeCloseTo(37.5);
    expect(groups[0].blocks).toHaveLength(2);

    expect(groups[1].dateKey).toBe('2026-05-01');
    expect(groups[1].rawDate).toBe('2026-05-01');
    expect(groups[1].subtotal).toBe(0);

    expect(groups[2].dateKey).toBe('Unknown Date');
    expect(groups[2].subtotal).toBeCloseTo(-5.25);
    expect(groups[2].blocks).toHaveLength(2);
  });

  it('merges consecutive exported transactions on the same date into one block', () => {
    const e1 = { id: 'e1', date: '2026-05-02', amount: '-10', exported: true };
    const e2 = { id: 'e2', date: '2026-05-02', amount: '-20', exported: true };
    const e3 = { id: 'e3', date: '2026-05-02', amount: '-30', exported: true };

    const groups = groupTransactionsByDate([e1, e2, e3]);

    expect(groups).toHaveLength(1);
    expect(groups[0].subtotal).toBe(-60);
    expect(groups[0].blocks).toEqual([
      {
        type: 'exported-group',
        id: 'exported-e1',
        transactions: [e1, e2, e3],
      },
    ]);
  });

  it('keeps non-consecutive exported transactions separated by pending items', () => {
    const e1 = { id: 'e1', date: '2026-05-02', amount: '-10', exported: true };
    const p1 = { id: 'p1', date: '2026-05-02', amount: '-15', exported: false };
    const e2 = { id: 'e2', date: '2026-05-02', amount: '-20', exported: true };

    const groups = groupTransactionsByDate([e1, p1, e2]);

    expect(groups).toHaveLength(1);
    expect(groups[0].blocks).toEqual([
      { type: 'exported-group', id: 'exported-e1', transactions: [e1] },
      { type: 'pending', id: 'p1', transaction: p1 },
      { type: 'exported-group', id: 'exported-e2', transactions: [e2] },
    ]);
  });

  it('does not merge exported transactions across different dates', () => {
    const e1 = { id: 'e1', date: '2026-05-02', amount: '-10', exported: true };
    const e2 = { id: 'e2', date: '2026-05-01', amount: '-20', exported: true };

    const groups = groupTransactionsByDate([e1, e2]);

    expect(groups).toHaveLength(2);
    expect(groups[0].dateKey).toBe('2026-05-02');
    expect(groups[0].blocks).toEqual([
      { type: 'exported-group', id: 'exported-e1', transactions: [e1] },
    ]);
    expect(groups[1].dateKey).toBe('2026-05-01');
    expect(groups[1].blocks).toEqual([
      { type: 'exported-group', id: 'exported-e2', transactions: [e2] },
    ]);
  });
});
