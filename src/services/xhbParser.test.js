import { describe, it, expect, beforeEach } from 'vitest';
import { xhbParser } from './xhbParser.js';

describe('xhbParser.parse', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('resolves category hierarchy, deduplicates tags, and does not touch localStorage', () => {
    const xml = `
      <homebank>
        <cat key="1" name="Food" />
        <cat key="2" name="Dining" parent="1" />
        <cat key="3" name="Cafe" parent="2" />
        <cat key="4" name="Orphan" />
        <tag name="Lunch" />
        <tag name="Dinner" />
        <tag name="Lunch" />
      </homebank>
    `;

    const result = xhbParser.parse(xml);
    expect(result.categories).toEqual(['Food', 'Food:Dining', 'Food:Dining:Cafe', 'Orphan']);
    expect(result.tags).toEqual(['Dinner', 'Lunch']);
    expect(localStorage.getItem('hb_tags')).toBeNull();
  });

  it('extracts payee default categories, paymode 12 (Mobile Phone), and usedPaymentModes by frequency', () => {
    const xml = `
      <homebank>
        <cat key="10" name="Transport" />
        <cat key="11" name="MRT" parent="10" />
        <cat key="129" name="Food" />
        <pay key="1" name="SimplyGo" category="11" paymode="6" />
        <pay key="2" name="Hawker" paymode="3" />
        <pay key="267" name="Springleaf" category="129" paymode="12" />
        <pay key="4" name="NoDefaults" />
        <pay key="5" name="SimplyGo" />
        <ope date="739500" amount="-8.50" paymode="12" />
        <ope date="739501" amount="-5.00" paymode="12" />
        <ope date="739502" amount="-20.00" paymode="1" />
        <ope date="739503" amount="-100.00" paymode="5" />
      </homebank>
    `;

    const result = xhbParser.parse(xml);
    expect(result.payees).toEqual(['Hawker', 'NoDefaults', 'SimplyGo', 'Springleaf']);
    expect(result.payeeDefaults).toEqual({
      simplygo: { category: 'Transport:MRT', mode: 6 },
      hawker: { category: '', mode: 3 },
      springleaf: { category: 'Food', mode: 12 },
    });
    // Mode 12 has highest weight (2 from pay + 2 from ope), 5 (Internal Transfer) excluded
    expect(result.usedPaymentModes[0]).toBe(12);
    expect(result.usedPaymentModes).toEqual([12, 3, 6, 1]);
  });

  it('handles cyclic category parent references without infinite recursion', () => {
    const xml = `
      <homebank>
        <cat key="1" name="A" parent="2" />
        <cat key="2" name="B" parent="1" />
      </homebank>
    `;

    const result = xhbParser.parse(xml);
    expect(result.categories).toHaveLength(2);
  });

  it('throws on malformed XML', () => {
    expect(() => xhbParser.parse('<homebank><cat unclosed')).toThrow();
  });
});
