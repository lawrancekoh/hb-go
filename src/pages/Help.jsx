import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { storageService } from '../services/storage';
import {
  ArrowLeft,
  Sparkles,
  Key,
  Rocket,
  Zap,
  Tags,
  Laptop,
  Cpu,
  HelpCircle,
  CheckCircle2,
  Circle,
  ChevronDown,
  Smartphone,
  ShieldCheck,
  RotateCcw,
  ExternalLink,
  Share2,
  Camera,
  Database,
  WifiOff,
  Scissors,
} from 'lucide-react';
import { cn } from '../lib/utils';

const TABS = [
  { id: 'start', label: 'Quick Start', icon: Rocket },
  { id: 'tips', label: 'Pro Tips', icon: Zap },
  { id: 'ai', label: 'AI Setup', icon: Key },
  { id: 'faq', label: 'HomeBank & FAQ', icon: HelpCircle },
];

const VALID_TAB_IDS = new Set(TABS.map((t) => t.id));

function TipCard({ icon, title, description, actionLabel, actionTo }) {
  const Icon = icon;
  return (
    <div className="flex gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-100 dark:bg-slate-900/60 dark:border-slate-800">
      <div className="h-9 w-9 rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 flex items-center justify-center shrink-0">
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h4>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{description}</p>
        {actionLabel && actionTo && (
          <Link
            to={actionTo}
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline pt-0.5"
          >
            {actionLabel} →
          </Link>
        )}
      </div>
    </div>
  );
}

function AccordionItem({ question, children, isOpen, onToggle }) {
  return (
    <div className="border-b border-slate-100 dark:border-slate-800 last:border-b-0">
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between gap-3 py-3.5 text-left text-sm font-medium text-slate-900 dark:text-slate-100 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
        aria-expanded={isOpen}
      >
        <span>{question}</span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200',
            isOpen && 'rotate-180'
          )}
        />
      </button>
      {isOpen && (
        <div className="pb-4 text-xs leading-relaxed text-slate-600 dark:text-slate-400 space-y-2">
          {children}
        </div>
      )}
    </div>
  );
}

function Help() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const tabParam = searchParams.get('tab');

  const [smartDefaultTab, setSmartDefaultTab] = useState('tips');
  const [openFaqIndex, setOpenFaqIndex] = useState(0);
  const [status, setStatus] = useState({
    loaded: false,
    xhbImported: false,
    catCount: 0,
    payeeCount: 0,
    tagCount: 0,
    modeCount: 0,
    aiConfigured: false,
    defaultTag: 'mobile-import',
    hasDefaults: false,
    txCount: 0,
  });

  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      await storageService.migrateFromLegacy();
      const [syncMeta, cache, settings, txs] = await Promise.all([
        storageService.getSyncMeta(),
        storageService.getCache(),
        storageService.getSettings(),
        storageService.getTransactions(),
      ]);

      if (!active) return;

      const xhbImported = Boolean(syncMeta.lastSync);
      const aiConfigured = Boolean(settings.aiConfig?.apiKey && settings.aiConfig?.model);
      const hasDefaults = Boolean(settings.defaultCategory || Number(settings.defaultPaymentMode) > 0);

      setStatus({
        loaded: true,
        xhbImported,
        catCount: cache.categories?.length || 0,
        payeeCount: cache.payees?.length || 0,
        tagCount: cache.tags?.length || 0,
        modeCount: cache.usedPaymentModes?.length || 0,
        aiConfigured,
        defaultTag: settings.defaultTag || 'mobile-import',
        hasDefaults,
        txCount: txs.length,
      });

      // Smart default only when no explicit ?tab= param is provided
      setSmartDefaultTab(!xhbImported && txs.length === 0 ? 'start' : 'tips');
    };

    loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const activeTab = tabParam && VALID_TAB_IDS.has(tabParam) ? tabParam : smartDefaultTab;

  const handleTabChange = (tabId) => {
    setSearchParams({ tab: tabId }, { replace: true });
  };

  const handleReplayOnboarding = () => {
    window.dispatchEvent(new Event('hb_replay_onboarding'));
    navigate('/');
  };

  const checklistItems = [
    {
      done: status.xhbImported,
      title: 'Import your HomeBank (.xhb) file',
      detail: status.xhbImported
        ? `Synced ${status.catCount} categories, ${status.payeeCount} payees, ${status.tagCount} tags${status.modeCount > 0 ? `, and ${status.modeCount} payment modes` : ''}.`
        : 'Syncs your categories, payee defaults, payment modes, and tag whitelist.',
      to: '/settings?section=import',
      cta: status.xhbImported ? 'Re-sync' : 'Import',
    },
    {
      done: status.aiConfigured,
      title: 'Connect a BYOK AI key (optional)',
      detail: status.aiConfigured
        ? 'AI receipt scanning and smart object mode are ready.'
        : 'Use Gemini’s free tier or OpenAI — or stick with built-in local PaddleOCR (no key needed).',
      to: '/settings?section=ai',
      cta: status.aiConfigured ? 'Manage' : 'Configure',
    },
    {
      done: status.hasDefaults,
      title: 'Set a Default Category or Payment Mode',
      detail: status.hasDefaults
        ? 'Defaults are active for new entries and AI fallbacks.'
        : 'Save taps on your most common purchases and cards.',
      to: '/settings?section=defaults',
      cta: status.hasDefaults ? 'Edit' : 'Set Defaults',
    },
  ];

  const faqItems = [
    {
      q: 'How do I import HB Go CSV files into HomeBank Desktop?',
      a: (
        <>
          <p>
            In HomeBank Desktop, open your wallet file and go to <strong>File → Import</strong>.
            Choose your exported <code>hb-go-export-YYYY-MM-DD.csv</code> file and pick the target account.
          </p>
          <p>
            HB Go uses HomeBank’s semicolon-delimited format (<code>date;mode;info;payee;memo;amount;category;tags</code>)
            with signed amounts (negative for expenses, positive for income) and numeric payment modes.
          </p>
        </>
      ),
    },
    {
      q: 'Why are some receipt dates swapped (e.g. 04/07 vs Jul 4)?',
      a: (
        <p>
          Dates like <code>04/07/2026</code> are ambiguous between DD/MM and MM/DD. Set your preferred{' '}
          <Link to="/settings?section=defaults" className="text-emerald-600 dark:text-emerald-400 hover:underline">
            Receipt Date Format in Settings
          </Link>{' '}
          so both AI scanning and local OCR interpret ambiguous dates the right way.
        </p>
      ),
    },
    {
      q: 'Why doesn’t HB Go appear in my phone’s Share sheet?',
      a: (
        <p>
          Web Share Target (sharing images/PDFs directly from Photos, Email, or WhatsApp into HB Go)
          requires installing HB Go as a <strong>PWA</strong> first on Android Chrome. On iOS Safari,
          save the receipt to Photos and tap <strong>Upload File</strong> inside the Editor.
        </p>
      ),
    },
    {
      q: 'My AI scan fails or says the model doesn’t support images.',
      a: (
        <>
          <p>
            Receipt scanning requires a <strong>Vision (multi-modal)</strong> model. In{' '}
            <Link to="/settings?section=ai" className="text-emerald-600 dark:text-emerald-400 hover:underline">
              Settings → AI Configuration
            </Link>
            , choose models like <code>gemini-2.5-flash-lite</code>, <code>gemini-2.5-flash</code>, or{' '}
            <code>gpt-4o-mini</code>.
          </p>
          <p>
            If you are offline or hit a rate limit, HB Go keeps your receipt image with a{' '}
            <strong>Needs AI Scan</strong> badge so you can retry later or tap <strong>Local OCR</strong>.
          </p>
        </>
      ),
    },
    {
      q: 'How do I match my HomeBank payment modes (including Mobile Phone)?',
      a: (
        <>
          <p>
            HB Go supports all HomeBank 5.8+ payment modes (<code>0–12</code>), including{' '}
            <strong>Mobile Phone (12)</strong>. When you import your <code>.xhb</code> file, HB Go
            automatically prioritizes the payment modes actually used in your transactions and payees.
          </p>
          <p>
            Because HomeBank Desktop stores hidden/reordered modes in its local app preferences rather
            than inside <code>.xhb</code>, you can also show, hide, or reorder modes anytime under{' '}
            <Link to="/settings?section=defaults" className="text-emerald-600 dark:text-emerald-400 hover:underline">
              Settings → Customize Modes
            </Link>
            .
          </p>
        </>
      ),
    },
    {
      q: 'How does Local OCR (PaddleOCR) work offline?',
      a: (
        <>
          <p>
            When no AI key is configured (or when you tap <strong>Local OCR</strong>), HB Go runs{' '}
            <strong>PaddleOCR (PP-OCRv5)</strong> locally in your browser via ONNX Runtime Web with
            row-aware total detection.
          </p>
          <p>
            On first use—or via{' '}
            <Link to="/settings?section=ocr" className="text-emerald-600 dark:text-emerald-400 hover:underline">
              Settings → Local OCR Engine → Download for Offline
            </Link>
            —it caches ~12 MB of public English model files locally so future scans work 100% offline.
            You can also switch to lightweight <strong>Tesseract.js</strong> in Settings anytime.
          </p>
        </>
      ),
    },
    {
      q: 'What data stays local vs. gets sent when I use BYOK AI?',
      a: (
        <>
          <p>
            <strong>100% Local (no HB Go server):</strong> All transactions, compressed receipt images,
            thumbnails, payee memory, settings, and API keys are stored locally in your browser’s IndexedDB.
            Local PaddleOCR downloads only public model weights once from CDN—your receipts never leave your device.
          </p>
          <p>
            <strong>When you run an AI scan:</strong> Only the compressed receipt image plus your imported{' '}
            <em>category names and tag names</em> are sent directly from your device to your chosen AI provider
            (Google Gemini, OpenAI, or your custom endpoint). Your <strong>Payee list is never sent</strong> to AI.
          </p>
          <p>
            <strong>Imported <code>.xhb</code> files are purged immediately:</strong> Your HomeBank file is parsed
            in memory on your device and discarded right after import. Only category names, payee names/defaults,
            tags, and used payment mode IDs are cached—never your accounts, balances, or transaction history.
          </p>
        </>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5 max-w-2xl mx-auto pb-20">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" href="/" aria-label="Back to Home">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Help & Pro Tips</h1>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Help sections">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleTabChange(tab.id)}
              className={cn(
                'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors border',
                isActive
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-emerald-600 dark:border-emerald-600 dark:text-white shadow-sm'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700 dark:hover:bg-slate-800'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: QUICK START */}
      {activeTab === 'start' && (
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2 dark:text-slate-100">
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                Live Setup Checklist
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {checklistItems.map((item) => (
                <div
                  key={item.title}
                  className="flex items-start gap-3 p-3 rounded-lg bg-slate-50 border border-slate-100 dark:bg-slate-900/60 dark:border-slate-800"
                >
                  {item.done ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="h-5 w-5 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p
                      className={cn(
                        'text-sm font-semibold',
                        item.done
                          ? 'text-slate-700 dark:text-slate-200'
                          : 'text-slate-900 dark:text-white'
                      )}
                    >
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.detail}</p>
                  </div>
                  <Button href={item.to} variant={item.done ? 'ghost' : 'outline'} size="sm">
                    {item.cta}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2 dark:text-slate-100">
                <Rocket className="h-5 w-5 text-brand-600 dark:text-brand-400" />
                3-Step Workflow
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-3">
                <span className="h-6 w-6 rounded-full bg-emerald-500 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Setup</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Import your HomeBank <code>.xhb</code> file in{' '}
                    <Link to="/settings?section=import" className="text-emerald-600 dark:text-emerald-400 hover:underline">
                      Settings
                    </Link>{' '}
                    to sync categories, payees (with defaults), and tags.
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <span className="h-6 w-6 rounded-full bg-emerald-500 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Capture</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Tap <strong>+</strong> to take a photo, upload an image/PDF, or share directly into HB Go from Photos or Email. Review using searchable Category & Payee comboboxes.
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <span className="h-6 w-6 rounded-full bg-emerald-500 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Share or Save CSV</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Tap <strong>Share</strong> (to Drive/OneDrive) or <strong>Save</strong> on the Inbox. Exported items are safely marked <strong>Exported</strong> until you tap <strong>Clear → Clear Exported</strong>.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2 dark:text-slate-100">
                <Smartphone className="h-5 w-5 text-brand-600 dark:text-brand-400" />
                Install as Mobile App (PWA)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-xs text-slate-600 dark:text-slate-400">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                  <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-1.5">iOS (Safari)</h4>
                  <ol className="list-decimal list-inside space-y-1">
                    <li>Open HB Go in Safari</li>
                    <li>Tap <strong>Share</strong> (box with arrow)</li>
                    <li>Tap <strong>Add to Home Screen</strong></li>
                  </ol>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                  <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-1.5">Android (Chrome)</h4>
                  <ol className="list-decimal list-inside space-y-1">
                    <li>Open HB Go in Chrome</li>
                    <li>Tap <strong>Menu</strong> (three dots)</li>
                    <li>Tap <strong>Install App</strong></li>
                  </ol>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <span>Want to walk through the welcome setup again?</span>
                <Button variant="outline" size="sm" className="gap-1.5 shrink-0" onClick={handleReplayOnboarding}>
                  <RotateCcw className="h-3.5 w-3.5" /> Replay Onboarding
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: PRO TIPS */}
      {activeTab === 'tips' && (
        <div className="flex flex-col gap-5">
          {/* Group 1: Capture Speed Hacks */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2 dark:text-slate-100">
                <Zap className="h-5 w-5 text-emerald-500" />
                Capture Speed Hacks
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <TipCard
                icon={Share2}
                title="Share-to-HB Go"
                description="On Android, share a PDF invoice or payment screenshot straight from Email, WhatsApp, or Photos into HB Go — it jumps straight into the Editor and scans automatically."
              />
              <TipCard
                icon={Camera}
                title="Object Mode (No Receipt Needed)"
                description="Bought coffee or parking without a paper receipt? Snap the cup, food, or meter. AI identifies the brand/item, fills the memo, suggests the category, and focuses Amount for you."
              />
              <TipCard
                icon={WifiOff}
                title="Offline Capture → Batch AI Scan Later"
                description="No signal in a basement cafe? Save the receipt anyway. It gets a Needs AI Scan badge so you can filter the Inbox later and tap Scan with AI once back online."
              />
              <TipCard
                icon={Sparkles}
                title="Save & Add Another"
                description="Clearing a wallet stack? Use Save & Add Another in the Editor to log each receipt and jump straight to a fresh form with your defaults intact."
              />
            </CardContent>
          </Card>

          {/* Group 2: Smart Auto-Fill & Tagging */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2 dark:text-slate-100">
                <Tags className="h-5 w-5 text-emerald-500" />
                Smart Auto-Fill & Tagging
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <TipCard
                icon={Database}
                title="Payee Defaults & Local Memory"
                description="HB Go reads default Category & Payment Mode from your .xhb payees AND remembers your last-used choice locally. Picking a Payee fills both automatically."
                actionLabel="Import .xhb file"
                actionTo="/settings?section=import"
              />
              <TipCard
                icon={Tags}
                title="Strict AI Tag Whitelist & Suggestion Ribbon"
                description="When your .xhb tags are synced, AI only applies tags that already exist in HomeBank (no messy duplicates). Typing tags manually pops up quick-tap suggestions."
              />
              <TipCard
                icon={CheckCircle2}
                title="Customize Payment Modes & Everyday Defaults"
                description="HB Go supports HomeBank 5.8+ modes (including Mobile Phone) and auto-prioritizes modes found in your .xhb. Toggle or reorder modes anytime in Settings."
                actionLabel="Configure defaults"
                actionTo="/settings?section=defaults"
              />
            </CardContent>
          </Card>

          {/* Group 3: HomeBank Desktop Power Workflows */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2 dark:text-slate-100">
                <Laptop className="h-5 w-5 text-emerald-500" />
                HomeBank Desktop Power Workflows
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <TipCard
                icon={Sparkles}
                title="Clean Memos & Chronological [HH:MM] Sorting"
                description="Your Editor memo stays clean for item notes. At CSV export, HB Go prepends [HH:MM] automatically — sort by Memo in HomeBank to see your day in exact order."
              />
              <TipCard
                icon={CheckCircle2}
                title="Safe Exported → Clear Exported Flow"
                description="Sharing or Saving exports only Pending items and collapses them into compact Exported rows instead of wiping them immediately. Only tap Clear → Clear Exported after confirming the import in HomeBank."
              />
              <TipCard
                icon={Laptop}
                title="Filter, Split & Automate on Desktop"
                description={
                  <>
                    Search <code>tag:{status.defaultTag}</code> in HomeBank to audit mobile entries,
                    use Desktop <strong>Split</strong> for mixed grocery bills, and set{' '}
                    <strong>Assignments</strong> for repeat merchants.
                  </>
                }
              />
            </CardContent>
          </Card>

          {/* Group 4: AI Accuracy & Cost Mastery */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2 dark:text-slate-100">
                <Cpu className="h-5 w-5 text-emerald-500" />
                AI Accuracy & Cost Mastery
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <TipCard
                icon={Scissors}
                title="Tight Cropping & Rotation"
                description="Crop out table backgrounds and rotate sideways thermal receipts, leaving a slight margin around the text edges so the first and last letters aren't clipped."
              />
              <TipCard
                icon={Key}
                title="Best Fast & Low-Cost Vision Models"
                description="For speed and generous free/cheap limits, pick gemini-2.5-flash-lite, gemini-2.5-flash, or gpt-4o-mini. HB Go compresses receipts before sending to save tokens."
                actionLabel="Open AI Setup"
                actionTo="/help?tab=ai"
              />
              <TipCard
                icon={WifiOff}
                title="Pre-download PaddleOCR for Offline Scanning"
                description="No AI key or offline? Pre-download the ~12 MB PaddleOCR (ONNX) English models on Wi-Fi in Settings for fast, row-aware local receipt scanning anywhere."
                actionLabel="Open Local OCR settings"
                actionTo="/settings?section=ocr"
              />
              <TipCard
                icon={Cpu}
                title="Custom OpenAI-Compatible Endpoints"
                description="Prefer OpenRouter, Groq, Ollama, or a self-hosted gateway? Choose Custom in AI Settings and paste your compatible /v1 base URL."
                actionLabel="Configure AI"
                actionTo="/settings?section=ai"
              />
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: AI SETUP */}
      {activeTab === 'ai' && (
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2 dark:text-slate-100">
                <Key className="h-5 w-5 text-brand-600 dark:text-brand-400" />
                Bring Your Own Key (BYOK)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 text-sm text-slate-600 dark:text-slate-300">
              <p className="text-xs leading-relaxed">
                HB Go stores your API key locally in IndexedDB and calls the provider directly from your device.
                Receipts are compressed before upload, and only your category & tag names are shared for accurate matching — never your payees.
              </p>

              <div className="p-4 rounded-lg bg-emerald-50/60 border border-emerald-100 dark:bg-emerald-950/20 dark:border-emerald-900/50 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
                    Google Gemini (Recommended • Free Tier)
                  </h3>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                    Best Value
                  </span>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-xs">
                  <li>
                    Go to{' '}
                    <a
                      href="https://aistudio.google.com/app/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
                    >
                      Google AI Studio <ExternalLink className="h-3 w-3" />
                    </a>
                    .
                  </li>
                  <li>Sign in and click <strong>Create API Key</strong>.</li>
                  <li>Paste the key in HB Go Settings and click <strong>Verify Key</strong>.</li>
                  <li>
                    Pick <code>gemini-2.5-flash-lite</code> or <code>gemini-2.5-flash</code> and click <strong>Save</strong>.
                  </li>
                </ol>
              </div>

              <div className="p-4 rounded-lg bg-slate-50 border border-slate-100 dark:bg-slate-900/60 dark:border-slate-800 space-y-2">
                <h3 className="font-semibold text-slate-900 dark:text-white text-sm">OpenAI (Paid Credits)</h3>
                <ol className="list-decimal list-inside space-y-1 text-xs">
                  <li>
                    Open the{' '}
                    <a
                      href="https://platform.openai.com/api-keys"
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5"
                    >
                      OpenAI Platform <ExternalLink className="h-3 w-3" />
                    </a>
                    .
                  </li>
                  <li>Add billing credits and create a new secret key.</li>
                  <li>Paste into HB Go Settings, verify, and select <code>gpt-4o-mini</code> (or <code>gpt-4.1-mini</code>).</li>
                </ol>
              </div>

              <div className="p-4 rounded-lg bg-slate-50 border border-slate-100 dark:bg-slate-900/60 dark:border-slate-800 space-y-1.5">
                <h3 className="font-semibold text-slate-900 dark:text-white text-sm">
                  Custom (OpenAI-Compatible)
                </h3>
                <p className="text-xs leading-relaxed">
                  Select <strong>Custom</strong> in Settings and enter any OpenAI-compatible base URL
                  (e.g. OpenRouter or a local vision server) plus your API key. Make sure to pick a vision-capable model.
                </p>
              </div>

              <Button href="/settings?section=ai" className="w-full gap-2">
                <Sparkles className="h-4 w-4" /> Open AI Settings
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: HOMEBANK & FAQ */}
      {activeTab === 'faq' && (
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2 dark:text-slate-100">
                <HelpCircle className="h-5 w-5 text-brand-600 dark:text-brand-400" />
                Troubleshooting FAQ
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {faqItems.map((item, idx) => (
                <AccordionItem
                  key={item.q}
                  question={item.q}
                  isOpen={openFaqIndex === idx}
                  onToggle={() => setOpenFaqIndex((prev) => (prev === idx ? -1 : idx))}
                >
                  {item.a}
                </AccordionItem>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2 dark:text-slate-100">
                <ShieldCheck className="h-5 w-5 text-emerald-500" />
                Privacy Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              <p>
                <strong>No backend, no login, no tracking.</strong> HB Go works offline in your browser
                and stores transactions, receipt images, payee memory, and settings exclusively in IndexedDB on your device.
              </p>
              <p>
                If you enable optional BYOK AI scanning, requests go straight from your device to your chosen provider.
                Only compressed receipt images and your category/tag names are transmitted.
              </p>
              <p>
                Imported <code>.xhb</code> files are parsed in memory and immediately discarded after extracting
                categories, payees (with defaults), tags, and used payment modes—your accounts, balances, and
                past transactions are never saved.
              </p>
            </CardContent>
          </Card>

          <div className="p-4 rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Need HomeBank Desktop or found a bug?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Report issues or request features on GitHub.
                </p>
              </div>
              <a
                href="http://homebank.free.fr/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Download HomeBank <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <a
                href="https://github.com/lawrancekoh/hb-go/issues"
                target="_blank"
                rel="noreferrer"
                className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Report a Bug →
              </a>
              <a
                href="mailto:lawrancekoh@outlook.com"
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Email Developer →
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Help;
