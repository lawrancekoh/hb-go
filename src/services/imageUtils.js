const loadImageElement = async (fileOrBlob) => {
  const isString = typeof fileOrBlob === 'string';
  let objectUrl = null;

  try {
    const src = isString ? fileOrBlob : (objectUrl = URL.createObjectURL(fileOrBlob));
    const img = new Image();
    img.decoding = 'async';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = src;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
    };
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
};

const renderResizedJpeg = async (fileOrBlob, maxDimension, quality) => {
  let source;
  let bitmap = null;

  if (typeof createImageBitmap === 'function' && fileOrBlob instanceof Blob) {
    try {
      bitmap = await createImageBitmap(fileOrBlob);
      source = {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      };
    } catch {
      source = await loadImageElement(fileOrBlob);
    }
  } else {
    source = await loadImageElement(fileOrBlob);
  }

  try {
    const longestSide = Math.max(source.width, source.height);
    const scale = longestSide > maxDimension ? maxDimension / longestSide : 1;
    const targetWidth = Math.max(1, Math.round(source.width * scale));
    const targetHeight = Math.max(1, Math.round(source.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    // White background so transparent PNGs/PDFs don't turn black in JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    source.draw(ctx, targetWidth, targetHeight);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode JPEG blob'))),
        'image/jpeg',
        quality
      );
    });

    return { blob, dataUrl };
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      bitmap.close();
    }
  }
};

/**
 * Compresses a receipt image to a sharp JPEG sized for AI/OCR and IndexedDB storage.
 * Never upscales smaller images.
 * @param {File|Blob|string} fileOrBlob
 * @param {{ maxDimension?: number, quality?: number }} [options]
 * @returns {Promise<{ blob: Blob, dataUrl: string }>}
 */
export const compressReceiptImage = async (
  fileOrBlob,
  { maxDimension = 1600, quality = 0.8 } = {}
) => {
  return renderResizedJpeg(fileOrBlob, maxDimension, quality);
};

/**
 * Generates a lightweight JPEG thumbnail data URL for Inbox list rendering.
 * @param {File|Blob|string} fileOrBlob
 * @param {{ maxDimension?: number, quality?: number }} [options]
 * @returns {Promise<string>}
 */
export const generateThumbnail = async (
  fileOrBlob,
  { maxDimension = 128, quality = 0.7 } = {}
) => {
  const { dataUrl } = await renderResizedJpeg(fileOrBlob, maxDimension, quality);
  return dataUrl;
};
