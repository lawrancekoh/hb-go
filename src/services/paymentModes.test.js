import { describe, it, expect } from 'vitest';
import {
  mapPaymentMethodToMode,
  getPaymentModeLabel,
  resolveVisiblePaymentModes,
  HOMEBANK_PAYMENT_MODES,
  DEFAULT_VISIBLE_PAYMENT_MODES,
} from '../data/paymentModes.js';

describe('paymentModes', () => {
  it('exposes official HomeBank 5.8+ modes 0 through 12 including Mobile Phone', () => {
    expect(HOMEBANK_PAYMENT_MODES).toHaveLength(13);
    expect(getPaymentModeLabel(0)).toBe('None');
    expect(getPaymentModeLabel(1)).toBe('Credit Card');
    expect(getPaymentModeLabel(8)).toBe('Electronic Payment');
    expect(getPaymentModeLabel(12)).toBe('Mobile Phone');
    expect(getPaymentModeLabel(99)).toBe('None');
  });

  it('maps mobile wallets and NFC to Mobile Phone (12) and standard methods accurately', () => {
    expect(mapPaymentMethodToMode('Mobile Phone')).toBe(12);
    expect(mapPaymentMethodToMode('Apple Pay')).toBe(12);
    expect(mapPaymentMethodToMode('Google Pay')).toBe(12);
    expect(mapPaymentMethodToMode('PayNow')).toBe(12);
    expect(mapPaymentMethodToMode('GrabPay')).toBe(12);
    expect(mapPaymentMethodToMode('QR Pay')).toBe(12);
    expect(mapPaymentMethodToMode('Electronic Payment')).toBe(8);
    expect(mapPaymentMethodToMode('PayPal')).toBe(8);
    expect(mapPaymentMethodToMode('Visa')).toBe(1);
    expect(mapPaymentMethodToMode('Mastercard Credit')).toBe(1);
    expect(mapPaymentMethodToMode('Amex')).toBe(1);
    expect(mapPaymentMethodToMode('Cash')).toBe(3);
    expect(mapPaymentMethodToMode('NETS Debit')).toBe(6);
    expect(mapPaymentMethodToMode('GIRO')).toBe(11);
    expect(mapPaymentMethodToMode('Cheque')).toBe(2);
    expect(mapPaymentMethodToMode('Bank Transfer')).toBe(4);
    expect(mapPaymentMethodToMode('Internal Transfer')).toBe(5);
    expect(mapPaymentMethodToMode('Unknown')).toBe(0);
    expect(mapPaymentMethodToMode(null)).toBe(0);
  });

  it('resolves visible payment modes with precedence: user custom > .xhb detected > defaults', () => {
    // 1. Default (no .xhb, no custom)
    const defaults = resolveVisiblePaymentModes();
    expect(defaults.map((m) => m.value)).toEqual([0, ...DEFAULT_VISIBLE_PAYMENT_MODES]);

    // 2. .xhb detected modes take precedence when user hasn't customized
    const fromXhb = resolveVisiblePaymentModes({
      visiblePaymentModes: null,
      usedPaymentModes: [12, 1, 3],
    });
    expect(fromXhb.map((m) => m.value)).toEqual([0, 12, 1, 3]);

    // 3. User custom list overrides .xhb and always keeps 0 (None) + currentMode
    const custom = resolveVisiblePaymentModes({
      visiblePaymentModes: [3, 12],
      usedPaymentModes: [1, 6],
      currentMode: 6,
    });
    expect(custom.map((m) => m.value)).toEqual([0, 3, 12, 6]);
  });
});
