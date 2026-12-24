import { parseText } from './ocrUtils.js';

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
      return detectedText.map((t) => t.rawValue).join('\n');
    } finally {
      if (objectUrlToRevoke) {
        URL.revokeObjectURL(objectUrlToRevoke);
      }
    }
  },

  recognize: async (imageFile, onProgress, options = { strategy: 'auto' }) => {
    let imageToScan = imageFile;

    if (imageFile instanceof File && imageFile.type === 'application/pdf') {
      if (onProgress) onProgress({ status: 'Converting PDF to image...', progress: 0 });
      imageToScan = await ocrService.convertPdfToImage(imageFile);
      if (onProgress) onProgress({ status: 'PDF converted', progress: 0.1 });
    }

    const { strategy } = options;

    if (strategy === 'auto' || strategy === 'system') {
      try {
        if (onProgress) onProgress({ status: 'Attempting System OCR...', progress: 0.2 });
        const text = await ocrService.detectTextWithSystem(imageToScan);
        if (text && text.trim().length > 0) {
          if (onProgress) onProgress({ status: 'System OCR complete', progress: 1 });
          return text;
        }
      } catch (e) {
        console.warn('System OCR unavailable or failed:', e);
        if (strategy === 'system') {
          throw new Error('System OCR failed and fallback is disabled.');
        }
      }
    }

    if (onProgress) onProgress({ status: 'Loading OCR engine...', progress: 0.25 });
    const Tesseract = await loadTesseract();

    if (onProgress) onProgress({ status: 'Starting Tesseract OCR...', progress: 0.3 });

    const result = await Tesseract.recognize(imageToScan, 'eng', {
      logger: (m) => {
        if (onProgress && m.status === 'recognizing text') {
          onProgress({ status: 'recognizing text', progress: m.progress });
        }
      },
    });

    return result.data.text;
  },

  parseText,
};
