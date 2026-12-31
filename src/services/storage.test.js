import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { storageService, resetDbForTests, formatBytes, measureResponseBytes } from './storage.js';
import { DEFAULT_CATEGORIES } from '../data/defaults.js';

describe('storageService (IndexedDB v2)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await resetDbForTests();
    await new Promise((resolve, reject) => {
      const req = indexedDB.deleteDatabase('hb_go_db');
      req.onsuccess = resolve;
      req.onerror = reject;
      req.onblocked = resolve;
    });
  });

  it('seeds DEFAULT_CATEGORIES and migrates legacy localStorage keys idempotently', async () => {
    localStorage.setItem('hb_theme', 'dark');
    localStorage.setItem('hb_default_category', 'Food:Dining');
    localStorage.setItem('hb_date_format', 'MM/DD/YYYY');
    localStorage.setItem('hb_tags', JSON.stringify(['coffee', 'lunch']));
    localStorage.setItem('hb_has_onboarded', 'true');
    localStorage.setItem('hb_ai_config', JSON.stringify({ provider: 'gemini', apiKey: 'test-key', model: 'gemini-2.5-flash' }));
    localStorage.setItem('hb_last_sync', '2026-01-01T00:00:00.000Z');
    localStorage.setItem('hb_file_date', '1700000000000');

    const firstRun = await storageService.migrateFromLegacy();
    expect(firstRun).toBe(true);

    const secondRun = await storageService.migrateFromLegacy();
    expect(secondRun).toBe(false);

    const settings = await storageService.getSettings();
    expect(settings.theme).toBe('dark');
    expect(settings.defaultCategory).toBe('Food:Dining');
    expect(settings.dateFormat).toBe('MM/DD/YYYY');
    expect(settings.hasOnboarded).toBe(true);
    expect(settings.aiConfig.apiKey).toBe('test-key');

    const cache = await storageService.getCache();
    expect(cache.categories).toEqual(DEFAULT_CATEGORIES);
    expect(cache.tags).toEqual(['coffee', 'lunch']);

    const syncMeta = await storageService.getSyncMeta();
    expect(syncMeta.lastSync).toBe('2026-01-01T00:00:00.000Z');
    expect(syncMeta.fileDate).toBe(1700000000000);

    // Non-theme legacy keys cleaned up; hb_theme remains mirrored
    expect(localStorage.getItem('hb_theme')).toBe('dark');
    expect(localStorage.getItem('hb_ai_config')).toBeNull();
    expect(localStorage.getItem('hb_tags')).toBeNull();
  });

  it('stores receipt images separately and supports export marking & undo restore', async () => {
    const saved = await storageService.saveTransaction({
      date: '2026-05-01',
      payee: 'Cafe',
      amount: '-5.50',
      category: 'Food:Dining',
      mode: 1,
      hasImage: true,
      thumbnail: 'data:image/jpeg;base64,thumb',
      image: 'data:image/jpeg;base64,should-be-stripped',
    });

    // Inline full image stripped from transaction record
    const fetched = await storageService.getTransaction(saved.id);
    expect(fetched.image).toBeUndefined();
    expect(fetched.thumbnail).toBe('data:image/jpeg;base64,thumb');

    await storageService.saveTransactionImage(saved.id, 'data:image/jpeg;base64,full');
    expect(await storageService.getTransactionImage(saved.id)).toBe('data:image/jpeg;base64,full');

    await storageService.markTransactionsExported([saved.id]);
    const exportedTx = await storageService.getTransaction(saved.id);
    expect(exportedTx.exported).toBe(true);
    expect(exportedTx.exportedAt).toBeTruthy();

    await storageService.deleteTransaction(saved.id);
    expect(await storageService.getTransaction(saved.id)).toBeUndefined();
    expect(await storageService.getTransactionImage(saved.id)).toBeNull();

    await storageService.restoreTransactions([{ transaction: exportedTx, image: 'data:image/jpeg;base64,full' }]);
    expect(await storageService.getTransaction(saved.id)).toBeTruthy();
    expect(await storageService.getTransactionImage(saved.id)).toBe('data:image/jpeg;base64,full');
  });

  it('stores and retrieves normalized payee memory', async () => {
    await storageService.savePayeeMemory('  Starbucks  ', { category: 'Food:Dining', mode: 8 });
    const mem = await storageService.getPayeeMemory('starbucks');
    expect(mem.category).toBe('Food:Dining');
    expect(mem.mode).toBe(8);
    const all = await storageService.getAllPayeeMemory();
    expect(all).toHaveLength(1);
    expect(all[0].payee).toBe('Starbucks');
  });

  it('persists visiblePaymentModes, usedPaymentModes, and upgrades legacy auto ocrProvider to paddle', async () => {
    await storageService.saveSettings({ ocrProvider: 'auto', visiblePaymentModes: [12, 1, 3] });
    const loaded = await storageService.getSettings();
    expect(loaded.ocrProvider).toBe('paddle');
    expect(loaded.visiblePaymentModes).toEqual([12, 1, 3]);

    await storageService.saveCache({
      categories: ['Food'],
      payees: ['Springleaf'],
      payeeDefaults: { springleaf: { category: 'Food', mode: 12 } },
      tags: ['lunch'],
      usedPaymentModes: [12, 1],
    });
    const cache = await storageService.getCache();
    expect(cache.usedPaymentModes).toEqual([12, 1]);
  });

  it('formats byte sizes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(-10)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatBytes(2.5 * 1024 * 1024 * 1024)).toBe('2.50 GB');
  });

  it('computes storage breakdown and purges only exported receipt images', async () => {
    const exportedTx = await storageService.saveTransaction({
      date: '2026-05-01',
      payee: 'Cafe Exported',
      amount: '-7.50',
      category: 'Food:Dining',
      mode: 12,
      exported: true,
      hasImage: true,
      thumbnail: 'data:image/jpeg;base64,expthumb',
    });
    await storageService.saveTransactionImage(exportedTx.id, 'data:image/jpeg;base64,exportfullimage12345');

    const pendingTx = await storageService.saveTransaction({
      date: '2026-05-02',
      payee: 'Cafe Pending',
      amount: '-4.20',
      category: 'Food:Dining',
      mode: 3,
      exported: false,
      hasImage: true,
      thumbnail: 'data:image/jpeg;base64,penthumb',
    });
    await storageService.saveTransactionImage(pendingTx.id, 'data:image/jpeg;base64,pendingfullimage12345');

    const before = await storageService.getStorageBreakdown();
    expect(before.transactionCount).toBe(2);
    expect(before.imageCount).toBe(2);
    expect(before.exportedImageCount).toBe(1);
    expect(before.appDataBytes).toBeGreaterThan(0);
    expect(before.imagesBytes).toBeGreaterThan(0);
    expect(before.totalMeasuredBytes).toBe(
      before.appDataBytes + before.imagesBytes + before.ocrTotalBytes + before.appShellBytes
    );

    const purged = await storageService.purgeExportedReceiptImages();
    expect(purged.count).toBe(1);
    expect(purged.freedBytes).toBeGreaterThan(0);

    // Exported transaction keeps its text fields, loses image & thumbnail
    const expAfter = await storageService.getTransaction(exportedTx.id);
    expect(expAfter.payee).toBe('Cafe Exported');
    expect(expAfter.amount).toBe('-7.50');
    expect(expAfter.hasImage).toBe(false);
    expect(expAfter.thumbnail).toBeNull();
    expect(await storageService.getTransactionImage(exportedTx.id)).toBeNull();

    // Pending transaction keeps its image intact
    const penAfter = await storageService.getTransaction(pendingTx.id);
    expect(penAfter.hasImage).toBe(true);
    expect(penAfter.thumbnail).toBe('data:image/jpeg;base64,penthumb');
    expect(await storageService.getTransactionImage(pendingTx.id)).toBe('data:image/jpeg;base64,pendingfullimage12345');

    const after = await storageService.getStorageBreakdown();
    expect(after.imageCount).toBe(1);
    expect(after.exportedImageCount).toBe(0);
    expect(after.imagesBytes).toBeLessThan(before.imagesBytes);
  });

  it('measures decoded response bytes over stale compressed content-length headers', async () => {
    const decodedBody = 'x'.repeat(2048);
    const compressedHeaderRes = new Response(decodedBody, {
      headers: { 'content-length': '512' },
    });
    expect(await measureResponseBytes(compressedHeaderRes)).toBe(2048);

    const opaqueFallbackRes = {
      headers: new Headers({ 'content-length': '4096' }),
      clone() {
        return {
          blob: async () => new Blob([]),
          arrayBuffer: async () => {
            throw new Error('opaque response');
          },
        };
      },
    };
    expect(await measureResponseBytes(opaqueFallbackRes)).toBe(4096);
  });

  it('clears all stores and resets theme on clearAll', async () => {
    await storageService.saveSettings({ theme: 'dark', defaultTag: 'custom' });
    await storageService.saveTransaction({ date: '2026-05-01', payee: 'A', amount: '-1' });
    await storageService.savePayeeMemory('A', { category: 'Food', mode: 3 });

    await storageService.clearAll();
    expect(await storageService.getTransactions()).toEqual([]);
    expect(await storageService.getPayeeMemory('A')).toBeNull();
    expect((await storageService.getSettings()).defaultTag).toBe('mobile-import');
    expect(localStorage.getItem('hb_theme')).toBe('system');
  });
});
