import { parseText, parseBoxes } from './ocrUtils.js';
import {
  preloadPaddleModels as preloadCachedModels,
  getPaddleModelCacheStatus as getCachedModelStatus,
  clearPaddleModelCacheStorage,
} from './paddleModelCache.js';

let pdfjsPromise = null;
const loadPdfjs = async () => {
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((pdfjsLib) => {
      const workerUrl = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
      return pdfjsLib;
    });
  }
  return pdfjsPromise;
};

let tesseractPromise = null;
const loadTesseract = async () => {
  if (!tesseractPromise) {
    tesseractPromise = import('tesseract.js').then((mod) => mod.default || mod);
  }
  return tesseractPromise;
};

let paddleOcrPromise = null;
const loadPaddleOcr = async () => {
  if (!paddleOcrPromise) {
    paddleOcrPromise = import('./paddleOcr.js');
  }
  return paddleOcrPromise;
};

const runTesseract = async (imageToScan, onProgress) => {
  if (onProgress) onProgress({ status: 'Loading Tesseract OCR...', progress: 0.25 });
  const Tesseract = await loadTesseract();

  if (onProgress) onProgress({ status: 'Scanning with Tesseract...', progress: 0.35 });
  const result = await Tesseract.recognize(imageToScan, 'eng', {
    logger: (m) => {
      if (onProgress && m.status === 'recognizing text') {
        onProgress({ status: 'recognizing text', progress: m.progress });
      }
    },
  });

  return {
    text: result.data.text || '',
    boxes: [],
    engine: 'tesseract',
  };
};

export const ocrService = {
  convertPdfToImage: async (pdfFile) => {
    const pdfjsLib = await loadPdfjs();
    const arrayBuffer = await pdfFile.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 2.0 });

    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.height = viewport.height;
    canvas.width = viewport.width;

    await page.render({
      canvasContext: context,
      viewport,
    }).promise;

    return canvas.toDataURL('image/png');
  },

  // System OCR (Shape Detection API - TextDetector)
  detectTextWithSystem: async (imageSource) => {
    if (!('TextDetector' in window)) {
      throw new Error('System TextDetector not supported');
    }

    // eslint-disable-next-line no-undef
    const textDetector = new TextDetector();
    let imageElement;
    let objectUrlToRevoke = null;

    try {
      if (imageSource instanceof File || imageSource instanceof Blob) {
        const url = URL.createObjectURL(imageSource);
        objectUrlToRevoke = url;
        imageElement = document.createElement('img');
        imageElement.src = url;
        await new Promise((resolve, reject) => {
          imageElement.onload = resolve;
          imageElement.onerror = reject;
        });
      } else if (typeof imageSource === 'string' && imageSource.startsWith('data:')) {
        imageElement = document.createElement('img');
        imageElement.src = imageSource;
        await new Promise((resolve, reject) => {
          imageElement.onload = resolve;
          imageElement.onerror = reject;
        });
      } else {
        imageElement = imageSource;
      }

      const detectedText = await textDetector.detect(imageElement);
      const boxes = detectedText
        .filter((t) => t.rawValue)
        .map((t) => ({
          text: t.rawValue,
          confidence: 1,
          box: t.boundingBox
            ? {
                x: t.boundingBox.x,
                y: t.boundingBox.y,
                width: t.boundingBox.width,
                height: t.boundingBox.height,
              }
            : null,
        }));
      return {
        text: detectedText.map((t) => t.rawValue).join('\n'),
        boxes,
        engine: 'system',
      };
    } finally {
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    }
  },

  /**
   * Recognizes receipt text using the selected local OCR strategy:
   * - 'paddle' (default / legacy 'auto'): PaddleOCR (ONNX) with automatic Tesseract failover
   * - 'tesseract': Lightweight Tesseract.js directly
   * - 'system': Native TextDetector with failover to PaddleOCR -> Tesseract
   * @returns {Promise<{ text: string, boxes: Array, engine: string }>}
   */
  recognize: async (imageFile, onProgress, options = { strategy: 'paddle' }) => {
    let imageToScan = imageFile;

    if (imageFile instanceof File && imageFile.type === 'application/pdf') {
      if (onProgress) onProgress({ status: 'Converting PDF to image...', progress: 0 });
      imageToScan = await ocrService.convertPdfToImage(imageFile);
      if (onProgress) onProgress({ status: 'PDF converted', progress: 0.1 });
    }

    const strategy = options?.strategy === 'auto' ? 'paddle' : options?.strategy || 'paddle';

    if (strategy === 'system') {
      try {
        if (onProgress) onProgress({ status: 'Attempting System OCR...', progress: 0.2 });
        const sysResult = await ocrService.detectTextWithSystem(imageToScan);
        if (sysResult.text && sysResult.text.trim().length > 0) {
          if (onProgress) onProgress({ status: 'System OCR complete', progress: 1 });
          return sysResult;
        }
      } catch (e) {
        console.warn('System OCR unavailable or failed, falling back to PaddleOCR:', e);
      }
    }

    if (strategy === 'paddle' || strategy === 'system') {
      try {
        const paddle = await loadPaddleOcr();
        const result = await paddle.recognizeWithPaddle(imageToScan, onProgress);
        if ((result.boxes && result.boxes.length > 0) || (result.text && result.text.trim().length > 0)) {
          return {
            text: result.text,
            boxes: result.boxes || [],
            engine: 'paddle',
          };
        }
        console.warn('PaddleOCR returned empty text, falling back to Tesseract');
      } catch (err) {
        console.warn('PaddleOCR failed, falling back to Tesseract:', err);
        if (onProgress) {
          onProgress({ status: 'Falling back to Tesseract OCR...', progress: 0.2 });
        }
      }
    }

    return runTesseract(imageToScan, onProgress);
  },

  parseResult: (ocrResult, dateFormat = 'DD/MM/YYYY') => {
    if (!ocrResult) return { date: null, time: null, amount: null, merchant: null, mode: 0 };
    if (typeof ocrResult === 'string') {
      return parseText(ocrResult, dateFormat);
    }
    if (Array.isArray(ocrResult.boxes) && ocrResult.boxes.length > 0) {
      return parseBoxes(ocrResult.boxes, dateFormat);
    }
    return parseText(ocrResult.text || '', dateFormat);
  },

  preloadPaddleModels: (onProgress) => preloadCachedModels(onProgress),

  getPaddleModelCacheStatus: () => getCachedModelStatus(),

  clearPaddleModelCache: async (options = { includeRuntime: true }) => {
    if (paddleOcrPromise) {
      const paddle = await paddleOcrPromise;
      await paddle.destroyPaddleService();
    }
    await clearPaddleModelCacheStorage(options);
  },

  parseText,
  parseBoxes,
};
