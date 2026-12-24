import { isValidPaymentMode } from '../data/paymentModes';

const escapeCsvField = (str) =>
  String(str ?? '')
    .replace(/;/g, ',')
    .replace(/\r?\n/g, ' ')
    .trim();

export const csvService = {
  generateCSV: (transactions) => {
    // HomeBank CSV Format: date;mode;info;payee;memo;amount;category;tags
    // Mode: 0=None, 1=Credit Card, 2=Check, 3=Cash, 4=Bank Transfer, 5=Internal Transfer,
    //       6=Debit Card, 7=Standing Order, 8=Electronic Payment, 9=Deposit, 10=FI Fee,
    //       11=Direct Debit, 12=Mobile Phone
    const header = 'date;mode;info;payee;memo;amount;category;tags\n';

    const rows = transactions.map((t) => {
      // Preserve signed amount (negative for expense, positive for income), avoid -0.00
      const parsedAmount = Number.parseFloat(t.amount);
      const amount = Number.isFinite(parsedAmount) ? (parsedAmount === 0 ? 0 : parsedAmount) : 0;

      // Mode column (0..12)
      const parsedMode = Number.parseInt(t.mode, 10);
      const mode = isValidPaymentMode(parsedMode) ? parsedMode : 0;

      // Memo: Prepend [HH:MM] at export time if available and not already prefixed
      let memo = escapeCsvField(t.memo);
      if (t.time) {
        const timeTag = `[${t.time}]`;
        if (!memo.startsWith(timeTag)) {
          memo = memo ? `${timeTag} ${memo}` : timeTag;
        }
      }

      return [
        escapeCsvField(t.date),
        String(mode),
        '', // Info
        escapeCsvField(t.payee),
        memo,
        amount.toFixed(2),
        escapeCsvField(t.category),
        escapeCsvField(t.tags),
      ].join(';');
    });

    return header + rows.join('\n');
  },

  downloadCSV: (csvContent, filename = 'export.csv') => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', filename);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  },

  /**
   * Attempts to use the native Web Share API to share the CSV file.
   * Falls back to classic download if sharing is not supported or fails (excluding user cancellation).
   * @param {string} csvContent
   * @param {string} filename
   * @returns {Promise<boolean>} true if shared/downloaded, false if cancelled by user.
   */
  exportCSV: async (csvContent, filename = 'export.csv') => {
    try {
      if (typeof File !== 'undefined' && navigator.canShare && navigator.share) {
        const file = new File([csvContent], filename, { type: 'text/csv' });

        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'HB Go Export',
            text: 'Exported transactions from HB Go',
          });
          return true;
        }
      }
    } catch (error) {
      if (error.name === 'AbortError') {
        console.log('Share cancelled by user');
        return false;
      }
      console.warn('Web Share API failed, falling back to download:', error);
    }

    csvService.downloadCSV(csvContent, filename);
    return true;
  },
};
