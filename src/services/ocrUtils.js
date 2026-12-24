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

  // Handle numeric formats
  const parts = cleanStr.split('/');
  if (parts.length !== 3) return null;

  const p1 = Number.parseInt(parts[0], 10);
  const p2 = Number.parseInt(parts[1], 10);
  const p3 = Number.parseInt(parts[2], 10);
  if ([p1, p2, p3].some((n) => Number.isNaN(n))) return null;

  let y, m, d;

  // Unambiguous YYYY/MM/DD
  if (p1 > 31) {
    y = p1;
    m = p2;
    d = p3;
  } else if (dateFormat === 'YYYY-MM-DD' && parts[0].length === 4) {
    y = p1;
    m = p2;
    d = p3;
  } else if (p1 > 12 && p2 <= 12) {
    // Must be DD/MM/YYYY
    d = p1;
    m = p2;
    y = p3;
  } else if (p2 > 12 && p1 <= 12) {
    // Must be MM/DD/YYYY
    m = p1;
    d = p2;
    y = p3;
  } else if (p1 > 12 && p2 > 12) {
    return null;
  } else {
    // Ambiguous (both <= 12): respect user's preferred date format
    if (dateFormat === 'MM/DD/YYYY') {
      m = p1;
      d = p2;
      y = p3;
    } else {
      // DD/MM/YYYY (and fallback for YYYY-MM-DD with 2-digit first part)
      d = p1;
      m = p2;
      y = p3;
    }
  }

  return formatIsoDate(y, m, d);
};

export const parseText = (text, dateFormat = 'DD/MM/YYYY') => {
  if (!text) return { date: null, time: null, amount: null, merchant: null };

  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);

  let date = null;
  let time = null;
  let amount = null;
  let merchant = null;

  const datePattern = /((?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4})|(?:\d{4}[./-]\d{1,2}[./-]\d{1,2})|(?:\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4})|(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2}\s*,?\s*\d{2,4}))/i;
  const timeRegex = /(\b\d{1,2}:\d{2}\b)/;
  const amountRegex = /(\d+\.\d{2})/;
  const skipMerchantRegex = /welcome|receipt|tax invoice|abn|gst|date|time|total|subtotal|eftpos|credit|debit|card|change|cash|tel|ph|fax|vat|reg|number|#|transaction|order/i;
  const startsWithDateOrPrice = /^(\d{1,2}[./-]|[$£€])/;

  for (const line of lines) {
    if (!merchant) {
      if (
        line.length > 2 &&
        !line.match(skipMerchantRegex) &&
        !line.match(startsWithDateOrPrice) &&
        !line.match(datePattern)
      ) {
        merchant = line;
      }
    }

    const dateMatch = line.match(datePattern);
    if (dateMatch && !date) {
      date = normalizeDate(dateMatch[0], dateFormat);
    }

    const timeMatch = line.match(timeRegex);
    if (timeMatch && !time) {
      const [h, m] = timeMatch[1].split(':');
      const hh = Number.parseInt(h, 10);
      const mm = Number.parseInt(m, 10);
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
        time = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      }
    }

    if (line.match(/\btotal\b/i) && !line.match(/subtotal/i)) {
      const amtMatch = line.match(amountRegex);
      if (amtMatch) {
        amount = amtMatch[0];
      }
    }
  }

  // Fallback for amount if no "Total" line found
  if (!amount) {
    let maxAmt = 0.0;
    for (const line of lines) {
      const matches = line.matchAll(/(\d+\.\d{2})/g);
      for (const match of matches) {
        const val = Number.parseFloat(match[0]);
        if (val > maxAmt) maxAmt = val;
      }
    }
    if (maxAmt > 0) amount = maxAmt.toFixed(2);
  }

  if (amount) {
    const val = Number.parseFloat(amount);
    if (val > 0) {
      amount = (val * -1).toFixed(2);
    }
  }

  return {
    date,
    time,
    amount,
    merchant,
  };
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
