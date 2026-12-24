import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { storageService, resetDbForTests } from './storage.js';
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
