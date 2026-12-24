import { describe, it, expect } from 'vitest';
import { mapPaymentMethodToMode, getPaymentModeLabel, HOMEBANK_PAYMENT_MODES } from '../data/paymentModes.js';

describe('paymentModes', () => {
  it('exposes official HomeBank modes 0 through 11', () => {
    expect(HOMEBANK_PAYMENT_MODES).toHaveLength(12);
    expect(getPaymentModeLabel(0)).toBe('None');
    expect(getPaymentModeLabel(1)).toBe('Credit Card');
    expect(getPaymentModeLabel(8)).toBe('Electronic Payment');
    expect(getPaymentModeLabel(99)).toBe('None');
  });

  it('maps common AI payment method strings accurately', () => {
    expect(mapPaymentMethodToMode('Visa')).toBe(1);
    expect(mapPaymentMethodToMode('Mastercard Credit')).toBe(1);
    expect(mapPaymentMethodToMode('Amex')).toBe(1);
    expect(mapPaymentMethodToMode('Cash')).toBe(3);
    expect(mapPaymentMethodToMode('NETS Debit')).toBe(6);
    expect(mapPaymentMethodToMode('PayNow')).toBe(8);
    expect(mapPaymentMethodToMode('Apple Pay')).toBe(8);
    expect(mapPaymentMethodToMode('GrabPay')).toBe(8);
    expect(mapPaymentMethodToMode('GIRO')).toBe(11);
    expect(mapPaymentMethodToMode('Cheque')).toBe(2);
    expect(mapPaymentMethodToMode('Bank Transfer')).toBe(4);
    expect(mapPaymentMethodToMode('Internal Transfer')).toBe(5);
    expect(mapPaymentMethodToMode('Unknown')).toBe(0);
    expect(mapPaymentMethodToMode(null)).toBe(0);
  });
});
