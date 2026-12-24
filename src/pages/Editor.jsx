import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useState, useEffect, useRef, useCallback } from 'react';
import { storageService, DEFAULT_SETTINGS } from '../services/storage';
import { ocrService } from '../services/ocr';
import { formatMemo } from '../services/ocrUtils';
import { llmService } from '../services/llm';
import { matchingService } from '../services/matching';
import { compressReceiptImage, generateThumbnail } from '../services/imageUtils';
import {
  resolveVisiblePaymentModes,
  mapPaymentMethodToMode,
} from '../data/paymentModes';
import { getToday, getCurrentTime, validateDate, validateTime } from '../services/dateUtils';
import {
  ArrowLeft,
  Save,
  Loader2,
  Camera,
  Upload,
  X,
  Sparkles,
  Plus,
  RefreshCw,
  FileText,
  WifiOff,
  Clock,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Label } from '../components/ui/Label';
import Combobox from '../components/ui/Combobox';
import { useToast } from '../components/ui/ToastContext';
import { cn } from '../lib/utils';
import ImageCropper from '../components/ImageCropper';

const createEmptyForm = (settings) => ({
  date: getToday(),
  time: getCurrentTime(),
  payee: '',
  amount: '',
  category: settings?.defaultCategory || '',
  mode: settings?.defaultPaymentMode ?? 0,
  memo: '',
  tags: settings?.defaultTag || '',
});

function Editor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();

  const [formData, setFormData] = useState(createEmptyForm(DEFAULT_SETTINGS));
  const [transactionType, setTransactionType] = useState('expense');
  const [categories, setCategories] = useState([]);
  const [payees, setPayees] = useState([]);
  const [payeeDefaults, setPayeeDefaults] = useState({});
  const [usedPaymentModes, setUsedPaymentModes] = useState([]);
  const [existingTags, setExistingTags] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);

  const [ocrStatus, setOcrStatus] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [thumbnailUrl, setThumbnailUrl] = useState(null);
  const [croppingImage, setCroppingImage] = useState(null);
  const [needsAiScan, setNeedsAiScan] = useState(false);
  const [aiErrorMsg, setAiErrorMsg] = useState('');
  const [exportedMeta, setExportedMeta] = useState({ exported: false, exportedAt: null, createdAt: null });

  const amountInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const uploadInputRef = useRef(null);
  const manualCategoryRef = useRef(false);
  const manualModeRef = useRef(false);
  const sharedHandledRef = useRef(false);

  const applyPayeeAutoFill = useCallback(
    async (payeeName, defaultsMap = payeeDefaults, currentSettings = settings, force = false) => {
      const trimmed = (payeeName || '').trim();
      if (!trimmed) return;

      const key = trimmed.toLowerCase();
      const memory = await storageService.getPayeeMemory(trimmed);
      const xhbDefault = defaultsMap?.[key];

      const suggestedCategory = memory?.category || xhbDefault?.category || '';
      const suggestedMode =
        memory && Number.isInteger(memory.mode) && memory.mode > 0
          ? memory.mode
          : xhbDefault && Number.isInteger(xhbDefault.mode) && xhbDefault.mode > 0
            ? xhbDefault.mode
            : null;

      if (!suggestedCategory && suggestedMode === null) return;

      setFormData((prev) => {
        const next = { ...prev };
        const canFillCategory =
          force ||
          !manualCategoryRef.current ||
          !prev.category ||
          prev.category === currentSettings.defaultCategory;
        const canFillMode =
          force ||
          !manualModeRef.current ||
          Number(prev.mode) === 0 ||
          Number(prev.mode) === Number(currentSettings.defaultPaymentMode ?? 0);

        if (suggestedCategory && canFillCategory) {
          next.category = suggestedCategory;
        }
        if (suggestedMode !== null && canFillMode) {
          next.mode = suggestedMode;
        }
        return next;
      });
    },
    [payeeDefaults, settings]
  );

  const runAiScan = useCallback(
    async (imageSource, ctx = {}) => {
      const activeSettings = ctx.settings || settings;
      const activeAiConfig = activeSettings.aiConfig;
      const activeCategories = ctx.categories || categories;
      const activePayees = ctx.payees || payees;
      const activeTags = ctx.tags || existingTags;
      const activePayeeDefaults = ctx.payeeDefaults || payeeDefaults;

      if (!activeAiConfig?.apiKey || !activeAiConfig?.model) {
        showToast({ message: 'Configure your AI key and model in Settings first.', type: 'info' });
        return false;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setNeedsAiScan(true);
        setAiErrorMsg('You are offline. Save this receipt and tap "Scan with AI" when back online, or use Local OCR.');
        setOcrStatus('Offline — queued for AI scan');
        showToast({
          message: 'Saved image offline. You can scan with AI later or use Local OCR.',
          type: 'info',
        });
        return false;
      }

      setIsProcessing(true);
      setOcrStatus('AI Analyzing...');
      setAiErrorMsg('');

      try {
        const result = await llmService.scanReceiptWithAI(imageSource, activeAiConfig, {
          categories: activeCategories,
          tags: activeTags,
          dateFormat: activeSettings.dateFormat || 'DD/MM/YYYY',
        });

        // Payee matching stays strictly local
        let bestPayee = result.merchant || '';
        if (activePayees.length > 0 && result.merchant) {
          const match = matchingService.findBestMatch(result.merchant, activePayees);
          if (match) bestPayee = match;
        }

        // Category matching: exact match in user list > fuzzy match > payee default > user default
        let bestCategory = '';
        if (result.category_guess) {
          if (activeCategories.includes(result.category_guess)) {
            bestCategory = result.category_guess;
          } else if (activeCategories.length > 0) {
            bestCategory = matchingService.findBestMatch(result.category_guess, activeCategories) || '';
          }
        }

        const payeeKey = bestPayee.toLowerCase().trim();
        const memory = payeeKey ? await storageService.getPayeeMemory(bestPayee) : null;
        const xhbDef = payeeKey ? activePayeeDefaults[payeeKey] : null;
        if (!bestCategory) {
          bestCategory = memory?.category || xhbDef?.category || activeSettings.defaultCategory || '';
        }

        // Payment mode mapping
        const aiMode = mapPaymentMethodToMode(result.payment_method);
        const bestMode =
          aiMode > 0
            ? aiMode
            : memory?.mode > 0
              ? memory.mode
              : xhbDef?.mode > 0
                ? xhbDef.mode
                : Number(activeSettings.defaultPaymentMode ?? 0);

        // Transaction type
        const isIncome = result.transaction_type === 'income';
        setTransactionType(isIncome ? 'income' : 'expense');

        // Amount
        let displayAmount = undefined;
        if (result.amount !== undefined && result.amount !== null) {
          const rawAmt = Number.parseFloat(result.amount);
          if (Number.isFinite(rawAmt)) {
            displayAmount = Math.abs(rawAmt).toString();
            if (rawAmt === 0) {
              setTimeout(() => amountInputRef.current?.focus(), 100);
            }
          }
        }

        // Clean memo (items summary only — time added at CSV export)
        const formattedMemo = formatMemo({ summary: result.items_summary });

        // Strict whitelist tags + optional payment sub-method tag if whitelisted
        let nextTagsToAdd = [];
        if (Array.isArray(result.tags_guess)) {
          nextTagsToAdd.push(...result.tags_guess);
        }
        if (result.payment_method && activeTags.length > 0) {
          nextTagsToAdd.push(result.payment_method.toLowerCase().trim());
        }

        const validatedDate = validateDate(result.date) || getToday();
        const validTime = validateTime(result.time) || getCurrentTime();

        setFormData((prev) => {
          let mergedTags = prev.tags || '';
          if (nextTagsToAdd.length > 0 && activeTags.length > 0) {
            const currentList = mergedTags ? mergedTags.split(/\s+/).filter(Boolean) : [];
            for (const guess of nextTagsToAdd) {
              const lowerGuess = String(guess || '').toLowerCase().trim();
              const matchedTag = activeTags.find((t) => t.toLowerCase() === lowerGuess);
              if (matchedTag && !currentList.some((c) => c.toLowerCase() === matchedTag.toLowerCase())) {
                currentList.push(matchedTag);
              }
            }
            mergedTags = currentList.join(' ');
          }

          return {
            ...prev,
            date: validatedDate,
            time: validTime,
            payee: bestPayee || prev.payee,
            amount: displayAmount !== undefined ? displayAmount : prev.amount,
            category: bestCategory || prev.category,
            mode: bestMode,
            memo: formattedMemo || prev.memo,
            tags: mergedTags,
          };
        });

        setNeedsAiScan(false);
        setAiErrorMsg('');
        setOcrStatus('AI Success');
        showToast({ message: 'Receipt scanned with AI!', type: 'success' });
        setTimeout(() => setOcrStatus((prev) => (prev === 'AI Success' ? '' : prev)), 2500);
        return true;
      } catch (err) {
        console.error('AI Scan Error:', err);
        setNeedsAiScan(true);
        setAiErrorMsg(err.message || 'AI scan failed. Retry when ready or try Local OCR.');
        setOcrStatus('Needs AI Scan');
        showToast({
          message: `AI scan failed: ${err.message || 'Network error'}. Receipt kept for later scan.`,
          type: 'error',
        });
        return false;
      } finally {
        setIsProcessing(false);
      }
    },
    [settings, categories, payees, existingTags, payeeDefaults, showToast]
  );

  const runLocalOcr = useCallback(
    async (imageSource, ctx = {}) => {
      const activeSettings = ctx.settings || settings;
      const activePayees = ctx.payees || payees;
      const activePayeeDefaults = ctx.payeeDefaults || payeeDefaults;

      setIsProcessing(true);
      setOcrStatus('Reading text...');
      setAiErrorMsg('');

      try {
        const strategy = activeSettings.ocrProvider || 'paddle';
        const ocrResult = await ocrService.recognize(
          imageSource,
          (m) => {
            if (m.status === 'recognizing text') {
              setOcrStatus(`Scanning: ${(m.progress * 100).toFixed(0)}%`);
            } else {
              setOcrStatus(m.status);
            }
          },
          { strategy }
        );

        setOcrStatus('Parsing...');
        const parsed = ocrService.parseResult(ocrResult, activeSettings.dateFormat || 'DD/MM/YYYY');

        let bestPayee = parsed.merchant || '';
        if (activePayees.length > 0 && parsed.merchant) {
          const match = matchingService.findBestMatch(parsed.merchant, activePayees);
          if (match) bestPayee = match;
        }

        const payeeKey = bestPayee.toLowerCase().trim();
        const memory = payeeKey ? await storageService.getPayeeMemory(bestPayee) : null;
        const xhbDef = payeeKey ? activePayeeDefaults[payeeKey] : null;

        let parsedAmount = parsed.amount;
        if (parsedAmount) {
          const val = Number.parseFloat(parsedAmount);
          if (Number.isFinite(val)) {
            setTransactionType('expense');
            parsedAmount = Math.abs(val).toString();
          }
        }

        const validDate = validateDate(parsed.date) || getToday();
        const validTime = validateTime(parsed.time) || getCurrentTime();

        setFormData((prev) => ({
          ...prev,
          date: validDate,
          time: validTime,
          payee: bestPayee || prev.payee,
          amount: parsedAmount || prev.amount,
          category: prev.category || memory?.category || xhbDef?.category || activeSettings.defaultCategory || '',
          mode:
            parsed.mode > 0
              ? parsed.mode
              : Number(prev.mode) > 0
                ? prev.mode
                : memory?.mode > 0
                  ? memory.mode
                  : xhbDef?.mode > 0
                    ? xhbDef.mode
                    : Number(activeSettings.defaultPaymentMode ?? 0),
        }));

        const engineLabel =
          ocrResult?.engine === 'paddle'
            ? 'PaddleOCR'
            : ocrResult?.engine === 'system'
              ? 'System OCR'
              : 'Tesseract OCR';
        setNeedsAiScan(false);
        setOcrStatus(`${engineLabel} done`);
        showToast({ message: `${engineLabel} complete.`, type: 'success' });
        setTimeout(() => setOcrStatus((prev) => (prev.endsWith('done') ? '' : prev)), 2500);
      } catch (err) {
        console.error('Local OCR Error:', err);
        setOcrStatus('OCR Error');
        showToast({ message: `Local OCR failed: ${err.message}`, type: 'error' });
      } finally {
        setIsProcessing(false);
      }
    },
    [settings, payees, payeeDefaults, showToast]
  );

  const processFile = useCallback(
    async (file, isPdf = false, explicitContext = null) => {
      const ctx = explicitContext || {
        settings,
        categories,
        payees,
        payeeDefaults,
        tags: existingTags,
      };

      setIsProcessing(true);
      setOcrStatus('Preparing image...');
      setAiErrorMsg('');

      try {
        let sourceForCompression = file;
        if (isPdf) {
          setOcrStatus('Converting PDF...');
          sourceForCompression = await ocrService.convertPdfToImage(file);
        }

        const [{ blob, dataUrl }, thumb] = await Promise.all([
          compressReceiptImage(sourceForCompression, { maxDimension: 1600, quality: 0.8 }),
          generateThumbnail(sourceForCompression, { maxDimension: 128, quality: 0.7 }),
        ]);

        setPreviewUrl(dataUrl);
        setThumbnailUrl(thumb);

        const aiConfig = ctx.settings?.aiConfig;
        if (aiConfig?.apiKey && aiConfig?.model) {
          await runAiScan(blob, ctx);
        } else {
          await runLocalOcr(blob, ctx);
        }
      } catch (err) {
        console.error('File processing error:', err);
        setOcrStatus('Error');
        showToast({ message: `Could not process file: ${err.message}`, type: 'error' });
        setIsProcessing(false);
      }
    },
    [settings, categories, payees, payeeDefaults, existingTags, runAiScan, runLocalOcr, showToast]
  );

  // Load Data (explicit local variables prevent stale closures on shared images)
  useEffect(() => {
    let active = true;
    const loadData = async () => {
      await storageService.migrateFromLegacy();
      const [cache, loadedSettings, payeeMemList] = await Promise.all([
        storageService.getCache(),
        storageService.getSettings(),
        storageService.getAllPayeeMemory(),
      ]);

      if (!active) return;

      const loadedCategories = cache.categories || [];
      const payeeSet = new Set(cache.payees || []);
      for (const mem of payeeMemList || []) {
        if (mem?.payee) payeeSet.add(mem.payee);
      }
      const loadedPayees = Array.from(payeeSet).sort((a, b) => a.localeCompare(b));
      const loadedDefaults = cache.payeeDefaults || {};
      const loadedTags = cache.tags || [];

      setCategories(loadedCategories);
      setPayees(loadedPayees);
      setPayeeDefaults(loadedDefaults);
      setUsedPaymentModes(cache.usedPaymentModes || []);
      setExistingTags(loadedTags);
      setSettings(loadedSettings);

      manualCategoryRef.current = false;
      manualModeRef.current = false;

      if (id && id !== 'new') {
        const [transaction, image] = await Promise.all([
          storageService.getTransaction(id),
          storageService.getTransactionImage(id),
        ]);
        if (!active) return;

        if (transaction) {
          const nextForm = {
            date: transaction.date || getToday(),
            time: transaction.time || '',
            payee: transaction.payee || '',
            amount: '',
            category: transaction.category || '',
            mode: Number.parseInt(transaction.mode, 10) || 0,
            memo: transaction.memo || '',
            tags: transaction.tags || '',
          };

          if (transaction.amount !== undefined && transaction.amount !== '') {
            const amt = Number.parseFloat(transaction.amount);
            if (Number.isFinite(amt)) {
              setTransactionType(amt > 0 ? 'income' : 'expense');
              nextForm.amount = Math.abs(amt).toString();
            }
          }

          setFormData(nextForm);
          setNeedsAiScan(Boolean(transaction.needsAiScan));
          setThumbnailUrl(transaction.thumbnail || null);
          setPreviewUrl(image || transaction.thumbnail || null);
          setExportedMeta({
            exported: Boolean(transaction.exported),
            exportedAt: transaction.exportedAt || null,
            createdAt: transaction.createdAt || null,
          });
          manualCategoryRef.current = Boolean(transaction.category);
          manualModeRef.current = Number(transaction.mode) > 0;
        }
      } else {
        setFormData(createEmptyForm(loadedSettings));
        setTransactionType('expense');
        setPreviewUrl(null);
        setThumbnailUrl(null);
        setNeedsAiScan(false);
        setAiErrorMsg('');
        setExportedMeta({ exported: false, exportedAt: null, createdAt: null });

        // Handle Web Share Target cleanly with fresh loaded context
        if (location.search.includes('shared=true') && !sharedHandledRef.current) {
          sharedHandledRef.current = true;
          const sharedImage = await storageService.getSharedImage();
          if (sharedImage && active) {
            await storageService.clearSharedImage();
            await processFile(sharedImage, sharedImage.type === 'application/pdf', {
              settings: loadedSettings,
              categories: loadedCategories,
              payees: loadedPayees,
              payeeDefaults: loadedDefaults,
              tags: loadedTags,
            });
          }
        }
      }
    };

    loadData();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, location.search]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'mode') {
      manualModeRef.current = true;
      setFormData((prev) => ({ ...prev, mode: Number(value) }));
      return;
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = null;

    if (file.type === 'application/pdf') {
      processFile(file, true);
    } else {
      const reader = new FileReader();
      reader.onload = () => setCroppingImage(reader.result);
      reader.readAsDataURL(file);
    }
  };

  const handleCropConfirm = async (croppedBlob) => {
    setCroppingImage(null);
    const file = new File([croppedBlob], 'cropped_receipt.jpg', { type: 'image/jpeg' });
    await processFile(file, false);
  };

  const handleClearImage = () => {
    setPreviewUrl(null);
    setThumbnailUrl(null);
    setNeedsAiScan(false);
    setAiErrorMsg('');
    setOcrStatus('');
  };

  const saveCurrentTransaction = async () => {
    const parsedVal = Number.parseFloat(formData.amount);
    const safeVal = Number.isFinite(parsedVal) ? Math.abs(parsedVal) : 0;
    const finalAmount =
      safeVal === 0 ? 0 : transactionType === 'expense' ? -safeVal : safeVal;

    const recordId = id && id !== 'new' ? id : undefined;
    const saved = await storageService.saveTransaction({
      id: recordId,
      date: formData.date,
      time: formData.time,
      payee: formData.payee.trim(),
      amount: finalAmount.toString(),
      category: formData.category.trim(),
      mode: Number(formData.mode) || 0,
      memo: formData.memo.trim(),
      tags: formData.tags.trim(),
      hasImage: Boolean(previewUrl),
      thumbnail: thumbnailUrl || null,
      needsAiScan,
      exported: exportedMeta.exported,
      exportedAt: exportedMeta.exportedAt,
      createdAt: exportedMeta.createdAt,
    });

    if (previewUrl) {
      await storageService.saveTransactionImage(saved.id, previewUrl);
    } else if (recordId) {
      await storageService.deleteTransactionImage(recordId);
    }

    if (formData.payee.trim() && (formData.category.trim() || Number(formData.mode) > 0)) {
      const trimmedPayee = formData.payee.trim();
      await storageService.savePayeeMemory(trimmedPayee, {
        category: formData.category.trim(),
        mode: Number(formData.mode) || 0,
      });
      setPayees((prev) =>
        prev.some((p) => p.toLowerCase() === trimmedPayee.toLowerCase())
          ? prev
          : [...prev, trimmedPayee].sort((a, b) => a.localeCompare(b))
      );
    }

    return saved;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await saveCurrentTransaction();
    showToast({ message: id === 'new' ? 'Transaction saved.' : 'Transaction updated.', type: 'success' });
    navigate('/');
  };

  const handleSaveAndAddAnother = async () => {
    if (!needsAiScan && (!formData.amount || Number.isNaN(Number.parseFloat(formData.amount)))) {
      amountInputRef.current?.focus();
      showToast({ message: 'Please enter an amount before saving.', type: 'error' });
      return;
    }

    await saveCurrentTransaction();
    showToast({ message: 'Saved! Ready for the next receipt.', type: 'success' });

    manualCategoryRef.current = false;
    manualModeRef.current = false;
    setFormData(createEmptyForm(settings));
    setTransactionType('expense');
    setPreviewUrl(null);
    setThumbnailUrl(null);
    setNeedsAiScan(false);
    setAiErrorMsg('');
    setOcrStatus('');
    setExportedMeta({ exported: false, exportedAt: null, createdAt: null });

    if (id !== 'new') {
      navigate('/editor/new', { replace: true });
    }
  };

  const getTagSuggestions = () => {
    if (!formData.tags) return [];
    const parts = formData.tags.split(' ');
    const activeKeyword = parts[parts.length - 1];
    if (!activeKeyword) return [];

    const matches = existingTags
      .filter(
        (tag) =>
          tag.toLowerCase().startsWith(activeKeyword.toLowerCase()) ||
          tag.toLowerCase().includes(activeKeyword.toLowerCase())
      )
      .slice(0, 5);

    const usedTags = parts.slice(0, -1).map((t) => t.toLowerCase());
    return matches.filter((tag) => !usedTags.includes(tag.toLowerCase()));
  };

  const handleTagSuggestionClick = (tag) => {
    const parts = formData.tags.split(' ');
    parts.pop();
    parts.push(tag);
    parts.push('');
    setFormData((prev) => ({ ...prev, tags: parts.join(' ') }));
  };

  const hasAiConfigured = Boolean(settings.aiConfig?.apiKey && settings.aiConfig?.model);
  const tagSuggestions = getTagSuggestions();
  const currency = settings.currencySymbol || '$';
  const visibleModes = resolveVisiblePaymentModes({
    visiblePaymentModes: settings.visiblePaymentModes,
    usedPaymentModes,
    currentMode: formData.mode,
  });

  return (
    <div className="flex flex-col gap-6 max-w-4xl mx-auto pb-8">
      {croppingImage && (
        <ImageCropper
          imageSrc={croppingImage}
          onCancel={() => setCroppingImage(null)}
          onConfirm={handleCropConfirm}
        />
      )}

      {/* Hidden File Inputs */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleImageUpload}
      />
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={handleImageUpload}
      />

      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate('/')} aria-label="Back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {id === 'new' ? 'New Transaction' : 'Edit Transaction'}
          </h1>
        </div>
        {needsAiScan && (
          <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 px-2.5 py-1 rounded-full text-xs font-semibold dark:bg-amber-900/40 dark:text-amber-300">
            <Clock className="h-3.5 w-3.5" /> Needs AI Scan
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Left Column: Image / Capture */}
        <div className="flex flex-col gap-3">
          <div
            className={cn(
              'relative aspect-[3/4] md:aspect-[4/5] bg-slate-100 rounded-lg border-2 border-dashed border-slate-300 flex flex-col items-center justify-center overflow-hidden transition-colors dark:bg-slate-800 dark:border-slate-700',
              previewUrl ? 'border-solid border-slate-200 bg-slate-900 dark:border-slate-800' : ''
            )}
          >
            {previewUrl ? (
              <>
                <img src={previewUrl} alt="Receipt" className="w-full h-full object-contain" />
                <Button
                  size="icon"
                  variant="destructive"
                  className="absolute top-2 right-2 rounded-full h-8 w-8 opacity-90 hover:opacity-100"
                  onClick={handleClearImage}
                  aria-label="Remove image"
                >
                  <X className="h-4 w-4" />
                </Button>
              </>
            ) : (
              <div className="text-center p-6 w-full flex flex-col items-center gap-4">
                {hasAiConfigured && (
                  <div className="bg-brand-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-sm inline-flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> AI READY
                  </div>
                )}

                <div className="bg-white p-4 rounded-full shadow-sm inline-flex relative dark:bg-slate-700">
                  <Camera className="h-8 w-8 text-brand-600 dark:text-brand-400" />
                </div>

                <div>
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    {hasAiConfigured
                      ? 'Scan a receipt or snap the item'
                      : 'Capture or upload a receipt'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 dark:text-slate-400">
                    Supports images & PDFs (auto-compressed)
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 w-full max-w-xs">
                  <Button
                    type="button"
                    className="flex-1 gap-2"
                    onClick={() => cameraInputRef.current?.click()}
                  >
                    <Camera className="h-4 w-4" /> Take Photo
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1 gap-2"
                    onClick={() => uploadInputRef.current?.click()}
                  >
                    <Upload className="h-4 w-4" /> Upload File
                  </Button>
                </div>
              </div>
            )}

            {isProcessing && (
              <div className="absolute inset-0 bg-white/90 flex flex-col items-center justify-center z-10 dark:bg-slate-900/90 px-4 text-center">
                <Loader2 className="h-8 w-8 text-brand-600 animate-spin mb-2 dark:text-brand-400" />
                <p className="text-sm font-semibold text-brand-700 dark:text-brand-400">{ocrStatus}</p>
              </div>
            )}
          </div>

          {/* Action buttons when image is attached */}
          {previewUrl && (
            <div className="flex flex-wrap gap-2">
              {hasAiConfigured && (
                <Button
                  type="button"
                  size="sm"
                  variant={needsAiScan ? 'default' : 'outline'}
                  disabled={isProcessing}
                  onClick={() => runAiScan(previewUrl)}
                  className="flex-1 gap-1.5"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {needsAiScan ? 'Scan with AI' : 'Re-scan with AI'}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isProcessing}
                onClick={() => runLocalOcr(previewUrl)}
                className="flex-1 gap-1.5"
              >
                <FileText className="h-3.5 w-3.5" />
                Local OCR
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isProcessing}
                onClick={() => uploadInputRef.current?.click()}
                className="gap-1.5"
                title="Replace receipt image"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}

          {/* Offline / AI error helper banner */}
          {aiErrorMsg && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
              <WifiOff className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Queued for AI scan</p>
                <p className="mt-0.5">{aiErrorMsg}</p>
              </div>
            </div>
          )}

          {!isProcessing && ocrStatus && !aiErrorMsg && (
            <div className="text-xs text-center text-emerald-700 font-medium bg-emerald-50 py-1.5 rounded dark:bg-emerald-900/30 dark:text-emerald-400">
              {ocrStatus}
            </div>
          )}
        </div>

        {/* Right Column: Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <Label className="dark:text-slate-200">Date</Label>
                <button
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, date: getToday() }))}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-2 py-0.5 rounded cursor-pointer hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors"
                >
                  Today
                </button>
              </div>
              <Input
                type="date"
                name="date"
                value={formData.date}
                onChange={handleChange}
                required
                className="dark:text-slate-100"
              />
            </div>
            <div className="space-y-2">
              <Label className="dark:text-slate-200">Time</Label>
              <Input
                type="time"
                name="time"
                value={formData.time}
                onChange={handleChange}
                className="dark:text-slate-100"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="dark:text-slate-200">Payee</Label>
            <Combobox
              name="payee"
              value={formData.payee}
              onChange={(val) => setFormData((prev) => ({ ...prev, payee: val }))}
              onSelectOption={(selectedPayee) => {
                applyPayeeAutoFill(selectedPayee, payeeDefaults, settings);
              }}
              options={payees}
              placeholder="Merchant Name"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="dark:text-slate-200">Amount</Label>
              {needsAiScan && (
                <span className="text-[11px] text-amber-600 dark:text-amber-400">
                  Optional until scanned
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 mb-2">
              <button
                type="button"
                onClick={() => setTransactionType('expense')}
                className={cn(
                  'flex items-center justify-center py-2 px-4 rounded-lg text-sm font-semibold transition-all border shadow-sm',
                  transactionType === 'expense'
                    ? 'bg-red-50 border-red-200 text-red-700 ring-1 ring-red-200 dark:bg-red-900/30 dark:border-red-800 dark:text-red-400 dark:ring-red-800'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-700'
                )}
              >
                Expense
              </button>
              <button
                type="button"
                onClick={() => setTransactionType('income')}
                className={cn(
                  'flex items-center justify-center py-2 px-4 rounded-lg text-sm font-semibold transition-all border shadow-sm',
                  transactionType === 'income'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-900/30 dark:border-emerald-800 dark:text-emerald-400 dark:ring-emerald-800'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-700'
                )}
              >
                Income
              </button>
            </div>

            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm dark:text-slate-400 pointer-events-none">
                {currency}
              </span>
              <Input
                ref={amountInputRef}
                type="number"
                step="0.01"
                inputMode="decimal"
                name="amount"
                value={formData.amount}
                onChange={handleChange}
                className={cn(
                  'pr-10 font-mono font-medium',
                  currency.length > 2 ? 'pl-11' : currency.length === 2 ? 'pl-9' : 'pl-7',
                  transactionType === 'expense'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                )}
                placeholder="0.00"
                required={!needsAiScan}
              />
              {formData.amount && (
                <button
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, amount: '' }))}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 p-1"
                  aria-label="Clear amount"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="dark:text-slate-200">Category</Label>
              <Combobox
                name="category"
                value={formData.category}
                onChange={(val) => {
                  manualCategoryRef.current = true;
                  setFormData((prev) => ({ ...prev, category: val }));
                }}
                options={categories}
                placeholder="Select Category"
              />
            </div>

            <div className="space-y-2">
              <Label className="dark:text-slate-200">Payment Mode</Label>
              <select
                name="mode"
                value={formData.mode ?? 0}
                onChange={handleChange}
                className="w-full h-10 px-3 rounded-md border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-950 dark:border-slate-800 dark:text-slate-100"
              >
                {visibleModes.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="dark:text-slate-200">Tags</Label>
            <div className="relative">
              <Input
                type="text"
                name="tags"
                value={formData.tags}
                onChange={handleChange}
                placeholder="Space separated tags"
                className="dark:text-slate-100 pr-10"
                autoComplete="off"
              />
              {formData.tags && (
                <button
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, tags: '' }))}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 p-1"
                  aria-label="Clear tags"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {tagSuggestions.length > 0 && (
              <div className="flex gap-2 overflow-x-auto py-1">
                {tagSuggestions.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleTagSuggestionClick(tag)}
                    className="bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs px-3 py-1 rounded-full whitespace-nowrap hover:bg-slate-300 dark:hover:bg-slate-600 transition-colors"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label className="dark:text-slate-200">Memo</Label>
            <div className="relative">
              <Input
                type="text"
                name="memo"
                value={formData.memo}
                onChange={handleChange}
                placeholder="Items or notes ([HH:MM] added on CSV export)"
                className="dark:text-slate-100 pr-10"
              />
              {formData.memo && (
                <button
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, memo: '' }))}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 p-1"
                  aria-label="Clear memo"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="pt-4 sticky bottom-0 bg-white/95 backdrop-blur-sm md:static md:bg-transparent p-4 md:p-0 -mx-4 md:mx-0 border-t md:border-0 shadow-lg md:shadow-none flex flex-col sm:flex-row gap-2 dark:bg-slate-900/95 dark:border-slate-800">
            <div className="flex gap-2 flex-1">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => navigate('/')}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1 gap-2">
                <Save className="h-4 w-4" /> Save
              </Button>
            </div>
            {id === 'new' && (
              <Button
                type="button"
                variant="secondary"
                className="w-full sm:w-auto sm:flex-1 gap-1.5"
                onClick={handleSaveAndAddAnother}
              >
                <Plus className="h-4 w-4" /> Save & Add Another
              </Button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export default Editor;
