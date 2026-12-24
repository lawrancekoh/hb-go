export const HOMEBANK_PAYMENT_MODES = [
  { value: 0, label: 'None' },
  { value: 1, label: 'Credit Card' },
  { value: 2, label: 'Check' },
  { value: 3, label: 'Cash' },
  { value: 4, label: 'Transfer' },
  { value: 5, label: 'Internal Transfer' },
  { value: 6, label: 'Debit Card' },
  { value: 7, label: 'Standing Order' },
  { value: 8, label: 'Electronic Payment' },
  { value: 9, label: 'Deposit' },
  { value: 10, label: 'FI Fee' },
  { value: 11, label: 'Direct Debit' },
];

const MODE_LABEL_MAP = new Map(HOMEBANK_PAYMENT_MODES.map((m) => [m.value, m.label]));

export const getPaymentModeLabel = (mode) => {
  const num = Number(mode);
  if (!Number.isInteger(num) || !MODE_LABEL_MAP.has(num)) return 'None';
  return MODE_LABEL_MAP.get(num);
};

export const mapPaymentMethodToMode = (rawMethod) => {
  if (!rawMethod || typeof rawMethod !== 'string') return 0;
  const text = rawMethod.toLowerCase().trim();
  if (!text) return 0;

  if (/\b(internal\s*transfer)\b/.test(text)) return 5;
  if (/\b(direct\s*debit|giro|ach\s*debit|autopay)\b/.test(text)) return 11;
  if (/\b(standing\s*order)\b/.test(text)) return 7;
  if (/\b(debit(\s*card)?|nets|eftpos|maestro|interac)\b/.test(text)) return 6;
  if (/\b(credit(\s*card)?|visa|master\s*card|mastercard|amex|american\s*express|discover|jcb|unionpay)\b/.test(text)) return 1;
  if (/\b(cash|coins|notes)\b/.test(text)) return 3;
  if (/\b(cheque|check)\b/.test(text)) return 2;
  if (/\b(paynow|paylah|apple\s*pay|google\s*pay|samsung\s*pay|grabpay|grab\s*pay|paypal|alipay|wechat\s*pay|electronic(\s*payment)?|e-?wallet|qr(\s*pay)?|upi|contactless|nfc)\b/.test(text)) return 8;
  if (/\b(deposit)\b/.test(text)) return 9;
  if (/\b(fi\s*fee|bank\s*fee|service\s*fee|fx\s*fee)\b/.test(text)) return 10;
  if (/\b(transfer|wire|bank\s*transfer|fast)\b/.test(text)) return 4;

  return 0;
};
