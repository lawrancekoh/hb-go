import { openDB } from 'idb';
import { DEFAULT_CATEGORIES } from '../data/defaults';

const DB_NAME = 'hb_go_db';
const DB_VERSION = 2;
const STORE_TRANSACTIONS = 'transactions';
const STORE_IMAGES = 'images';
const STORE_SETTINGS = 'settings';
const STORE_CACHE = 'cache';
const STORE_PAYEE_MEMORY = 'payeeMemory';

const MIGRATION_KEY = 'migration_v2_done';
const SETTINGS_KEY = 'user_settings';
const IMPORT_CACHE_KEY = 'import_cache';
const SYNC_META_KEY = 'sync_meta';
const SHARED_IMAGE_KEY = 'shared_image';

export const DEFAULT_SETTINGS = {
  defaultTag: 'mobile-import',
  defaultCategory: '',
  defaultPaymentMode: 0,
  visiblePaymentModes: null,
  dateFormat: 'DD/MM/YYYY',
  currencySymbol: '$',
  theme: 'system',
  ocrProvider: 'paddle',
  aiConfig: null,
  hasOnboarded: false,
};

let dbPromise = null;

const ensureStores = (db) => {
  if (!db.objectStoreNames.contains(STORE_TRANSACTIONS)) {
    db.createObjectStore(STORE_TRANSACTIONS, { keyPath: 'id' });
  }
  if (!db.objectStoreNames.contains(STORE_IMAGES)) {
    db.createObjectStore(STORE_IMAGES);
  }
  if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
    db.createObjectStore(STORE_SETTINGS);
  }
  if (!db.objectStoreNames.contains(STORE_CACHE)) {
    db.createObjectStore(STORE_CACHE);
  }
  if (!db.objectStoreNames.contains(STORE_PAYEE_MEMORY)) {
    db.createObjectStore(STORE_PAYEE_MEMORY);
  }
};

const getDb = () => {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        ensureStores(db);
      },
    });
  }
  return dbPromise;
};

const normalizePayeeKey = (payee) => (payee || '').toLowerCase().trim();

const generateId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
};

const safeJsonParse = (raw, fallback = null) => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const mirrorTheme = (theme) => {
  try {
    if (typeof localStorage !== 'undefined' && theme) {
      localStorage.setItem('hb_theme', theme);
    }
  } catch {
    // Ignore storage quota/access errors
  }
};

const LEGACY_KEYS = [
  'hb_theme',
  'hb_default_category',
  'hb_date_format',
  'hb_ai_config',
  'hb_has_onboarded',
  'hb_tags',
  'hb_last_sync',
  'hb_file_date',
  'hb_categories',
  'hb_payees',
];

export const resetDbForTests = async () => {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
};

export const storageService = {
  /**
   * Idempotent migration from legacy localStorage keys and inline transaction.image fields
   * into IndexedDB v2.
   */
  migrateFromLegacy: async () => {
    const db = await getDb();
    const alreadyMigrated = await db.get(STORE_CACHE, MIGRATION_KEY);
    if (alreadyMigrated) return false;

    const hasLocalStorage = typeof localStorage !== 'undefined';

    // 1. Migrate settings
    const existingSettings = (await db.get(STORE_SETTINGS, SETTINGS_KEY)) || {};
    const mergedSettings = { ...DEFAULT_SETTINGS, ...existingSettings };

    if (hasLocalStorage) {
      const legacyTheme = localStorage.getItem('hb_theme');
      if (legacyTheme && !existingSettings.theme) mergedSettings.theme = legacyTheme;

      const legacyDefaultCategory = localStorage.getItem('hb_default_category');
      if (legacyDefaultCategory && !existingSettings.defaultCategory) {
        mergedSettings.defaultCategory = legacyDefaultCategory;
      }

      const legacyDateFormat = localStorage.getItem('hb_date_format');
      if (legacyDateFormat && !existingSettings.dateFormat) {
        mergedSettings.dateFormat = legacyDateFormat;
      }

      const legacyAiConfig = safeJsonParse(localStorage.getItem('hb_ai_config'));
      if (legacyAiConfig && !existingSettings.aiConfig) {
        mergedSettings.aiConfig = legacyAiConfig;
      }

      const legacyOnboarded = localStorage.getItem('hb_has_onboarded');
      if (legacyOnboarded && existingSettings.hasOnboarded === undefined) {
        mergedSettings.hasOnboarded = legacyOnboarded === 'true' || Boolean(legacyOnboarded);
      }
    }

    await db.put(STORE_SETTINGS, mergedSettings, SETTINGS_KEY);
    mirrorTheme(mergedSettings.theme);

    // 2. Migrate cache (categories, payees, tags) + seed DEFAULT_CATEGORIES
    const existingCache = (await db.get(STORE_CACHE, IMPORT_CACHE_KEY)) || {};
    const legacyTags = hasLocalStorage ? safeJsonParse(localStorage.getItem('hb_tags'), []) : [];
    const legacyCategories = hasLocalStorage ? safeJsonParse(localStorage.getItem('hb_categories'), []) : [];
    const legacyPayees = hasLocalStorage ? safeJsonParse(localStorage.getItem('hb_payees'), []) : [];

    const categories =
      Array.isArray(existingCache.categories) && existingCache.categories.length > 0
        ? existingCache.categories
        : Array.isArray(legacyCategories) && legacyCategories.length > 0
          ? legacyCategories
          : [...DEFAULT_CATEGORIES];

    const payees =
      Array.isArray(existingCache.payees) && existingCache.payees.length > 0
        ? existingCache.payees
        : Array.isArray(legacyPayees)
          ? legacyPayees
          : [];

    const tags =
      Array.isArray(existingCache.tags) && existingCache.tags.length > 0
        ? existingCache.tags
        : Array.isArray(legacyTags)
          ? legacyTags
          : [];

    await db.put(
      STORE_CACHE,
      {
        categories,
        payees,
        payeeDefaults: existingCache.payeeDefaults || {},
        tags,
        usedPaymentModes: Array.isArray(existingCache.usedPaymentModes)
          ? existingCache.usedPaymentModes
          : [],
      },
      IMPORT_CACHE_KEY
    );

    // 3. Migrate sync metadata
    const existingSync = await db.get(STORE_CACHE, SYNC_META_KEY);
    if (!existingSync && hasLocalStorage) {
      const legacyLastSync = localStorage.getItem('hb_last_sync');
      const legacyFileDate = localStorage.getItem('hb_file_date');
      if (legacyLastSync || legacyFileDate) {
        await db.put(
          STORE_CACHE,
          {
            lastSync: legacyLastSync || null,
            fileDate: legacyFileDate ? Number(legacyFileDate) : null,
          },
          SYNC_META_KEY
        );
      }
    }

    // 4. Migrate inline transaction.image fields into dedicated images store
    const txs = await db.getAll(STORE_TRANSACTIONS);
    for (const tx of txs) {
      if (tx.image) {
        await db.put(STORE_IMAGES, tx.image, tx.id);
        const updated = {
          ...tx,
          hasImage: true,
          thumbnail: tx.thumbnail || tx.image,
          createdAt: tx.createdAt || new Date().toISOString(),
        };
        delete updated.image;
        await db.put(STORE_TRANSACTIONS, updated);
      }
    }

    // Remove migrated non-theme legacy keys
    if (hasLocalStorage) {
      for (const key of LEGACY_KEYS) {
        if (key !== 'hb_theme') {
          localStorage.removeItem(key);
        }
      }
    }

    await db.put(STORE_CACHE, true, MIGRATION_KEY);
    return true;
  },

  getTransactions: async () => {
    const db = await getDb();
    return db.getAll(STORE_TRANSACTIONS);
  },

  getTransaction: async (id) => {
    const db = await getDb();
    return db.get(STORE_TRANSACTIONS, id);
  },

  saveTransaction: async (transaction) => {
    const db = await getDb();
    const record = { ...transaction };
    if (!record.id) {
      record.id = generateId();
    }
    if (!record.createdAt) {
      record.createdAt = new Date().toISOString();
    }
    // Never keep full-size inline image on the transaction record
    if ('image' in record) {
      delete record.image;
    }
    await db.put(STORE_TRANSACTIONS, record);
    return record;
  },

  deleteTransaction: async (id) => {
    const db = await getDb();
    const tx = db.transaction([STORE_TRANSACTIONS, STORE_IMAGES], 'readwrite');
    await tx.objectStore(STORE_TRANSACTIONS).delete(id);
    await tx.objectStore(STORE_IMAGES).delete(id);
    await tx.done;
  },

  restoreTransactions: async (items) => {
    if (!Array.isArray(items) || items.length === 0) return;
    const db = await getDb();
    const tx = db.transaction([STORE_TRANSACTIONS, STORE_IMAGES], 'readwrite');
    const txStore = tx.objectStore(STORE_TRANSACTIONS);
    const imgStore = tx.objectStore(STORE_IMAGES);

    for (const item of items) {
      const record = item.transaction ? { ...item.transaction } : { ...item };
      const imageData = item.transaction ? item.image : null;
      if ('image' in record) delete record.image;
      await txStore.put(record);
      if (imageData && record.id) {
        await imgStore.put(imageData, record.id);
      }
    }
    await tx.done;
  },

  markTransactionsExported: async (ids) => {
    if (!Array.isArray(ids) || ids.length === 0) return;
    const db = await getDb();
    const exportedAt = new Date().toISOString();
    const tx = db.transaction([STORE_TRANSACTIONS], 'readwrite');
    const store = tx.objectStore(STORE_TRANSACTIONS);
    for (const id of ids) {
      const record = await store.get(id);
      if (record) {
        record.exported = true;
        record.exportedAt = exportedAt;
        await store.put(record);
      }
    }
    await tx.done;
  },

  clearTransactions: async () => {
    const db = await getDb();
    const tx = db.transaction([STORE_TRANSACTIONS, STORE_IMAGES], 'readwrite');
    await tx.objectStore(STORE_TRANSACTIONS).clear();
    await tx.objectStore(STORE_IMAGES).clear();
    await tx.done;
  },

  getTransactionImage: async (id) => {
    if (!id) return null;
    const db = await getDb();
    return (await db.get(STORE_IMAGES, id)) || null;
  },

  saveTransactionImage: async (id, dataUrl) => {
    if (!id || !dataUrl) return;
    const db = await getDb();
    await db.put(STORE_IMAGES, dataUrl, id);
  },

  deleteTransactionImage: async (id) => {
    if (!id) return;
    const db = await getDb();
    await db.delete(STORE_IMAGES, id);
  },

  getSettings: async () => {
    const db = await getDb();
    const stored = await db.get(STORE_SETTINGS, SETTINGS_KEY);
    const merged = { ...DEFAULT_SETTINGS, ...(stored || {}) };
    // Upgrade legacy 'auto' OCR strategy to 'paddle'
    if (merged.ocrProvider === 'auto') {
      merged.ocrProvider = 'paddle';
    }
    return merged;
  },

  saveSettings: async (partialOrFull) => {
    const db = await getDb();
    const current = (await db.get(STORE_SETTINGS, SETTINGS_KEY)) || {};
    const merged = { ...DEFAULT_SETTINGS, ...current, ...partialOrFull };
    await db.put(STORE_SETTINGS, merged, SETTINGS_KEY);
    if (merged.theme) {
      mirrorTheme(merged.theme);
    }
    return merged;
  },

  saveCache: async (data) => {
    const db = await getDb();
    await db.put(
      STORE_CACHE,
      {
        categories: Array.isArray(data?.categories) ? data.categories : [],
        payees: Array.isArray(data?.payees) ? data.payees : [],
        payeeDefaults: data?.payeeDefaults || {},
        tags: Array.isArray(data?.tags) ? data.tags : [],
        usedPaymentModes: Array.isArray(data?.usedPaymentModes) ? data.usedPaymentModes : [],
      },
      IMPORT_CACHE_KEY
    );
  },

  getCache: async () => {
    const db = await getDb();
    const data = await db.get(STORE_CACHE, IMPORT_CACHE_KEY);
    if (!data) {
      return {
        categories: [...DEFAULT_CATEGORIES],
        payees: [],
        payeeDefaults: {},
        tags: [],
        usedPaymentModes: [],
      };
    }
    return {
      categories: Array.isArray(data.categories) && data.categories.length > 0 ? data.categories : [...DEFAULT_CATEGORIES],
      payees: Array.isArray(data.payees) ? data.payees : [],
      payeeDefaults: data.payeeDefaults || {},
      tags: Array.isArray(data.tags) ? data.tags : [],
      usedPaymentModes: Array.isArray(data.usedPaymentModes) ? data.usedPaymentModes : [],
    };
  },

  getSyncMeta: async () => {
    const db = await getDb();
    return (await db.get(STORE_CACHE, SYNC_META_KEY)) || { lastSync: null, fileDate: null };
  },

  saveSyncMeta: async (meta) => {
    const db = await getDb();
    await db.put(
      STORE_CACHE,
      {
        lastSync: meta?.lastSync || null,
        fileDate: meta?.fileDate ?? null,
      },
      SYNC_META_KEY
    );
  },

  getPayeeMemory: async (payee) => {
    const key = normalizePayeeKey(payee);
    if (!key) return null;
    const db = await getDb();
    return (await db.get(STORE_PAYEE_MEMORY, key)) || null;
  },

  getAllPayeeMemory: async () => {
    const db = await getDb();
    return db.getAll(STORE_PAYEE_MEMORY);
  },

  savePayeeMemory: async (payee, { category, mode } = {}) => {
    const key = normalizePayeeKey(payee);
    if (!key) return;
    const db = await getDb();
    const existing = (await db.get(STORE_PAYEE_MEMORY, key)) || {};
    const record = {
      payee: payee.trim(),
      category: category !== undefined ? category : existing.category || '',
      mode: mode !== undefined ? Number(mode) : existing.mode ?? 0,
      updatedAt: new Date().toISOString(),
    };
    await db.put(STORE_PAYEE_MEMORY, record, key);
  },

  getSharedImage: async () => {
    const db = await getDb();
    return db.get(STORE_CACHE, SHARED_IMAGE_KEY);
  },

  clearSharedImage: async () => {
    const db = await getDb();
    await db.delete(STORE_CACHE, SHARED_IMAGE_KEY);
  },

  clearAll: async () => {
    const db = await getDb();
    const tx = db.transaction(
      [STORE_TRANSACTIONS, STORE_IMAGES, STORE_SETTINGS, STORE_CACHE, STORE_PAYEE_MEMORY],
      'readwrite'
    );
    await tx.objectStore(STORE_TRANSACTIONS).clear();
    await tx.objectStore(STORE_IMAGES).clear();
    await tx.objectStore(STORE_SETTINGS).clear();
    await tx.objectStore(STORE_CACHE).clear();
    await tx.objectStore(STORE_PAYEE_MEMORY).clear();
    await tx.done;

    if (typeof localStorage !== 'undefined') {
      for (const key of LEGACY_KEYS) {
        localStorage.removeItem(key);
      }
      localStorage.setItem('hb_theme', 'system');
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('hb_theme_changed'));
    }
  },
};
