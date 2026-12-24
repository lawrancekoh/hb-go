import * as ort from 'onnxruntime-web';
import { PaddleOcrService, isWebGpuAvailable } from 'ppu-paddle-ocr/web';
import { loadCachedPaddleModelBuffers } from './paddleModelCache.js';

export const ORT_WASM_CDN_URL = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';

let serviceInstance = null;
let initPromise = null;

const configureOrtEnv = () => {
  // Single-threaded WASM avoids COOP/COEP SharedArrayBuffer requirements on GitHub Pages
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = ORT_WASM_CDN_URL;
};

const imageSourceToArrayBuffer = async (imageSource) => {
  if (imageSource instanceof ArrayBuffer) {
    return imageSource;
  }
  if (imageSource instanceof Blob) {
    return imageSource.arrayBuffer();
  }
  if (typeof imageSource === 'string') {
    const res = await fetch(imageSource);
    return res.arrayBuffer();
  }
  throw new Error('Unsupported image input for PaddleOCR');
};

const getOrCreateService = async (onProgress) => {
  if (serviceInstance && serviceInstance.isInitialized()) {
    return serviceInstance;
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    configureOrtEnv();
    const buffers = await loadCachedPaddleModelBuffers((m) => {
      if (onProgress) {
        onProgress({ status: m.status, progress: 0.1 + m.progress * 0.5 });
      }
    });

    if (onProgress) {
      onProgress({ status: 'Starting PaddleOCR engine...', progress: 0.65 });
    }

    let executionProviders = ['wasm'];
    try {
      if (await isWebGpuAvailable()) {
        executionProviders = ['webgpu', 'wasm'];
      }
    } catch {
      executionProviders = ['wasm'];
    }

    const service = new PaddleOcrService({
      model: {
        detection: buffers.detection,
        recognition: buffers.recognition,
        charactersDictionary: buffers.charactersDictionary,
      },
      processing: {
        engine: 'canvas-native',
      },
      recognition: {
        mainThreadYieldMs: 12,
      },
      session: {
        executionProviders,
      },
    });

    await service.initialize();
    serviceInstance = service;
    return service;
  })();

  try {
    return await initPromise;
  } finally {
    initPromise = null;
  }
};

/**
 * Runs PaddleOCR (PP-OCRv5 English mobile ONNX) locally in the browser.
 * @param {File|Blob|ArrayBuffer|string} imageSource
 * @param {(info: { status: string, progress: number }) => void} [onProgress]
 */
export const recognizeWithPaddle = async (imageSource, onProgress) => {
  const service = await getOrCreateService(onProgress);

  if (onProgress) {
    onProgress({ status: 'Recognizing receipt text...', progress: 0.8 });
  }

  const imageBuffer = await imageSourceToArrayBuffer(imageSource);
  const result = await service.recognize(imageBuffer);

  const boxes = Array.isArray(result?.lines)
    ? result.lines.flat().filter((item) => item && item.text)
    : Array.isArray(result?.results)
      ? result.results.filter((item) => item && item.text)
      : [];

  if (onProgress) {
    onProgress({ status: 'PaddleOCR complete', progress: 1 });
  }

  return {
    text: result?.text || '',
    boxes,
    confidence: result?.confidence || 0,
  };
};

export const destroyPaddleService = async () => {
  if (serviceInstance) {
    try {
      await serviceInstance.destroy();
    } catch {
      // Ignore destroy errors
    }
    serviceInstance = null;
  }
};
