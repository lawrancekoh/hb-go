import { describe, it, expect } from 'vitest';
import { csvService } from './csv.js';

describe('csvService.generateCSV', () => {
  it('preserves positive income and negative expense signs', () => {
    const csv = csvService.generateCSV([
      { date: '2026-05-01', mode: 1, payee: 'Cafe', memo: 'Latte', amount: '-6.50', category: 'Food:Dining', tags: 'mobile-import' },
      { date: '2026-05-02', mode: 9, payee: 'Employer', memo: 'Salary', amount: '3500', category: 'Income:Salary', tags: '' },
      { date: '2026-05-03', mode: 0, payee: 'Zero', memo: '', amount: '-0', category: '', tags: '' },
    ]);

    const lines = csv.split('\n');
    expect(lines[0]).toBe('date;mode;info;payee;memo;amount;category;tags');
    expect(lines[1]).toBe('2026-05-01;1;;Cafe;Latte;-6.50;Food:Dining;mobile-import');
    expect(lines[2]).toBe('2026-05-02;9;;Employer;Salary;3500.00;Income:Salary;');
    expect(lines[3]).toBe('2026-05-03;0;;Zero;;0.00;;');
  });

  it('prepends [HH:MM] to memo once without duplicates', () => {
    const csv = csvService.generateCSV([
      { date: '2026-05-01', time: '09:30', mode: 3, payee: 'Bakery', memo: 'Croissant', amount: -4.2 },
      { date: '2026-05-01', time: '09:30', mode: 3, payee: 'Bakery', memo: '[09:30] Already tagged', amount: -4.2 },
      { date: '2026-05-01', time: '14:00', mode: 3, payee: 'Tea', memo: '', amount: -3.0 },
    ]);

    const lines = csv.split('\n');
    expect(lines[1]).toContain(';Bakery;[09:30] Croissant;-4.20;');
    expect(lines[2]).toContain(';Bakery;[09:30] Already tagged;-4.20;');
    expect(lines[3]).toContain(';Tea;[14:00];-3.00;');
  });

  it('escapes semicolons and newlines in text fields', () => {
    const csv = csvService.generateCSV([
      {
        date: '2026-05-01',
        mode: 8,
        payee: 'Shop; A\nBranch',
        memo: 'Item 1; Item 2\r\nLine 2',
        amount: -12,
        category: 'Food;Drink',
        tags: 'tag1;tag2',
      },
    ]);

    const lines = csv.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe('2026-05-01;8;;Shop, A Branch;Item 1, Item 2 Line 2;-12.00;Food,Drink;tag1,tag2');
  });

  it('exports mode 12 (Mobile Phone) and defaults invalid modes to 0', () => {
    const csv = csvService.generateCSV([
      { date: '2026-05-01', mode: 12, payee: 'Springleaf', memo: 'Prata', amount: -7.5 },
      { date: '2026-05-01', mode: 99, payee: 'Store', memo: '', amount: -10 },
      { date: '2026-05-01', mode: undefined, payee: 'Store', memo: '', amount: -10 },
    ]);

    const lines = csv.split('\n');
    expect(lines[1]).toBe('2026-05-01;12;;Springleaf;Prata;-7.50;;');
    expect(lines[2].startsWith('2026-05-01;0;')).toBe(true);
    expect(lines[3].startsWith('2026-05-01;0;')).toBe(true);
  });
});
