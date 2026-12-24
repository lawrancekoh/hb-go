const MODEL_BASE_URL = 'https://huggingface.co/snowfluke/ppu-paddle-ocr-models/resolve/main';

export const OCR_MODEL_CACHE_NAME = 'hb-go-ocr-models-v1';
export const ORT_RUNTIME_CACHE_NAME = 'hb-go-ort-runtime-v1';

export const PADDLE_MODEL_ENTRIES = [
  {
    key: 'detection',
    label: 'text detector',
    url: `${MODEL_BASE_URL}/detection/PP-OCRv5_mobile_det_infer.ort`,
  },
  {
    key: 'recognition',
    label: 'text recognizer',
    url: `${MODEL_BASE_URL}/recognition/multi/en/v5/en_PP-OCRv5_mobile_rec_infer.ort`,
  },
  {
    key: 'charactersDictionary',
    label: 'dictionary',
    url: `${MODEL_BASE_URL}/recognition/multi/en/v5/ppocrv5_en_dict.txt`,
  },
];

const openModelCache = async () => {
  if (typeof caches === 'undefined') return null;
  return caches.open(OCR_MODEL_CACHE_NAME);
};

const fetchWithProgress = async (url, onChunk) => {
  const response = await fetch(url, { mode: 'cors' });
  if (!response.ok) {
    throw new Error(`Failed to download OCR model (${response.status})`);
  }

  const total = Number(response.headers.get('content-length')) || 0;
  if (!response.body || typeof response.body.getReader !== 'function') {
    const buffer = await response.arrayBuffer();
    if (onChunk) onChunk(buffer.byteLength, buffer.byteLength);
    return buffer;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    if (onChunk) onChunk(loaded, total);
  }

  const combined = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined.buffer;
};

export const loadCachedPaddleModelBuffers = async (onProgress) => {
  const cache = await openModelCache();
  const buffers = {};

  for (let i = 0; i < PADDLE_MODEL_ENTRIES.length; i++) {
    const entry = PADDLE_MODEL_ENTRIES[i];
    const baseProgress = i / PADDLE_MODEL_ENTRIES.length;
    const stepShare = 1 / PADDLE_MODEL_ENTRIES.length;

    if (cache) {
      const cached = await cache.match(entry.url);
      if (cached) {
        if (onProgress) {
          onProgress({
            status: `Loading cached ${entry.label}...`,
            progress: baseProgress + stepShare * 0.5,
          });
        }
        buffers[entry.key] = await cached.arrayBuffer();
        continue;
      }
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Offline and PaddleOCR models are not cached yet');
    }

    if (onProgress) {
      onProgress({
        status: `Downloading ${entry.label}...`,
        progress: baseProgress,
      });
    }

    const buffer = await fetchWithProgress(entry.url, (loaded, total) => {
      if (!onProgress) return;
      const frac = total > 0 ? Math.min(loaded / total, 1) : 0.5;
      const pct = total > 0 ? ` (${Math.round(frac * 100)}%)` : '';
      onProgress({
        status: `Downloading ${entry.label}${pct}...`,
        progress: baseProgress + stepShare * frac,
      });
    });

    if (cache) {
      try {
        await cache.put(
          entry.url,
          new Response(buffer.slice(0), {
            headers: {
              'Content-Type':
                entry.key === 'charactersDictionary' ? 'text/plain' : 'application/octet-stream',
              'Content-Length': String(buffer.byteLength),
            },
          })
        );
      } catch (err) {
        console.warn('Could not cache OCR model:', err);
      }
    }

    buffers[entry.key] = buffer;
  }

  return buffers;
};

export const getPaddleModelCacheStatus = async () => {
  const cache = await openModelCache();
  if (!cache) {
    return { cached: false, sizeBytes: 0 };
  }

  let cachedCount = 0;
  let sizeBytes = 0;

  for (const entry of PADDLE_MODEL_ENTRIES) {
    const match = await cache.match(entry.url);
    if (match) {
      cachedCount += 1;
      const lenHeader = Number(match.headers.get('content-length'));
      if (lenHeader > 0) {
        sizeBytes += lenHeader;
      } else {
        const buf = await match.clone().arrayBuffer();
        sizeBytes += buf.byteLength;
      }
    }
  }

  return {
    cached: cachedCount === PADDLE_MODEL_ENTRIES.length,
    sizeBytes,
  };
};

export const preloadPaddleModels = async (onProgress) => {
  await loadCachedPaddleModelBuffers(onProgress);
  if (onProgress) {
    onProgress({ status: 'Models cached for offline use', progress: 1 });
  }
  return getPaddleModelCacheStatus();
};

export const clearPaddleModelCacheStorage = async ({ includeRuntime = true } = {}) => {
  if (typeof caches !== 'undefined') {
    await caches.delete(OCR_MODEL_CACHE_NAME);
    if (includeRuntime) {
      await caches.delete(ORT_RUNTIME_CACHE_NAME);
    }
  }
};
