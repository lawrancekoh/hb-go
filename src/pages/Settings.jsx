import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { storageService, DEFAULT_SETTINGS, formatBytes } from '../services/storage';
import { xhbParser } from '../services/xhbParser';
import { llmService } from '../services/llm';
import { ocrService } from '../services/ocr';
import {
  HOMEBANK_PAYMENT_MODES,
  DEFAULT_VISIBLE_PAYMENT_MODES,
  resolveVisiblePaymentModes,
} from '../data/paymentModes';
import {
  Trash2,
  Database,
  Tag,
  Save,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Coffee,
  Github,
  Scan,
  Download,
  ChevronUp,
  ChevronDown,
  RotateCcw,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  ImageOff,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Label } from '../components/ui/Label';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '../components/ui/Card';
import Combobox from '../components/ui/Combobox';
import ConfirmModal from '../components/ui/ConfirmModal';
import { useToast } from '../components/ui/ToastContext';
import { cn } from '../lib/utils';

const CURRENCY_PRESETS = ['$', 'S$', '€', '£', '¥', 'RM', 'A$'];

const DEFAULT_AI_CONFIG = {
  provider: 'openai',
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: '',
  models: [],
};

function Settings() {
  const [searchParams] = useSearchParams();
  const sectionParam = searchParams.get('section');
  const { showToast } = useToast();

  const [settings, setSettings] = useState({ ...DEFAULT_SETTINGS });
  const [cache, setCache] = useState({
    categories: [],
    payees: [],
    payeeDefaults: {},
    tags: [],
    usedPaymentModes: [],
  });
  const [syncMeta, setSyncMeta] = useState({ lastSync: null, fileDate: null });
  const [importStatus, setImportStatus] = useState({ type: '', message: '' });
  const [aiConfig, setAiConfig] = useState({ ...DEFAULT_AI_CONFIG });
  const [aiStatus, setAiStatus] = useState({ type: '', message: '' });
  const [confirmAction, setConfirmAction] = useState(null);
  const [ocrCacheStatus, setOcrCacheStatus] = useState({ cached: false, sizeBytes: 0 });
  const [ocrDownloadState, setOcrDownloadState] = useState({ active: false, status: '', progress: 0 });
  const [showModeManager, setShowModeManager] = useState(false);
  const [storageStats, setStorageStats] = useState(null);
  const [isRefreshingStorage, setIsRefreshingStorage] = useState(false);

  const aiSectionRef = useRef(null);
  const ocrSectionRef = useRef(null);
  const importSectionRef = useRef(null);
  const defaultsSectionRef = useRef(null);
  const storageSectionRef = useRef(null);

  const refreshStorageStats = useCallback(async () => {
    setIsRefreshingStorage(true);
    try {
      const [breakdown, cacheStatus] = await Promise.all([
        storageService.getStorageBreakdown(),
        ocrService.getPaddleModelCacheStatus().catch(() => ({ cached: false, sizeBytes: 0 })),
      ]);
      setStorageStats(breakdown);
      setOcrCacheStatus(cacheStatus);
    } finally {
      setIsRefreshingStorage(false);
    }
  }, []);

  useEffect(() => {
    const loadSettings = async () => {
      await storageService.migrateFromLegacy();
      const [storedSettings, storedCache, storedSync, cacheStatus, breakdown] = await Promise.all([
        storageService.getSettings(),
        storageService.getCache(),
        storageService.getSyncMeta(),
        ocrService.getPaddleModelCacheStatus().catch(() => ({ cached: false, sizeBytes: 0 })),
        storageService.getStorageBreakdown().catch(() => null),
      ]);

      setSettings(storedSettings);
      setCache(storedCache);
      setSyncMeta(storedSync);
      setOcrCacheStatus(cacheStatus);
      setStorageStats(breakdown);

      if (storedSettings.aiConfig) {
        setAiConfig({ ...DEFAULT_AI_CONFIG, ...storedSettings.aiConfig });
      }
    };
    loadSettings();
  }, []);

  // Scroll to section when deep-linked from Help
  useEffect(() => {
    const refMap = {
      ai: aiSectionRef,
      ocr: ocrSectionRef,
      import: importSectionRef,
      defaults: defaultsSectionRef,
      storage: storageSectionRef,
    };
    const targetRef = refMap[sectionParam];
    if (targetRef?.current) {
      setTimeout(() => {
        targetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    }
  }, [sectionParam]);

  const handleFileImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = null;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsedData = xhbParser.parse(event.target.result);
        const now = new Date().toISOString();
        const nextSync = { lastSync: now, fileDate: file.lastModified || null };
        await Promise.all([
          storageService.saveCache(parsedData),
          storageService.saveSyncMeta(nextSync),
        ]);
        setCache(parsedData);
        setSyncMeta(nextSync);
        const defaultCount = Object.keys(parsedData.payeeDefaults || {}).length;
        const modeCount = parsedData.usedPaymentModes?.length || 0;
        const msg = `Loaded ${parsedData.categories.length} categories, ${parsedData.payees.length} payees (${defaultCount} with defaults), ${parsedData.tags.length} tags${modeCount > 0 ? `, and ${modeCount} payment modes` : ''}.`;
        setImportStatus({ type: 'success', message: msg });
        showToast({ message: 'HomeBank file imported!', type: 'success' });
        refreshStorageStats();
      } catch (error) {
        console.error(error);
        setImportStatus({
          type: 'error',
          message: error.message || 'Error parsing file. Please select a valid .xhb file.',
        });
      }
    };
    reader.readAsText(file);
  };

  const handleClearDataConfirmed = async () => {
    setConfirmAction(null);
    await storageService.clearAll();
    const freshCache = await storageService.getCache();
    setSettings({ ...DEFAULT_SETTINGS });
    setCache(freshCache);
    setSyncMeta({ lastSync: null, fileDate: null });
    setAiConfig({ ...DEFAULT_AI_CONFIG });
    setImportStatus({ type: '', message: '' });
    setAiStatus({ type: '', message: '' });
    await refreshStorageStats();
    showToast({ message: 'All local data cleared.', type: 'info' });
  };

  const handleOpenClearAllModal = () => {
    setConfirmAction({
      title: 'Clear all local data?',
      description:
        'This will permanently delete all transactions, receipt images, settings, AI keys, payee memory, and imported HomeBank data from this device.',
      confirmLabel: 'Clear All Data',
      variant: 'destructive',
      onConfirm: handleClearDataConfirmed,
    });
  };

  const handleOpenPurgeImagesModal = () => {
    if (!storageStats?.exportedImageCount) return;
    setConfirmAction({
      title: 'Purge exported receipt images?',
      description: `Delete saved photos and thumbnails from ${storageStats.exportedImageCount} already-exported transaction${storageStats.exportedImageCount === 1 ? '' : 's'}? All transaction text fields will be kept.`,
      confirmLabel: 'Purge Images',
      variant: 'destructive',
      onConfirm: async () => {
        setConfirmAction(null);
        const { count, freedBytes } = await storageService.purgeExportedReceiptImages();
        await refreshStorageStats();
        showToast({
          message: `Purged ${count} exported image${count === 1 ? '' : 's'} (${formatBytes(freedBytes)} freed).`,
          type: 'success',
        });
      },
    });
  };

  const handleOpenClearOcrRuntimeModal = () => {
    if (!storageStats?.ocrTotalBytes) return;
    setConfirmAction({
      title: 'Clear OCR & runtime cache?',
      description: `Remove ${formatBytes(storageStats.ocrTotalBytes)} of cached PaddleOCR models and ONNX WASM runtime files? They will re-download on demand if you use Local OCR again.`,
      confirmLabel: 'Clear Cache',
      variant: 'destructive',
      onConfirm: async () => {
        setConfirmAction(null);
        await ocrService.clearPaddleModelCache({ includeRuntime: true });
        await refreshStorageStats();
        showToast({ message: 'OCR models and runtime cache cleared.', type: 'info' });
      },
    });
  };

  const handleEnablePersistentStorage = async () => {
    const result = await storageService.requestPersistentStorage();
    await refreshStorageStats();
    if (result.persisted) {
      showToast({ message: 'Persistent storage protection enabled!', type: 'success' });
    } else if (!result.supported) {
      showToast({ message: 'Persistent storage is not supported by this browser.', type: 'info' });
    } else {
      showToast({
        message: 'Browser did not grant persistent storage (try installing as a PWA first).',
        type: 'info',
      });
    }
  };

  const updateSetting = async (name, value) => {
    const normalizedValue = name === 'defaultPaymentMode' ? Number(value) : value;
    const updated = await storageService.saveSettings({ [name]: normalizedValue });
    setSettings(updated);

    if (name === 'theme') {
      window.dispatchEvent(new Event('hb_theme_changed'));
    }
  };

  const handleSettingChange = (e) => {
    updateSetting(e.target.name, e.target.value);
  };

  const handleAiConfigChange = (e) => {
    const { name, value } = e.target;
    setAiConfig((prev) => ({
      ...prev,
      [name]: value,
      baseUrl:
        name === 'provider' && value === 'openai'
          ? 'https://api.openai.com/v1'
          : name === 'provider' && value === 'gemini'
            ? ''
            : prev.baseUrl,
      ...(name === 'provider' ? { models: [], model: '' } : {}),
    }));
  };

  const verifyAiKey = async () => {
    setAiStatus({ type: 'loading', message: 'Verifying...' });
    try {
      const models = await llmService.verifyAndFetchModels(
        aiConfig.provider,
        aiConfig.apiKey,
        aiConfig.baseUrl
      );

      setAiConfig((prev) => ({
        ...prev,
        models,
        model: models.includes(prev.model) ? prev.model : models[0] || '',
      }));
      setAiStatus({ type: 'success', message: `Verified! Loaded ${models.length} models.` });
    } catch (err) {
      console.error(err);
      setAiStatus({ type: 'error', message: err.message });
    }
  };

  const saveAiConfig = async () => {
    await storageService.saveSettings({ aiConfig });
    setAiStatus({ type: 'success', message: 'Configuration saved!' });
    showToast({ message: 'AI configuration saved.', type: 'success' });
    setTimeout(() => setAiStatus({ type: '', message: '' }), 3000);
  };

  const clearAiConfig = async () => {
    await storageService.saveSettings({ aiConfig: null });
    setAiConfig({ ...DEFAULT_AI_CONFIG });
    setAiStatus({ type: '', message: '' });
    showToast({ message: 'AI key removed.', type: 'info' });
  };

  const handleDownloadOcrModels = async () => {
    setOcrDownloadState({ active: true, status: 'Starting download...', progress: 0 });
    try {
      const status = await ocrService.preloadPaddleModels((m) => {
        setOcrDownloadState({ active: true, status: m.status, progress: m.progress || 0 });
      });
      setOcrCacheStatus(status);
      await refreshStorageStats();
      showToast({ message: 'PaddleOCR models cached for offline use!', type: 'success' });
    } catch (err) {
      console.error(err);
      showToast({ message: `Model download failed: ${err.message}`, type: 'error' });
    } finally {
      setOcrDownloadState({ active: false, status: '', progress: 0 });
    }
  };

  const handleClearOcrCache = async () => {
    await ocrService.clearPaddleModelCache({ includeRuntime: true });
    await refreshStorageStats();
    showToast({ message: 'Offline OCR model and runtime cache cleared.', type: 'info' });
  };

  const visibleModes = resolveVisiblePaymentModes({
    visiblePaymentModes: settings.visiblePaymentModes,
    usedPaymentModes: cache.usedPaymentModes,
    currentMode: settings.defaultPaymentMode,
  });

  const activeNonZeroModeIds = visibleModes.filter((m) => m.value !== 0).map((m) => m.value);

  const handleTogglePaymentMode = async (modeValue) => {
    const current = [...activeNonZeroModeIds];
    const idx = current.indexOf(modeValue);
    if (idx >= 0) {
      current.splice(idx, 1);
    } else {
      current.push(modeValue);
    }
    await updateSetting('visiblePaymentModes', current);
  };

  const handleMovePaymentMode = async (modeValue, direction) => {
    const current = [...activeNonZeroModeIds];
    const idx = current.indexOf(modeValue);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= current.length) return;
    [current[idx], current[targetIdx]] = [current[targetIdx], current[idx]];
    await updateSetting('visiblePaymentModes', current);
  };

  const handleUseXhbModes = async () => {
    await updateSetting('visiblePaymentModes', null);
    showToast({ message: 'Synced visible payment modes to your .xhb file.', type: 'success' });
  };

  const handleResetAllModes = async () => {
    await updateSetting('visiblePaymentModes', [...DEFAULT_VISIBLE_PAYMENT_MODES]);
    showToast({ message: 'Reset payment modes to standard defaults.', type: 'info' });
  };

  const manageableModes = HOMEBANK_PAYMENT_MODES.filter((m) => m.value !== 0);
  const orderedManageableModes = [
    ...activeNonZeroModeIds
      .map((id) => manageableModes.find((m) => m.value === id))
      .filter(Boolean),
    ...manageableModes.filter((m) => !activeNonZeroModeIds.includes(m.value)),
  ];

  const payeeDefaultCount = Object.keys(cache.payeeDefaults || {}).length;

  return (
    <div className="flex flex-col gap-6 max-w-2xl mx-auto pb-20">
      <ConfirmModal
        isOpen={Boolean(confirmAction)}
        title={confirmAction?.title}
        description={confirmAction?.description}
        confirmLabel={confirmAction?.confirmLabel}
        variant={confirmAction?.variant}
        onConfirm={confirmAction?.onConfirm}
        onCancel={() => setConfirmAction(null)}
      />

      <div className="flex items-center gap-2 mb-2">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Settings</h1>
      </div>

      {/* AI Configuration */}
      <div
        ref={aiSectionRef}
        className={cn(
          'rounded-lg scroll-mt-20 transition-shadow',
          sectionParam === 'ai' && 'ring-2 ring-emerald-500 ring-offset-2 dark:ring-offset-slate-900'
        )}
      >
        <Card className="border-brand-100 bg-brand-50/30 dark:bg-brand-950/20 dark:border-brand-900">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-brand-900 dark:text-brand-300">
              <Sparkles className="h-5 w-5 text-brand-600 dark:text-brand-400" />
              AI Configuration (BYOK)
            </CardTitle>
            <CardDescription className="dark:text-brand-200/70">
              Connect your own API key for taxonomy-aware receipt scanning. Stored locally in IndexedDB.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="dark:text-slate-200">Provider</Label>
              <select
                name="provider"
                value={aiConfig.provider}
                onChange={handleAiConfigChange}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-100"
              >
                <option value="gemini">Google Gemini (Free Tier Available)</option>
                <option value="openai">OpenAI</option>
                <option value="custom">Custom (OpenAI Compatible)</option>
              </select>
            </div>

            {aiConfig.provider === 'custom' && (
              <div className="space-y-2">
                <Label className="dark:text-slate-200">Base URL</Label>
                <Input
                  type="text"
                  name="baseUrl"
                  value={aiConfig.baseUrl}
                  onChange={handleAiConfigChange}
                  placeholder="https://api.example.com/v1"
                  className="dark:text-slate-100"
                />
              </div>
            )}

            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <Label className="dark:text-slate-200">API Key</Label>
                <Link to="/help?tab=ai" className="text-xs text-blue-600 dark:text-blue-400 hover:underline">
                  Guide: Get a Key
                </Link>
              </div>
              <div className="flex gap-2">
                <Input
                  type="password"
                  name="apiKey"
                  value={aiConfig.apiKey}
                  onChange={handleAiConfigChange}
                  placeholder={aiConfig.provider === 'gemini' ? 'AIza...' : 'sk-...'}
                  className="flex-1 dark:text-slate-100"
                />
                <Button
                  onClick={verifyAiKey}
                  disabled={!aiConfig.apiKey || aiStatus.type === 'loading'}
                  variant="outline"
                >
                  {aiStatus.type === 'loading' ? 'Verifying...' : 'Verify Key'}
                </Button>
              </div>
              {aiStatus.message && (
                <div
                  className={cn(
                    'flex items-center gap-2 text-sm mt-1',
                    aiStatus.type === 'error'
                      ? 'text-red-600 dark:text-red-400'
                      : aiStatus.type === 'success'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-600 dark:text-slate-400'
                  )}
                >
                  {aiStatus.type === 'error' && <AlertCircle className="h-4 w-4 shrink-0" />}
                  {aiStatus.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                  <span>{aiStatus.message}</span>
                </div>
              )}
            </div>

            {aiConfig.models.length > 0 && (
              <div className="space-y-2">
                <Label className="dark:text-slate-200">Model</Label>
                <select
                  name="model"
                  value={aiConfig.model}
                  onChange={handleAiConfigChange}
                  className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-100"
                >
                  {aiConfig.models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                {aiConfig.provider !== 'custom' && (
                  <div className="bg-blue-50 text-blue-800 p-3 rounded-md text-xs space-y-1 border border-blue-100 mt-2 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-900">
                    <p>
                      Choose a <strong>Vision (Multi-modal)</strong> model to scan receipt images.
                    </p>
                    <p>
                      Recommended for speed & cost: <code>gemini-2.5-flash-lite</code>,{' '}
                      <code>gemini-2.5-flash</code>, or <code>gpt-4o-mini</code>.
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <Button
                onClick={saveAiConfig}
                className="flex-1 gap-2 bg-brand-600 hover:bg-brand-700 text-white dark:bg-brand-700 dark:hover:bg-brand-600"
              >
                <Save className="h-4 w-4" /> Save AI Configuration
              </Button>
              {aiConfig.apiKey && (
                <Button variant="outline" onClick={clearAiConfig} title="Remove AI key">
                  Remove
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Local OCR Engine Section */}
      <div
        ref={ocrSectionRef}
        className={cn(
          'rounded-lg scroll-mt-20 transition-shadow',
          sectionParam === 'ocr' && 'ring-2 ring-emerald-500 ring-offset-2 dark:ring-offset-slate-900'
        )}
      >
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 dark:text-slate-100">
              <Scan className="h-5 w-5 text-brand-600 dark:text-brand-400" />
              Local OCR Engine
            </CardTitle>
            <CardDescription className="dark:text-slate-400">
              Used when no AI key is configured or when tapping Local OCR offline.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="dark:text-slate-200">Preferred Engine</Label>
              <select
                name="ocrProvider"
                value={settings.ocrProvider || 'paddle'}
                onChange={handleSettingChange}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-100"
              >
                <option value="paddle">PaddleOCR (Recommended — High Accuracy ONNX)</option>
                <option value="tesseract">Tesseract.js (Lightweight Fallback)</option>
                <option value="system">System Live Text (Experimental, auto-fallback)</option>
              </select>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                PaddleOCR runs PP-OCRv5 locally via WebGPU/WASM with row-aware total detection, and automatically fails over to Tesseract if unavailable.
              </p>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-100 dark:bg-slate-900/60 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Offline PaddleOCR Models (English)
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {ocrCacheStatus.cached
                      ? `Cached offline (${(ocrCacheStatus.sizeBytes / (1024 * 1024)).toFixed(1)} MB)`
                      : 'Not downloaded yet (~12 MB fetched on first scan or via button)'}
                  </p>
                </div>
                <div className="flex gap-2">
                  {!ocrCacheStatus.cached ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={ocrDownloadState.active}
                      onClick={handleDownloadOcrModels}
                      className="gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {ocrDownloadState.active ? 'Downloading...' : 'Download for Offline'}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleClearOcrCache}
                      className="gap-1.5 text-slate-600 dark:text-slate-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Clear Cache
                    </Button>
                  )}
                </div>
              </div>

              {ocrDownloadState.active && (
                <div className="space-y-1">
                  <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-200"
                      style={{ width: `${Math.round((ocrDownloadState.progress || 0) * 100)}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{ocrDownloadState.status}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Data Import Section */}
      <div
        ref={importSectionRef}
        className={cn(
          'rounded-lg scroll-mt-20 transition-shadow',
          sectionParam === 'import' && 'ring-2 ring-emerald-500 ring-offset-2 dark:ring-offset-slate-900'
        )}
      >
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 dark:text-slate-100">
              <Database className="h-5 w-5 text-brand-600 dark:text-brand-400" />
              HomeBank Data Import
            </CardTitle>
            <CardDescription className="dark:text-slate-400">
              Import your HomeBank (.xhb) file to sync categories, payees (with default category/mode), and tags.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-2">
              <Label className="dark:text-slate-200">Select .xhb File</Label>
              <Input
                type="file"
                accept=".xhb"
                onChange={handleFileImport}
                className="cursor-pointer file:text-brand-600 file:font-semibold dark:text-slate-100 dark:file:text-brand-400"
              />
              {importStatus.message && (
                <p
                  className={cn(
                    'text-sm',
                    importStatus.type === 'error'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  )}
                >
                  {importStatus.message}
                </p>
              )}
              <div className="flex items-start gap-2 rounded-md bg-emerald-50/60 border border-emerald-100 p-2.5 text-xs text-slate-600 dark:bg-emerald-950/20 dark:border-emerald-900/50 dark:text-slate-300">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <p>
                  Your <code>.xhb</code> file is parsed locally in memory and immediately discarded—only
                  categories, payees (with defaults), tags, and used payment modes are cached. Your
                  accounts, balances, and transaction history are never stored or uploaded.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 bg-slate-50 p-4 rounded-lg border border-slate-100 dark:bg-slate-800 dark:border-slate-700">
              <div className="text-center">
                <p className="text-2xl font-bold text-slate-700 dark:text-slate-100">
                  {cache.categories?.length || 0}
                </p>
                <p className="text-xs text-slate-500 uppercase font-medium dark:text-slate-400">
                  Categories
                </p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-slate-700 dark:text-slate-100">
                  {cache.payees?.length || 0}
                </p>
                <p className="text-xs text-slate-500 uppercase font-medium dark:text-slate-400">
                  Payees
                </p>
                {payeeDefaultCount > 0 && (
                  <p className="text-[10px] text-slate-400 dark:text-slate-500">
                    {payeeDefaultCount} w/ defaults
                  </p>
                )}
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-emerald-500 dark:text-emerald-400">
                  {cache.tags?.length || 0}
                </p>
                <p className="text-xs text-slate-500 uppercase font-medium dark:text-slate-400">
                  Tags
                </p>
              </div>
            </div>

            {(syncMeta.lastSync || syncMeta.fileDate) && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
                <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Synced:</span>
                  <span className="font-mono">
                    {syncMeta.lastSync ? new Date(syncMeta.lastSync).toLocaleString() : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>File Date:</span>
                  <span className="font-mono">
                    {syncMeta.fileDate ? new Date(Number(syncMeta.fileDate)).toLocaleString() : 'N/A'}
                  </span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Defaults Section */}
      <div
        ref={defaultsSectionRef}
        className={cn(
          'rounded-lg scroll-mt-20 transition-shadow',
          sectionParam === 'defaults' && 'ring-2 ring-emerald-500 ring-offset-2 dark:ring-offset-slate-900'
        )}
      >
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 dark:text-slate-100">
              <Tag className="h-5 w-5 text-brand-600 dark:text-brand-400" />
              App & Defaults
            </CardTitle>
            <CardDescription className="dark:text-slate-400">
              Configure appearance, currency, and default values for new transactions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="dark:text-slate-200">App Theme</Label>
              <select
                name="theme"
                value={settings.theme}
                onChange={handleSettingChange}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-100"
              >
                <option value="system">System Default</option>
                <option value="light">Light Mode</option>
                <option value="dark">Dark Mode</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label className="dark:text-slate-200">Currency Symbol</Label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {CURRENCY_PRESETS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => updateSetting('currencySymbol', sym)}
                    className={cn(
                      'px-2.5 py-1 rounded-md text-xs font-medium border transition-colors',
                      settings.currencySymbol === sym
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-950/60 dark:border-emerald-700 dark:text-emerald-300'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300'
                    )}
                  >
                    {sym}
                  </button>
                ))}
              </div>
              <Input
                type="text"
                name="currencySymbol"
                value={settings.currencySymbol}
                onChange={handleSettingChange}
                maxLength={5}
                placeholder="$"
                className="max-w-[120px] dark:text-slate-100"
              />
            </div>

            <div className="space-y-2">
              <Label className="dark:text-slate-200">Default Category</Label>
              <Combobox
                name="defaultCategory"
                value={settings.defaultCategory || ''}
                onChange={(val) => updateSetting('defaultCategory', val)}
                options={cache.categories || []}
                placeholder="Select default category"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Used for new transactions and as a fallback when scanning receipts.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="dark:text-slate-200">Default Payment Mode</Label>
                <button
                  type="button"
                  onClick={() => setShowModeManager((prev) => !prev)}
                  className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
                >
                  {showModeManager ? 'Hide Mode Manager' : 'Customize Modes'}
                </button>
              </div>
              <select
                name="defaultPaymentMode"
                value={settings.defaultPaymentMode ?? 0}
                onChange={handleSettingChange}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-100"
              >
                {visibleModes.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Includes HomeBank 5.8+ modes (like Mobile Phone).{' '}
                {settings.visiblePaymentModes === null && cache.usedPaymentModes?.length > 0
                  ? `Showing ${cache.usedPaymentModes.length} modes detected in your .xhb file.`
                  : 'Customize visibility and order to match your HomeBank preferences.'}
              </p>

              {showModeManager && (
                <div className="mt-2 p-3 rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Visible Modes & Order (None is always shown)
                    </span>
                    <div className="flex gap-1.5">
                      {cache.usedPaymentModes?.length > 0 && (
                        <Button size="sm" variant="outline" className="h-7 text-xs px-2" onClick={handleUseXhbModes}>
                          Use .xhb Detected
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" className="h-7 text-xs px-2 gap-1" onClick={handleResetAllModes}>
                        <RotateCcw className="h-3 w-3" /> Reset
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                    {orderedManageableModes.map((mode) => {
                      const isEnabled = activeNonZeroModeIds.includes(mode.value);
                      const enabledIndex = activeNonZeroModeIds.indexOf(mode.value);
                      const isInXhb = cache.usedPaymentModes?.includes(mode.value);
                      return (
                        <div
                          key={mode.value}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-white border border-slate-100 dark:bg-slate-950 dark:border-slate-800 text-xs"
                        >
                          <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={isEnabled}
                              onChange={() => handleTogglePaymentMode(mode.value)}
                              className="rounded accent-emerald-600"
                            />
                            <span className={cn('truncate', !isEnabled && 'text-slate-400 line-through')}>
                              {mode.label}
                            </span>
                            {isInXhb && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                .xhb
                              </span>
                            )}
                            {mode.csvUnsupported && (
                              <span className="text-[10px] text-amber-600 dark:text-amber-400">
                                (imports as Transfer)
                              </span>
                            )}
                          </label>
                          {isEnabled && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={enabledIndex <= 0}
                                onClick={() => handleMovePaymentMode(mode.value, -1)}
                                className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 dark:hover:text-slate-200"
                                aria-label={`Move ${mode.label} up`}
                              >
                                <ChevronUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={enabledIndex >= activeNonZeroModeIds.length - 1}
                                onClick={() => handleMovePaymentMode(mode.value, 1)}
                                className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 dark:hover:text-slate-200"
                                aria-label={`Move ${mode.label} down`}
                              >
                                <ChevronDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label className="dark:text-slate-200">Default Tag</Label>
              <Input
                type="text"
                name="defaultTag"
                value={settings.defaultTag || ''}
                onChange={handleSettingChange}
                placeholder="e.g. mobile-import"
                className="dark:text-slate-100"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Automatically added to every new transaction for easy filtering in HomeBank.
              </p>
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-2 dark:text-slate-200">
                <Calendar className="h-4 w-4" />
                Receipt Date Format
              </Label>
              <select
                name="dateFormat"
                value={settings.dateFormat}
                onChange={handleSettingChange}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-100"
              >
                <option value="DD/MM/YYYY">DD/MM/YYYY (International/UK/SG)</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY (US)</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD (ISO)</option>
              </select>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Helps AI and local OCR interpret ambiguous dates (e.g. 10/01).
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Storage & Cache Section */}
      <div
        ref={storageSectionRef}
        className={cn(
          'rounded-lg scroll-mt-20 transition-shadow',
          sectionParam === 'storage' && 'ring-2 ring-emerald-500 ring-offset-2 dark:ring-offset-slate-900'
        )}
      >
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 dark:text-slate-100">
                  <HardDrive className="h-5 w-5 text-brand-600 dark:text-brand-400" />
                  Storage & Cache
                </CardTitle>
                <CardDescription className="mt-1.5 dark:text-slate-400">
                  Local space used by transactions, receipt photos, and offline caches.
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={refreshStorageStats}
                disabled={isRefreshingStorage}
                aria-label="Refresh storage stats"
                title="Refresh"
              >
                <RefreshCw className={cn('h-4 w-4', isRefreshingStorage && 'animate-spin')} />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {(() => {
              const total = storageStats?.totalMeasuredBytes || 0;
              const segPct = (val) => (total > 0 ? Math.max(0, (val / total) * 100) : 0);
              const formatShare = (bytes) => {
                if (total <= 0 || bytes <= 0) return '0%';
                const pct = (bytes / total) * 100;
                return pct < 1 ? '<1%' : `${Math.round(pct)}%`;
              };

              const quota = storageStats?.browserQuota || 0;
              const browserUsage = storageStats?.browserUsage ?? 0;
              const quotaUsage = Math.max(browserUsage, total);
              const quotaPct = quota > 0 ? (quotaUsage / quota) * 100 : 0;
              const quotaPctLabel =
                quotaPct === 0
                  ? '0%'
                  : quotaPct < 0.1
                    ? '<0.1%'
                    : quotaPct < 10
                      ? `${quotaPct.toFixed(1)}%`
                      : `${Math.round(quotaPct)}%`;
              const quotaBadgeClass =
                quotaPct >= 90
                  ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                  : quotaPct >= 70
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300';
              const showDomainOverheadNote = browserUsage - total > 5 * 1024 * 1024;

              const buckets = [
                {
                  label: 'Transactions & App Data',
                  sub: `${storageStats?.transactionCount ?? 0} transaction${(storageStats?.transactionCount ?? 0) === 1 ? '' : 's'}`,
                  bytes: storageStats?.appDataBytes || 0,
                  color: 'bg-emerald-500',
                  dot: 'bg-emerald-500',
                },
                {
                  label: 'Receipt Images',
                  sub: `${storageStats?.imageCount ?? 0} photo${(storageStats?.imageCount ?? 0) === 1 ? '' : 's'}${
                    (storageStats?.exportedImageCount ?? 0) > 0
                      ? ` (${storageStats.exportedImageCount} exported)`
                      : ''
                  }`,
                  bytes: storageStats?.imagesBytes || 0,
                  color: 'bg-blue-500',
                  dot: 'bg-blue-500',
                },
                {
                  label: 'Offline OCR & Runtime Cache',
                  sub: `Models ${formatBytes(storageStats?.ocrModelsBytes || 0)} • Runtime ${formatBytes(
                    storageStats?.ocrRuntimeBytes || 0
                  )}`,
                  bytes: storageStats?.ocrTotalBytes || 0,
                  color: 'bg-amber-500',
                  dot: 'bg-amber-500',
                },
                {
                  label: 'App Shell Cache',
                  sub: 'PWA offline files',
                  bytes: storageStats?.appShellBytes || 0,
                  color: 'bg-slate-400 dark:bg-slate-500',
                  dot: 'bg-slate-400 dark:bg-slate-500',
                },
              ];

              return (
                <>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                          {formatBytes(total)}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          used by HB Go
                        </span>
                      </div>
                      {quota > 0 && (
                        <span
                          className={cn(
                            'text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap',
                            quotaBadgeClass
                          )}
                        >
                          {quotaPctLabel} of {formatBytes(quota)} quota
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Breakdown of HB Go storage
                      </p>
                      <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex gap-0.5">
                        {buckets.map(
                          (b) =>
                            b.bytes > 0 && (
                              <div
                                key={b.label}
                                className={cn('h-full transition-all duration-300', b.color)}
                                style={{ width: `${Math.max(segPct(b.bytes), 2)}%` }}
                                title={`${b.label}: ${formatBytes(b.bytes)} (${formatShare(b.bytes)})`}
                              />
                            )
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {buckets.map((b) => (
                      <div
                        key={b.label}
                        className="flex items-center justify-between gap-3 text-sm py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={cn('h-2.5 w-2.5 rounded-full shrink-0', b.dot)} />
                          <div className="min-w-0">
                            <p className="text-slate-800 dark:text-slate-200 font-medium truncate">
                              {b.label}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {b.sub}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                            {formatBytes(b.bytes)}
                          </p>
                          <p className="text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                            {formatShare(b.bytes)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {showDomainOverheadNote && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Browser reports {formatBytes(browserUsage)} total across this domain (includes
                      browser overhead or other apps on this host).
                    </p>
                  )}
                </>
              );
            })()}

            {/* Persistent Storage Status */}
            <div className="flex items-center justify-between gap-3 flex-wrap p-3 rounded-lg bg-slate-50 border border-slate-100 dark:bg-slate-900/60 dark:border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck
                  className={cn(
                    'h-4 w-4 shrink-0',
                    storageStats?.persisted
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-500'
                  )}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Persistent Storage
                    </span>
                    <span
                      className={cn(
                        'text-[10px] font-semibold px-1.5 py-0.5 rounded-full',
                        storageStats?.persisted
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                      )}
                    >
                      {storageStats?.persisted
                        ? 'Protected'
                        : storageStats?.persisted === false
                          ? 'Not Protected'
                          : 'Unavailable'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {storageStats?.persisted
                      ? 'Browser will avoid auto-evicting offline data when disk space is low.'
                      : 'Helps prevent mobile browsers from clearing offline data when storage is low.'}
                  </p>
                </div>
              </div>
              {storageStats?.persistSupported && !storageStats?.persisted && (
                <Button size="sm" variant="outline" onClick={handleEnablePersistentStorage}>
                  Enable Protection
                </Button>
              )}
            </div>

            {/* Targeted Cleanup Actions */}
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <Button
                variant="outline"
                size="sm"
                disabled={!storageStats?.exportedImageCount}
                onClick={handleOpenPurgeImagesModal}
                className="flex-1 gap-1.5"
              >
                <ImageOff className="h-3.5 w-3.5" />
                Purge Exported Images
                {(storageStats?.exportedImageCount ?? 0) > 0 && (
                  <span className="text-xs text-slate-500">
                    ({storageStats.exportedImageCount})
                  </span>
                )}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!storageStats?.ocrTotalBytes}
                onClick={handleOpenClearOcrRuntimeModal}
                className="flex-1 gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear OCR & Runtime Cache
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Danger Zone */}
      <Card className="border-red-100 dark:border-red-900/50">
        <CardHeader>
          <CardTitle className="text-red-600 dark:text-red-400 flex items-center gap-2">
            <Trash2 className="h-5 w-5" />
            Danger Zone
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
            Permanently delete all local transactions, receipt images, settings, payee memory, and cached data.
          </p>
          <Button variant="destructive" onClick={handleOpenClearAllModal} className="w-full sm:w-auto">
            Clear All Data
          </Button>
        </CardContent>
      </Card>

      {/* About Footer */}
      <footer className="mt-8 py-8 text-center space-y-4 border-t border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">HB Go</h3>
          <p className="text-xs text-slate-500">v{__APP_VERSION__} • Offline PWA</p>
        </div>

        <div className="text-xs text-slate-500">
          Unofficial companion to{' '}
          <a
            href="http://homebank.free.fr/"
            target="_blank"
            rel="noreferrer"
            className="text-blue-500 hover:underline"
          >
            HomeBank
          </a>
          .
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
          <p>
            Built with AI & heart by{' '}
            <span className="font-semibold text-slate-900 dark:text-white">Lawrance Koh</span>.
          </p>
          <p className="italic">"A HomeBank user since March 2025."</p>
        </div>

        <div className="flex justify-center gap-4 text-sm font-medium pt-2">
          <a
            href="https://www.linkedin.com/in/lawrancekoh"
            target="_blank"
            rel="noreferrer"
            className="text-blue-600 dark:text-blue-400 hover:underline"
          >
            LinkedIn
          </a>
          <span className="text-slate-300 dark:text-slate-600">|</span>
          <a
            href="https://paypal.me/lawrancekoh"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-amber-500 hover:underline"
          >
            <Coffee className="h-3 w-3" />
            Support
          </a>
          <span className="text-slate-300 dark:text-slate-600">|</span>
          <a
            href="https://github.com/lawrancekoh/hb-go"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 text-slate-600 dark:text-slate-400 hover:underline"
          >
            <Github className="h-3 w-3" />
            Source
          </a>
        </div>
      </footer>
    </div>
  );
}

export default Settings;
