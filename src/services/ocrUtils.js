import { mapPaymentMethodToMode } from '../data/paymentModes.js';

const MONTH_NAMES = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const isValidCalendarDate = (y, m, d) => {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
};

const formatIsoDate = (y, m, d) => {
  if (y < 100) y += 2000;
  if (!isValidCalendarDate(y, m, d)) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

export const normalizeDate = (dateStr, dateFormat = 'DD/MM/YYYY') => {
  if (!dateStr) return null;

  const cleanStr = dateStr.trim().replace(/[-.]/g, '/').replace(/,/g, ' ').replace(/\s+/g, ' ');

  // Handle named months: "12 May 2023" or "May 12 2023"
  if (/[a-z]/i.test(cleanStr)) {
    const dmy = cleanStr.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{2,4})$/i);
    if (dmy) {
      const month = MONTH_NAMES[dmy[2].toLowerCase()];
      if (month) return formatIsoDate(Number.parseInt(dmy[3], 10), month, Number.parseInt(dmy[1], 10));
    }
    const mdy = cleanStr.match(/^([a-z]+)\s+(\d{1,2})\s+(\d{2,4})$/i);
    if (mdy) {
      const month = MONTH_NAMES[mdy[1].toLowerCase()];
      if (month) return formatIsoDate(Number.parseInt(mdy[3], 10), month, Number.parseInt(mdy[2], 10));
    }
    return null;
  }

  const parts = cleanStr.split('/');
  if (parts.length !== 3) return null;

  const p1 = Number.parseInt(parts[0], 10);
  const p2 = Number.parseInt(parts[1], 10);
  const p3 = Number.parseInt(parts[2], 10);
  if ([p1, p2, p3].some((n) => Number.isNaN(n))) return null;

  let y, m, d;

  if (p1 > 31) {
    y = p1;
    m = p2;
    d = p3;
  } else if (dateFormat === 'YYYY-MM-DD' && parts[0].length === 4) {
    y = p1;
    m = p2;
    d = p3;
  } else if (p1 > 12 && p2 <= 12) {
    d = p1;
    m = p2;
    y = p3;
  } else if (p2 > 12 && p1 <= 12) {
    m = p1;
    d = p2;
    y = p3;
  } else if (p1 > 12 && p2 > 12) {
    return null;
  } else if (dateFormat === 'MM/DD/YYYY') {
    m = p1;
    d = p2;
    y = p3;
  } else {
    d = p1;
    m = p2;
    y = p3;
  }

  return formatIsoDate(y, m, d);
};

const DATE_PATTERN =
  /((?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4})|(?:\d{4}[./-]\d{1,2}[./-]\d{1,2})|(?:\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4})|(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}\s*,?\s*\d{2,4}))/i;
const TIME_REGEX = /(\b\d{1,2}:\d{2}\b)/;
const AMOUNT_GLOBAL_REGEX = /(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}/g;
const SKIP_MERCHANT_REGEX =
  /welcome|receipt|tax invoice|invoice|abn|uen|gst|date|time|total|subtotal|eftpos|credit|debit|card|change|cash|tel|ph|fax|vat|reg|number|#|transaction|order|table|pax|server|cashier/i;
const STARTS_WITH_DATE_OR_PRICE = /^(\d{1,2}[./-]|[$£€¥]|s\$|rm\s*\d)/i;
const STRONG_TOTAL_REGEX = /\b(grand\s*total|net\s*total|total\s*due|amount\s*due|total\s*payable|balance\s*due)\b/i;
const GENERIC_TOTAL_REGEX = /\b(total|nett|payable|to\s*pay)\b/i;
const EXCLUDE_TOTAL_REGEX = /\b(sub\s*-?\s*total|subtotal|tax|gst|vat|service\s*charge|change|rounding|discount|savings|qty|items?)\b/i;
const PAYMENT_KEYWORD_REGEX =
  /\b(apple\s*pay|google\s*pay|gpay|samsung\s*pay|paynow|paylah|grab\s*pay|grabpay|alipay|wechat\s*pay|qr\s*pay|mobile\s*phone|visa|master\s*card|mastercard|amex|nets|debit\s*card|credit\s*card|cash|giro)\b/i;

const extractRightmostAmount = (line) => {
  const matches = Array.from(line.matchAll(AMOUNT_GLOBAL_REGEX));
  if (matches.length === 0) return null;
  const raw = matches[matches.length - 1][0].replace(/,/g, '');
  const val = Number.parseFloat(raw);
  return Number.isFinite(val) ? val : null;
};

const parseLines = (lines, dateFormat = 'DD/MM/YYYY') => {
  let date = null;
  let time = null;
  let strongTotal = null;
  let genericTotal = null;
  let merchant = null;
  let detectedMode = 0;

  for (const line of lines) {
    if (!merchant) {
      if (
        line.length > 2 &&
        /[a-z]/i.test(line) &&
        !SKIP_MERCHANT_REGEX.test(line) &&
        !STARTS_WITH_DATE_OR_PRICE.test(line) &&
        !DATE_PATTERN.test(line)
      ) {
        merchant = line;
      }
    }

    if (!date) {
      const dateMatch = line.match(DATE_PATTERN);
      if (dateMatch) {
        date = normalizeDate(dateMatch[0], dateFormat);
      }
    }

    if (!time) {
      const timeMatch = line.match(TIME_REGEX);
      if (timeMatch) {
        const [h, m] = timeMatch[1].split(':');
        const hh = Number.parseInt(h, 10);
        const mm = Number.parseInt(m, 10);
        if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
          time = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
        }
      }
    }

    if (!detectedMode) {
      const payMatch = line.match(PAYMENT_KEYWORD_REGEX);
      if (payMatch) {
        detectedMode = mapPaymentMethodToMode(payMatch[0]);
      }
    }

    if (!EXCLUDE_TOTAL_REGEX.test(line)) {
      if (STRONG_TOTAL_REGEX.test(line)) {
        const val = extractRightmostAmount(line);
        if (val !== null) strongTotal = val;
      } else if (GENERIC_TOTAL_REGEX.test(line)) {
        const val = extractRightmostAmount(line);
        if (val !== null) genericTotal = val;
      }
    }
  }

  let amountVal = strongTotal ?? genericTotal;

  // Fallback to largest non-change amount across lines
  if (amountVal === null) {
    let maxAmt = 0;
    for (const line of lines) {
      if (/\b(change|tendered)\b/i.test(line)) continue;
      const matches = line.matchAll(AMOUNT_GLOBAL_REGEX);
      for (const match of matches) {
        const val = Number.parseFloat(match[0].replace(/,/g, ''));
        if (Number.isFinite(val) && val > maxAmt) maxAmt = val;
      }
    }
    if (maxAmt > 0) amountVal = maxAmt;
  }

  let amount = null;
  if (amountVal !== null && amountVal > 0) {
    amount = (amountVal * -1).toFixed(2);
  }

  return {
    date,
    time,
    amount,
    merchant,
    mode: detectedMode,
  };
};

export const parseText = (text, dateFormat = 'DD/MM/YYYY') => {
  if (!text) return { date: null, time: null, amount: null, merchant: null, mode: 0 };
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  return parseLines(lines, dateFormat);
};

/**
 * Reconstructs logical horizontal receipt rows from PaddleOCR bounding boxes
 * so multi-column labels (e.g. "TOTAL") pair accurately with right-hand prices.
 * @param {Array<{ text: string, box?: { x: number, y: number, width: number, height: number } }>} boxes
 * @param {string} [dateFormat]
 */
export const parseBoxes = (boxes, dateFormat = 'DD/MM/YYYY') => {
  if (!Array.isArray(boxes) || boxes.length === 0) {
    return { date: null, time: null, amount: null, merchant: null, mode: 0 };
  }

  const normalized = boxes
    .filter((item) => item && typeof item.text === 'string' && item.text.trim().length > 0 && item.box)
    .map((item) => {
      const { x = 0, y = 0, width = 0, height = 16 } = item.box;
      const safeHeight = height > 0 ? height : 16;
      return {
        text: item.text.trim(),
        x,
        y,
        width,
        height: safeHeight,
        yCenter: y + safeHeight / 2,
      };
    });

  if (normalized.length === 0) {
    return { date: null, time: null, amount: null, merchant: null, mode: 0 };
  }

  const heights = normalized.map((b) => b.height).sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)] || 16;
  const rowTolerance = Math.max(8, medianHeight * 0.65);

  // Sort top-to-bottom first, then cluster into rows by Y-center overlap
  normalized.sort((a, b) => a.yCenter - b.yCenter || a.x - b.x);

  const rows = [];
  for (const item of normalized) {
    let bestRow = null;
    let bestDelta = Infinity;
    for (const row of rows) {
      const delta = Math.abs(item.yCenter - row.avgY);
      if (delta <= rowTolerance && delta < bestDelta) {
        bestDelta = delta;
        bestRow = row;
      }
    }
    if (bestRow) {
      bestRow.items.push(item);
      bestRow.avgY =
        bestRow.items.reduce((sum, entry) => sum + entry.yCenter, 0) / bestRow.items.length;
    } else {
      rows.push({ avgY: item.yCenter, items: [item] });
    }
  }

  rows.sort((a, b) => a.avgY - b.avgY);

  const reconstructedLines = rows.map((row) =>
    row.items
      .sort((a, b) => a.x - b.x)
      .map((entry) => entry.text)
      .join(' ')
  );

  return parseLines(reconstructedLines, dateFormat);
};

/**
 * Formats the Editor memo cleanly: items summary and user notes only.
 * Time ([HH:MM]) is prepended at CSV export time, and payment mode uses its dedicated column.
 * @param {{ summary?: string, notes?: string }} params
 * @returns {string}
 */
export const formatMemo = ({ summary, notes } = {}) => {
  const parts = [];
  if (summary && summary.trim()) parts.push(summary.trim());
  if (notes && notes.trim()) parts.push(notes.trim());
  return parts.join(' ');
};
