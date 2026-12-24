export const HOMEBANK_PAYMENT_MODES = [
  { value: 0, label: 'None' },
  { value: 1, label: 'Credit Card' },
  { value: 2, label: 'Check' },
  { value: 3, label: 'Cash' },
  { value: 4, label: 'Bank Transfer' },
  { value: 5, label: 'Internal Transfer', csvUnsupported: true },
  { value: 6, label: 'Debit Card' },
  { value: 7, label: 'Standing Order' },
  { value: 8, label: 'Electronic Payment' },
  { value: 9, label: 'Deposit' },
  { value: 10, label: 'FI Fee' },
  { value: 11, label: 'Direct Debit' },
  { value: 12, label: 'Mobile Phone' },
];

export const MAX_PAYMENT_MODE = 12;

export const DEFAULT_VISIBLE_PAYMENT_MODES = [1, 12, 6, 3, 8, 4, 9, 11, 2, 7, 10];

const MODE_BY_VALUE = new Map(HOMEBANK_PAYMENT_MODES.map((m) => [m.value, m]));

export const isValidPaymentMode = (mode) => {
  const num = Number(mode);
  return Number.isInteger(num) && num >= 0 && num <= MAX_PAYMENT_MODE && MODE_BY_VALUE.has(num);
};

export const getPaymentModeLabel = (mode) => {
  const num = Number(mode);
  if (!isValidPaymentMode(num)) return 'None';
  return MODE_BY_VALUE.get(num).label;
};

/**
 * Resolves the ordered list of payment mode objects to display in Editor/Settings dropdowns.
 * Always includes 0 (None) at the top and preserves currentMode if it's hidden.
 * Priority: user customized visiblePaymentModes > .xhb detected usedPaymentModes > defaults.
 */
export const resolveVisiblePaymentModes = ({
  visiblePaymentModes = null,
  usedPaymentModes = [],
  currentMode = 0,
} = {}) => {
  let orderedIds;

  if (Array.isArray(visiblePaymentModes)) {
    orderedIds = visiblePaymentModes.filter((id) => isValidPaymentMode(id) && Number(id) !== 0);
  } else if (Array.isArray(usedPaymentModes) && usedPaymentModes.length > 0) {
    orderedIds = usedPaymentModes.filter((id) => isValidPaymentMode(id) && Number(id) !== 0);
  } else {
    orderedIds = [...DEFAULT_VISIBLE_PAYMENT_MODES];
  }

  const uniqueIds = [0];
  const seen = new Set([0]);

  for (const id of orderedIds) {
    const num = Number(id);
    if (!seen.has(num)) {
      seen.add(num);
      uniqueIds.push(num);
    }
  }

  const currentNum = Number(currentMode);
  if (isValidPaymentMode(currentNum) && !seen.has(currentNum)) {
    uniqueIds.push(currentNum);
  }

  return uniqueIds.map((id) => MODE_BY_VALUE.get(id));
};

export const mapPaymentMethodToMode = (rawMethod) => {
  if (!rawMethod || typeof rawMethod !== 'string') return 0;
  const text = rawMethod.toLowerCase().trim();
  if (!text) return 0;

  if (/\b(internal\s*transfer)\b/.test(text)) return 5;
  if (/\b(direct\s*debit|giro|ach\s*debit|autopay)\b/.test(text)) return 11;
  if (/\b(standing\s*order)\b/.test(text)) return 7;
  if (
    /\b(mobile(\s*phone)?|apple\s*pay|google\s*pay|gpay|samsung\s*pay|paynow|paylah|grab\s*pay|grabpay|alipay|wechat\s*pay|qr(\s*pay)?|upi|nfc|contactless|e-?wallet|pay\s*wave|paywave)\b/.test(
      text
    )
  ) {
    return 12;
  }
  if (/\b(debit(\s*card)?|nets|eftpos|maestro|interac)\b/.test(text)) return 6;
  if (
    /\b(credit(\s*card)?|visa|master\s*card|mastercard|amex|american\s*express|discover|jcb|unionpay)\b/.test(
      text
    )
  ) {
    return 1;
  }
  if (/\b(cash|coins|notes)\b/.test(text)) return 3;
  if (/\b(cheque|check)\b/.test(text)) return 2;
  if (/\b(electronic(\s*payment)?|paypal|online\s*pay(ment)?|epayment)\b/.test(text)) return 8;
  if (/\b(deposit)\b/.test(text)) return 9;
  if (/\b(fi\s*fee|bank\s*fee|service\s*fee|fx\s*fee)\b/.test(text)) return 10;
  if (/\b(transfer|wire|bank\s*transfer|fast)\b/.test(text)) return 4;

  return 0;
};
