import { Link, useNavigate } from 'react-router-dom';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { storageService } from '../services/storage';
import { csvService } from '../services/csv';
import { getToday } from '../services/dateUtils';
import { getPaymentModeLabel } from '../data/paymentModes';
import {
  Camera,
  Trash2,
  Download,
  Tag,
  Plus,
  Sparkles,
  Share2,
  Search,
  CheckCircle2,
  Clock,
  CreditCard,
  X,
  ChevronDown,
  Check,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import ConfirmModal from '../components/ui/ConfirmModal';
import { useToast } from '../components/ui/ToastContext';
import { cn } from '../lib/utils';
import { groupTransactionsByDate } from '../lib/transactionGroups';

const formatCurrency = (amount, symbol = '$') => {
  const num = Number.parseFloat(amount || 0);
  const safe = Number.isFinite(num) ? num : 0;
  const sign = safe < 0 ? '-' : '';
  return `${sign}${symbol}${Math.abs(safe).toFixed(2)}`;
};

function Home() {
  const [transactions, setTransactions] = useState([]);
  const [isAiEnabled, setIsAiEnabled] = useState(false);
  const [currencySymbol, setCurrencySymbol] = useState('$');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all | pending | needs_ai | exported
  const [clearMenuOpen, setClearMenuOpen] = useState(false);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const clearMenuRef = useRef(null);
  const filterMenuRef = useRef(null);
  const navigate = useNavigate();
  const { showToast } = useToast();

  useEffect(() => {
    if (!clearMenuOpen && !filterMenuOpen) return;

    const handlePointerDown = (event) => {
      if (clearMenuOpen && clearMenuRef.current && !clearMenuRef.current.contains(event.target)) {
        setClearMenuOpen(false);
      }
      if (filterMenuOpen && filterMenuRef.current && !filterMenuRef.current.contains(event.target)) {
        setFilterMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setClearMenuOpen(false);
        setFilterMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [clearMenuOpen, filterMenuOpen]);

  const loadData = useCallback(async () => {
    await storageService.migrateFromLegacy();
    const [txs, settings] = await Promise.all([
      storageService.getTransactions(),
      storageService.getSettings(),
    ]);

    txs.sort((a, b) => {
      const dateCompare = (b.date || '').localeCompare(a.date || '');
      if (dateCompare !== 0) return dateCompare;
      const timeCompare = (b.time || '').localeCompare(a.time || '');
      if (timeCompare !== 0) return timeCompare;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    setTransactions(txs);
    setCurrencySymbol(settings.currencySymbol || '$');
    setIsAiEnabled(Boolean(settings.aiConfig?.apiKey));
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      await storageService.migrateFromLegacy();
      const [txs, settings] = await Promise.all([
        storageService.getTransactions(),
        storageService.getSettings(),
      ]);
      if (!active) return;

      txs.sort((a, b) => {
        const dateCompare = (b.date || '').localeCompare(a.date || '');
        if (dateCompare !== 0) return dateCompare;
        const timeCompare = (b.time || '').localeCompare(a.time || '');
        if (timeCompare !== 0) return timeCompare;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });

      setTransactions(txs);
      setCurrencySymbol(settings.currencySymbol || '$');
      setIsAiEnabled(Boolean(settings.aiConfig?.apiKey));
    };
    init();
    return () => {
      active = false;
    };
  }, []);

  const counts = useMemo(() => {
    let pending = 0;
    let needsAi = 0;
    let exported = 0;
    for (const t of transactions) {
      if (t.exported) exported += 1;
      else pending += 1;
      if (t.needsAiScan) needsAi += 1;
    }
    return { all: transactions.length, pending, needsAi, exported };
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return transactions.filter((t) => {
      if (statusFilter === 'pending' && t.exported) return false;
      if (statusFilter === 'exported' && !t.exported) return false;
      if (statusFilter === 'needs_ai' && !t.needsAiScan) return false;

      if (!query) return true;
      const haystack = [t.payee, t.category, t.memo, t.tags, t.date]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [transactions, searchQuery, statusFilter]);

  const pendingTotal = useMemo(() => {
    const pendingItems = transactions.filter((t) => !t.exported);
    return pendingItems.reduce((sum, t) => sum + (Number.parseFloat(t.amount || 0) || 0), 0);
  }, [transactions]);

  const groupedTransactions = useMemo(
    () => groupTransactionsByDate(filteredTransactions),
    [filteredTransactions]
  );

  const snapshotWithImages = async (txList) => {
    return Promise.all(
      txList.map(async (t) => ({
        transaction: { ...t },
        image: t.hasImage ? await storageService.getTransactionImage(t.id) : null,
      }))
    );
  };

  const handleDelete = (e, tx) => {
    e.preventDefault();
    e.stopPropagation();
    setConfirmState({
      title: 'Delete transaction?',
      description: `Remove "${tx.payee || 'Unknown Payee'}" (${formatCurrency(tx.amount, currencySymbol)}) from your Inbox?`,
      confirmLabel: 'Delete',
      variant: 'destructive',
      onConfirm: async () => {
        setConfirmState(null);
        const backup = await snapshotWithImages([tx]);
        await storageService.deleteTransaction(tx.id);
        await loadData();
        showToast({
          message: 'Transaction deleted.',
          type: 'info',
          actionLabel: 'Undo',
          duration: 6000,
          onAction: async () => {
            await storageService.restoreTransactions(backup);
            await loadData();
          },
        });
      },
    });
  };

  const runExport = async (actionFn, itemsToExport) => {
    const csv = csvService.generateCSV(itemsToExport);
    const filename = `hb-go-export-${getToday()}.csv`;
    const success = await actionFn(csv, filename);

    if (success) {
      await storageService.markTransactionsExported(itemsToExport.map((t) => t.id));
      await loadData();
      showToast({
        message: `Exported ${itemsToExport.length} transaction${itemsToExport.length === 1 ? '' : 's'} and marked as Exported.`,
        type: 'success',
      });
    }
  };

  const processExport = async (actionFn) => {
    if (transactions.length === 0) {
      showToast({ message: 'No transactions to export.', type: 'info' });
      return;
    }

    const pendingItems = transactions.filter((t) => !t.exported);
    if (pendingItems.length > 0) {
      await runExport(actionFn, pendingItems);
    } else {
      setConfirmState({
        title: 'Re-export all transactions?',
        description: 'All transactions are already marked as Exported. Do you want to export them again?',
        confirmLabel: 'Export All',
        variant: 'default',
        onConfirm: async () => {
          setConfirmState(null);
          await runExport(actionFn, transactions);
        },
      });
    }
  };

  const handleShare = () => processExport(csvService.exportCSV);

  const handleDownload = () =>
    processExport(async (csv, fname) => {
      csvService.downloadCSV(csv, fname);
      return true;
    });

  const handleClearExported = () => {
    const exportedItems = transactions.filter((t) => t.exported);
    if (exportedItems.length === 0) return;

    setConfirmState({
      title: 'Clear exported transactions?',
      description: `Remove ${exportedItems.length} exported transaction${exportedItems.length === 1 ? '' : 's'} from your Inbox? You can undo right after.`,
      confirmLabel: 'Clear Exported',
      variant: 'destructive',
      onConfirm: async () => {
        setConfirmState(null);
        const backup = await snapshotWithImages(exportedItems);
        for (const tx of exportedItems) {
          await storageService.deleteTransaction(tx.id);
        }
        await loadData();
        showToast({
          message: `Cleared ${exportedItems.length} exported transaction${exportedItems.length === 1 ? '' : 's'}.`,
          type: 'info',
          actionLabel: 'Undo',
          duration: 6000,
          onAction: async () => {
            await storageService.restoreTransactions(backup);
            await loadData();
          },
        });
      },
    });
  };

  const handleClearAll = () => {
    if (transactions.length === 0) return;
    setConfirmState({
      title: 'Delete all transactions?',
      description: `This will remove all ${transactions.length} transactions from your Inbox. You can undo right after.`,
      confirmLabel: 'Clear All',
      variant: 'destructive',
      onConfirm: async () => {
        setConfirmState(null);
        const backup = await snapshotWithImages(transactions);
        await storageService.clearTransactions();
        await loadData();
        showToast({
          message: 'All transactions cleared.',
          type: 'info',
          actionLabel: 'Undo',
          duration: 6000,
          onAction: async () => {
            await storageService.restoreTransactions(backup);
            await loadData();
          },
        });
      },
    });
  };

  const formatDateHeader = (dateStr) => {
    if (!dateStr) return 'Unknown Date';
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return dateStr;
    const date = new Date(y, m - 1, d);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffDays = Math.round((today - date) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';

    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined,
    }).format(date);
  };

  const filterOptions = [
    { id: 'all', label: 'All', triggerLabel: 'All', count: counts.all },
    { id: 'pending', label: 'Pending', triggerLabel: 'Pending', count: counts.pending },
    ...(counts.needsAi > 0 || statusFilter === 'needs_ai'
      ? [{ id: 'needs_ai', label: 'Needs AI Scan', triggerLabel: 'Needs AI', count: counts.needsAi }]
      : []),
    { id: 'exported', label: 'Exported', triggerLabel: 'Exported', count: counts.exported },
  ];
  const activeFilter = filterOptions.find((opt) => opt.id === statusFilter) || filterOptions[0];
  const isFiltered = statusFilter !== 'all';

  return (
    <div className="flex flex-col gap-5 pb-20 relative min-h-[80vh]">
      <ConfirmModal
        isOpen={Boolean(confirmState)}
        title={confirmState?.title}
        description={confirmState?.description}
        confirmLabel={confirmState?.confirmLabel}
        variant={confirmState?.variant}
        onConfirm={confirmState?.onConfirm}
        onCancel={() => setConfirmState(null)}
      />

      {/* Summary Card */}
      <Card className="bg-gradient-to-br from-slate-800 to-slate-900 text-white border-none shadow-lg dark:from-slate-800 dark:to-slate-950">
        <CardContent className="p-5 sm:p-6 flex flex-col gap-4 sm:gap-5">
          <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
            <div className="min-w-0 shrink-0">
              <p className="text-slate-300 text-sm font-medium">Total Pending</p>
              <p className="text-4xl font-bold mt-1 text-emerald-400 tabular-nums">
                {formatCurrency(pendingTotal, currencySymbol)}
              </p>
              <p className="text-slate-400 text-xs mt-2">
                {counts.pending} pending
                {counts.exported > 0 ? ` • ${counts.exported} exported` : ''}
                {counts.needsAi > 0 ? ` • ${counts.needsAi} need AI scan` : ''}
              </p>
            </div>
            <Button
              href="/editor/new"
              variant="secondary"
              size="sm"
              className="hidden md:inline-flex gap-2 bg-emerald-500 text-white hover:bg-emerald-600 border-0 dark:bg-emerald-600 dark:text-white shrink-0"
            >
              <Plus className="h-4 w-4" /> New Transaction
            </Button>
          </div>
          <div className="flex items-center gap-2 pt-3 border-t border-white/10">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleShare}
              disabled={transactions.length === 0}
              className="gap-1.5 px-3 bg-white/10 hover:bg-white/20 text-white border-0 shrink-0"
              title={counts.pending > 0 ? 'Share pending CSV' : 'Re-export CSV'}
            >
              <Share2 className="h-4 w-4" /> Share
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleDownload}
              disabled={transactions.length === 0}
              className="gap-1.5 px-3 bg-white/10 hover:bg-white/20 text-white border-0 shrink-0"
              title="Save CSV to device"
            >
              <Download className="h-4 w-4" /> Save
            </Button>
            <div className="relative ml-auto shrink-0" ref={clearMenuRef}>
              {counts.exported > 0 ? (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setFilterMenuOpen(false);
                      setClearMenuOpen((prev) => !prev);
                    }}
                    className="gap-1.5 px-3 bg-white/10 hover:bg-white/20 text-white border-0"
                    aria-haspopup="menu"
                    aria-expanded={clearMenuOpen}
                    title="Clear options"
                  >
                    <Trash2 className="h-4 w-4" /> Clear
                    <ChevronDown
                      className={cn(
                        'h-3.5 w-3.5 opacity-80 transition-transform',
                        clearMenuOpen && 'rotate-180'
                      )}
                    />
                  </Button>
                  {clearMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-1.5 w-52 rounded-lg border border-slate-200 bg-white py-1 text-slate-800 shadow-xl z-30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setClearMenuOpen(false);
                          handleClearExported();
                        }}
                        className="w-full px-3 py-2 text-left text-sm flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>Clear Exported</span>
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {counts.exported}
                        </span>
                      </button>
                      <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setClearMenuOpen(false);
                          handleClearAll();
                        }}
                        className="w-full px-3 py-2 text-left text-sm flex items-center justify-between gap-2 text-red-600 dark:text-red-400 hover:bg-red-50/70 dark:hover:bg-red-950/30 transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <Trash2 className="h-4 w-4 shrink-0" />
                          <span>Clear All</span>
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                          {counts.all}
                        </span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleClearAll}
                  disabled={transactions.length === 0}
                  className="gap-1.5 px-3 bg-white/10 hover:bg-red-500/50 text-white border-0"
                  title="Clear all"
                >
                  <Trash2 className="h-4 w-4" /> Clear
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Search & Filter Bar */}
      {transactions.length > 0 && (
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search transactions..."
              className="h-10 pl-9 pr-8 bg-white dark:bg-slate-950 dark:text-slate-100"
              aria-label="Search transactions"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 p-1"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="relative shrink-0" ref={filterMenuRef}>
            <button
              type="button"
              onClick={() => {
                setClearMenuOpen(false);
                setFilterMenuOpen((prev) => !prev);
              }}
              aria-haspopup="listbox"
              aria-expanded={filterMenuOpen}
              aria-label="Filter transactions by status"
              className={cn(
                'h-10 px-2.5 sm:px-3 rounded-md border text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors',
                isFiltered
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-emerald-600 dark:border-emerald-600 dark:text-white'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 dark:bg-slate-950 dark:text-slate-200 dark:border-slate-800 dark:hover:bg-slate-900'
              )}
            >
              <span>{activeFilter.triggerLabel}</span>
              <span
                className={cn(
                  'px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums',
                  isFiltered
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                )}
              >
                {activeFilter.count}
              </span>
              <ChevronDown
                className={cn(
                  'h-3.5 w-3.5 transition-transform',
                  filterMenuOpen && 'rotate-180'
                )}
              />
            </button>

            {filterMenuOpen && (
              <div
                role="listbox"
                aria-label="Transaction status filter"
                className="absolute right-0 mt-1.5 w-48 rounded-lg border border-slate-200 bg-white py-1 shadow-xl z-30 dark:border-slate-700 dark:bg-slate-900"
              >
                {filterOptions.map((opt) => {
                  const active = statusFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setStatusFilter(opt.id);
                        setFilterMenuOpen(false);
                      }}
                      className={cn(
                        'w-full px-3 py-2 text-left text-sm flex items-center justify-between gap-2 transition-colors',
                        active
                          ? 'bg-slate-100 text-slate-900 font-medium dark:bg-slate-800 dark:text-white'
                          : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60'
                      )}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {active ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <span className="w-3.5 shrink-0" />
                        )}
                        <span className="truncate">{opt.label}</span>
                      </span>
                      <span
                        className={cn(
                          'px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums shrink-0',
                          active
                            ? 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        )}
                      >
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Transaction List */}
      <div className="flex flex-col gap-3">
        {transactions.length === 0 ? (
          <Link
            to="/editor/new"
            className="block text-center py-12 px-4 border-2 border-dashed border-slate-200 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer group dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-800/80"
          >
            <div className="bg-white p-3 rounded-full w-fit mx-auto shadow-sm mb-4 group-hover:scale-110 transition-transform relative dark:bg-slate-700">
              <Camera className="h-8 w-8 text-brand-600 dark:text-brand-400" />
              {isAiEnabled && (
                <div className="absolute -top-1 -right-1 bg-brand-600 text-white rounded-full p-1 border-2 border-white dark:border-slate-700">
                  <Sparkles className="h-3 w-3" />
                </div>
              )}
            </div>
            <h3 className="text-lg font-medium text-slate-900 dark:text-slate-100">
              No transactions yet
            </h3>
            <p className="text-slate-500 text-sm mt-1 max-w-xs mx-auto dark:text-slate-400">
              {isAiEnabled
                ? 'Tap here to start an AI receipt scan.'
                : 'Tap here or the button below to scan your first receipt.'}
            </p>
          </Link>
        ) : filteredTransactions.length === 0 ? (
          <div className="text-center py-10 px-4 border border-dashed border-slate-200 rounded-lg bg-white dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No transactions match your search or filter.
            </p>
            <Button
              variant="ghost"
              size="sm"
              className="mt-2"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
            >
              Reset filters
            </Button>
          </div>
        ) : (
          groupedTransactions.map((group) => (
            <div key={group.dateKey} className="flex flex-col gap-2.5">
              <div className="flex justify-between items-center mt-3 first:mt-1 mb-0.5 px-1">
                <h3 className="text-xs font-bold text-slate-500/80 uppercase tracking-wider dark:text-slate-400/80">
                  {formatDateHeader(group.rawDate)}
                </h3>
                <span className="text-xs font-bold text-slate-500/80 dark:text-slate-400/80">
                  {formatCurrency(group.subtotal, currencySymbol)}
                </span>
              </div>

              {group.blocks.map((block) => {
                if (block.type === 'exported-group') {
                  return (
                    <div
                      key={block.id}
                      className="rounded-lg border border-slate-200/80 bg-slate-50/70 divide-y divide-slate-200/70 overflow-hidden dark:border-slate-800 dark:bg-slate-900/50 dark:divide-slate-800"
                    >
                      {block.transactions.map((t) => {
                        const amountNum = Number.parseFloat(t.amount || 0) || 0;
                        return (
                          <div
                            key={t.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => navigate(`/editor/${t.id}`)}
                            onKeyDown={(e) => {
                              if (
                                e.target === e.currentTarget &&
                                (e.key === 'Enter' || e.key === ' ')
                              ) {
                                e.preventDefault();
                                navigate(`/editor/${t.id}`);
                              }
                            }}
                            className="px-3 py-2 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors border-l-4 border-l-transparent hover:border-l-emerald-500/70 dark:hover:border-l-emerald-400/70"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <CheckCircle2
                                className="h-3.5 w-3.5 text-emerald-600/80 dark:text-emerald-400/80 shrink-0"
                                aria-label="Exported"
                              />
                              <span className="text-sm font-medium text-slate-600 dark:text-slate-300 truncate min-w-0">
                                {t.payee || 'Unknown Payee'}
                              </span>
                              {t.category && (
                                <span className="text-xs text-slate-400 dark:text-slate-500 truncate max-w-[96px] sm:max-w-[180px] shrink-0">
                                  · {t.category}
                                </span>
                              )}
                              {t.needsAiScan && (
                                <Clock
                                  className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400 shrink-0"
                                  title="Needs AI Scan"
                                  aria-label="Needs AI Scan"
                                />
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <span
                                className={cn(
                                  'text-sm font-semibold font-mono tabular-nums',
                                  amountNum > 0
                                    ? 'text-emerald-600/80 dark:text-emerald-400/80'
                                    : 'text-slate-600 dark:text-slate-300'
                                )}
                              >
                                {formatCurrency(amountNum, currencySymbol)}
                              </span>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-slate-400 hover:text-red-600 hover:bg-red-50 -mr-1.5 dark:text-slate-500 dark:hover:bg-red-900/20 dark:hover:text-red-400"
                                onClick={(e) => handleDelete(e, t)}
                                aria-label={`Delete ${t.payee || 'transaction'}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                }

                const t = block.transaction;
                const amountNum = Number.parseFloat(t.amount || 0) || 0;
                const modeNum = Number.parseInt(t.mode, 10) || 0;

                return (
                  <div
                    key={block.id}
                    onClick={() => navigate(`/editor/${t.id}`)}
                    className="cursor-pointer group"
                  >
                    <Card className="hover:shadow-md transition-shadow duration-200 border-l-4 border-l-transparent hover:border-l-brand-600 dark:hover:border-l-brand-400">
                      <CardContent className="p-4 flex justify-between items-center gap-3">
                        <div className="flex gap-3 items-center overflow-hidden min-w-0">
                          <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center flex-shrink-0 text-slate-500 dark:bg-slate-800 dark:text-slate-400 overflow-hidden">
                            {t.thumbnail ? (
                              <img src={t.thumbnail} className="h-full w-full object-cover" alt="Receipt" />
                            ) : (
                              <Tag className="h-5 w-5" />
                            )}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <h3 className="font-semibold text-slate-900 truncate dark:text-slate-100">
                                {t.payee || 'Unknown Payee'}
                              </h3>
                            </div>
                            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5 dark:text-slate-400">
                              <span>{t.date}</span>
                              {t.time && <span>• {t.time}</span>}
                              {t.category && (
                                <span className="bg-slate-100 px-1.5 py-0.5 rounded text-slate-600 dark:bg-slate-800 dark:text-slate-300 truncate max-w-[160px]">
                                  {t.category}
                                </span>
                              )}
                              {modeNum > 0 && (
                                <span className="inline-flex items-center gap-0.5 bg-slate-100 px-1.5 py-0.5 rounded text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                  <CreditCard className="h-3 w-3" />
                                  {getPaymentModeLabel(modeNum)}
                                </span>
                              )}
                              {t.needsAiScan && (
                                <span className="inline-flex items-center gap-0.5 bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded font-medium dark:bg-amber-900/40 dark:text-amber-300">
                                  <Clock className="h-3 w-3" />
                                  Needs AI Scan
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span
                            className={cn(
                              'font-bold text-lg font-mono',
                              amountNum > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-900 dark:text-slate-100'
                            )}
                          >
                            {formatCurrency(amountNum, currencySymbol)}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-slate-400 hover:text-red-600 hover:bg-red-50 -mr-2 dark:text-slate-500 dark:hover:bg-red-900/20 dark:hover:text-red-400"
                            onClick={(e) => handleDelete(e, t)}
                            aria-label={`Delete ${t.payee || 'transaction'}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Floating Action Button */}
      <div className="fixed bottom-6 right-6 z-40 md:hidden">
        <Button
          href="/editor/new"
          className="h-14 w-14 rounded-full shadow-xl bg-emerald-500 hover:bg-emerald-600 p-0 flex items-center justify-center transition-transform hover:scale-105 active:scale-95"
          aria-label="New Transaction"
        >
          <Plus className="h-8 w-8 text-white" />
        </Button>
      </div>
    </div>
  );
}

export default Home;
