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

  it('extracts payee default categories and payment modes', () => {
    const xml = `
      <homebank>
        <cat key="10" name="Transport" />
        <cat key="11" name="MRT" parent="10" />
        <pay name="SimplyGo" category="11" paymode="6" />
        <pay name="Hawker" paymode="3" />
        <pay name="NoDefaults" />
        <pay name="SimplyGo" />
      </homebank>
    `;

    const result = xhbParser.parse(xml);
    expect(result.payees).toEqual(['Hawker', 'NoDefaults', 'SimplyGo']);
    expect(result.payeeDefaults).toEqual({
      simplygo: { category: 'Transport:MRT', mode: 6 },
      hawker: { category: '', mode: 3 },
    });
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
