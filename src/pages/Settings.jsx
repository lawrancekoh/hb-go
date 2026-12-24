import { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { storageService, DEFAULT_SETTINGS } from '../services/storage';
import { xhbParser } from '../services/xhbParser';
import { llmService } from '../services/llm';
import { HOMEBANK_PAYMENT_MODES } from '../data/paymentModes';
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
  const [cache, setCache] = useState({ categories: [], payees: [], payeeDefaults: {}, tags: [] });
  const [syncMeta, setSyncMeta] = useState({ lastSync: null, fileDate: null });
  const [importStatus, setImportStatus] = useState({ type: '', message: '' });
  const [aiConfig, setAiConfig] = useState({ ...DEFAULT_AI_CONFIG });
  const [aiStatus, setAiStatus] = useState({ type: '', message: '' });
  const [showClearModal, setShowClearModal] = useState(false);

  const aiSectionRef = useRef(null);
  const importSectionRef = useRef(null);
  const defaultsSectionRef = useRef(null);

  useEffect(() => {
    const loadSettings = async () => {
      await storageService.migrateFromLegacy();
      const [storedSettings, storedCache, storedSync] = await Promise.all([
        storageService.getSettings(),
        storageService.getCache(),
        storageService.getSyncMeta(),
      ]);

      setSettings(storedSettings);
      setCache(storedCache);
      setSyncMeta(storedSync);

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
      import: importSectionRef,
      defaults: defaultsSectionRef,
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
        const msg = `Loaded ${parsedData.categories.length} categories, ${parsedData.payees.length} payees (${defaultCount} with defaults), and ${parsedData.tags.length} tags.`;
        setImportStatus({ type: 'success', message: msg });
        showToast({ message: 'HomeBank file imported!', type: 'success' });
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
    setShowClearModal(false);
    await storageService.clearAll();
    const freshCache = await storageService.getCache();
    setSettings({ ...DEFAULT_SETTINGS });
    setCache(freshCache);
    setSyncMeta({ lastSync: null, fileDate: null });
    setAiConfig({ ...DEFAULT_AI_CONFIG });
    setImportStatus({ type: '', message: '' });
    setAiStatus({ type: '', message: '' });
    showToast({ message: 'All local data cleared.', type: 'info' });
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

  const payeeDefaultCount = Object.keys(cache.payeeDefaults || {}).length;

  return (
    <div className="flex flex-col gap-6 max-w-2xl mx-auto pb-20">
      <ConfirmModal
        isOpen={showClearModal}
        title="Clear all local data?"
        description="This will permanently delete all transactions, receipt images, settings, AI keys, payee memory, and imported HomeBank data from this device."
        confirmLabel="Clear All Data"
        variant="destructive"
        onConfirm={handleClearDataConfirmed}
        onCancel={() => setShowClearModal(false)}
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
              <Label className="dark:text-slate-200">Default Payment Mode</Label>
              <select
                name="defaultPaymentMode"
                value={settings.defaultPaymentMode ?? 0}
                onChange={handleSettingChange}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-100"
              >
                {HOMEBANK_PAYMENT_MODES.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Exported in HomeBank's CSV mode column (overridden by AI/payee memory when detected).
              </p>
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
          <Button variant="destructive" onClick={() => setShowClearModal(true)} className="w-full sm:w-auto">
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
