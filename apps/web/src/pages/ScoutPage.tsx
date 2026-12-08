import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  Camera,
  CheckCircle2,
  Cloud,
  Database,
  DollarSign,
  Mic,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  WifiOff,
} from 'lucide-react';
import type {
  BookProduct,
  FulfillmentChannel,
  TriggerCondition,
  TriggerVerdict,
} from '@bookpulse/core';
import type { ScanResponse, WorkspaceSnapshot } from '../lib/provider';
import { fmtCompactRank, fmtMoney, fmtRank, fmtShortDate } from '../lib/format';

type BookzySubTab = 'scan' | 'triggers' | 'database' | 'sold';

interface ScoutPageProps {
  snapshot: WorkspaceSnapshot;
  initialQuery?: string;
  onScan: (input: {
    query: string;
    buyCostCents?: number;
    channel?: FulfillmentChannel;
    condition?: 'NEW' | 'USED';
    customListPriceCents?: number;
    recordHistory?: boolean;
  }) => Promise<ScanResponse | null>;
  onOpenCamera: () => void;
  onSendToLister: (product: BookProduct, recommendedPriceCents: number, buyCostCents: number) => void;
  onOpenInKeepa: (asin: string) => void;
  onSaveTrigger: (trigger: TriggerCondition) => Promise<void>;
  onDeleteTrigger: (id: string) => Promise<void>;
  onToggleOfflineDb: (enabled: boolean) => Promise<void>;
  onSyncOfflineDb: () => Promise<void>;
  onRequestUngate: (asin: string) => Promise<void>;
}

export const ScoutPage: React.FC<ScoutPageProps> = ({
  snapshot,
  initialQuery,
  onScan,
  onOpenCamera,
  onSendToLister,
  onOpenInKeepa,
  onSaveTrigger,
  onDeleteTrigger,
  onToggleOfflineDb,
  onSyncOfflineDb,
  onRequestUngate,
}) => {
  const [subTab, setSubTab] = useState<BookzySubTab>('scan');
  const [query, setQuery] = useState(initialQuery || '9781491950357');
  const [buyCostDollars, setBuyCostDollars] = useState('3.00');
  const [channel, setChannel] = useState<FulfillmentChannel>('FBA');
  const [condition, setCondition] = useState<'NEW' | 'USED'>('USED');
  const [customPriceDollars, setCustomPriceDollars] = useState('');
  const [scanResult, setScanResult] = useState<ScanResponse | null>(null);
  const [notFoundMsg, setNotFoundMsg] = useState<string | null>(null);
  const [showMoreInfo, setShowMoreInfo] = useState(false);

  // Triggers form state
  const [editingTrigger, setEditingTrigger] = useState<TriggerCondition | null>(null);
  const [minAsrUnit, setMinAsrUnit] = useState<'K' | 'M'>('K');
  const [maxAsrUnit, setMaxAsrUnit] = useState<'K' | 'M'>('K');

  // Sold Today filter/sort
  const [soldSort, setSoldSort] = useState<'recent' | 'price' | 'profit'>('recent');
  const [soldFilterChannel, setSoldFilterChannel] = useState<'ALL' | 'FBA' | 'FBM'>('ALL');

  const runLookup = async (
    q: string,
    opts?: { record?: boolean; costCents?: number; ch?: FulfillmentChannel; cond?: 'NEW' | 'USED' }
  ) => {
    setNotFoundMsg(null);
    const costCents =
      opts?.costCents ?? Math.max(0, Math.round((parseFloat(buyCostDollars) || 0) * 100));
    const customCents = customPriceDollars.trim()
      ? Math.round(parseFloat(customPriceDollars) * 100)
      : undefined;
    const res = await onScan({
      query: q,
      buyCostCents: costCents,
      channel: opts?.ch ?? channel,
      condition: opts?.cond ?? condition,
      customListPriceCents: customCents,
      recordHistory: opts?.record ?? false,
    });
    if (!res) {
      setNotFoundMsg(`No book matched "${q}". Try ISBN-13, ISBN-10, ASIN, or title.`);
    } else {
      setScanResult(res);
    }
  };

  useEffect(() => {
    const q = initialQuery || '9781491950357';
    setQuery(q);
    void runLookup(q, { record: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  // Recalculate cleanly when user adjusts cost, channel, condition, or custom price
  useEffect(() => {
    if (scanResult?.product) {
      void runLookup(scanResult.product.asin, { record: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buyCostDollars, channel, condition, customPriceDollars]);

  const offerGrid = useMemo(() => {
    if (!scanResult) return null;
    const offers = scanResult.product.offers;
    const mu = offers.filter((o) => o.channel === 'FBM' && o.condition !== 'NEW');
    const fu = offers.filter((o) => o.channel === 'FBA' && o.condition !== 'NEW');
    const fn = offers.filter((o) => o.channel === 'FBA' && o.condition === 'NEW');
    const mn = offers.filter((o) => o.channel === 'FBM' && o.condition === 'NEW');
    const lowest = (list: typeof offers) =>
      list.length > 0
        ? Math.min(...list.map((o) => o.priceCents + o.shippingCents))
        : null;
    return {
      mu: { count: mu.length, lowest: lowest(mu) },
      fu: { count: fu.length, lowest: lowest(fu) },
      fn: { count: fn.length, lowest: lowest(fn) },
      mn: { count: mn.length, lowest: lowest(mn) },
    };
  }, [scanResult]);

  const startVoiceSearch = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) {
      setNotFoundMsg('Voice recognition is unavailable in this browser. Type title/ISBN or pick a sample book.');
      return;
    }
    const rec = new SpeechRec() as {
      lang: string;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      start: () => void;
    };
    rec.lang = 'en-US';
    rec.onresult = (e) => {
      const text = e.results[0]?.[0]?.transcript;
      if (text) {
        setQuery(text);
        void runLookup(text, { record: true });
      }
    };
    rec.start();
  };

  const soldSummary = useMemo(() => {
    const filtered = snapshot.soldToday
      .filter((s) => (soldFilterChannel === 'ALL' ? true : s.channel === soldFilterChannel))
      .sort((a, b) => {
        if (soldSort === 'price') return b.soldPriceCents - a.soldPriceCents;
        if (soldSort === 'profit') return b.netProfitCents - a.netProfitCents;
        return b.soldAt.localeCompare(a.soldAt);
      });
    const total = filtered.reduce((s, r) => s + r.soldPriceCents, 0);
    const avg = filtered.length > 0 ? Math.round(total / filtered.length) : 0;
    return { items: filtered, total, avg, qty: filtered.length };
  }, [snapshot.soldToday, soldFilterChannel, soldSort]);

  const verdictStyle = (v: TriggerVerdict) => {
    if (v === 'STRONG_BUY' || v === 'BUY') {
      return 'bg-emerald-600 text-white';
    }
    if (v === 'HOLD') return 'bg-amber-500 text-white';
    return 'bg-rose-600 text-white';
  };

  return (
    <div className="space-y-5">
      {/* Bookzy Header & Sub-Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            Bookzy Mobile Scout &amp; Trigger Engine
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Instant barcode scouting · 6mo ASR &amp; Sold Days · Top-Tier Triggers · Offline Database
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 bg-white dark:bg-[#161923] border border-slate-200 dark:border-[#232838] rounded-xl p-1 self-start">
          {(
            [
              { id: 'scan', label: 'Scan' },
              { id: 'triggers', label: 'Triggers' },
              { id: 'database', label: 'Database' },
              { id: 'sold', label: 'Sold Today' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                subTab === t.id
                  ? 'bg-brand-600 dark:bg-indigo-500 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1C202E]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: SCAN */}
      {subTab === 'scan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left / Main Scout Card */}
          <div className="lg:col-span-8 space-y-4">
            {/* Search & Scan Bar */}
            <div className="bp-card p-4 space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runLookup(query, { record: true });
                }}
                className="flex flex-wrap sm:flex-nowrap gap-2"
              >
                <div className="flex-1 min-w-[200px] flex items-center bg-slate-100 dark:bg-[#11141D] rounded-xl px-3 py-2 border border-slate-200 dark:border-[#2A3044] focus-within:border-brand-600 dark:focus-within:border-indigo-400 focus-within:bg-white dark:focus-within:bg-[#181C29]">
                  <Search className="h-4 w-4 text-slate-400 dark:text-slate-500 mr-2 shrink-0" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Scan ISBN, ASIN, UPC or search title..."
                    className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={startVoiceSearch}
                    title="Voice-to-text search"
                    className="p-1 text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-indigo-300"
                  >
                    <Mic className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenCamera}
                    title="Open Camera Barcode Scanner"
                    className="p-1 ml-1 text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-indigo-300"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-brand-600 dark:bg-indigo-500 text-white text-sm font-semibold hover:bg-brand-700 dark:hover:bg-indigo-400"
                >
                  Check Book
                </button>
              </form>

              {/* Quick Sample Switcher + Buy Cost & Channel Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase mr-1">
                    Samples:
                  </span>
                  {[
                    { code: '9781491950357', tag: 'DDIA (Buy)' },
                    { code: '9780262046305', tag: 'CLRS' },
                    { code: '9780323555128', tag: 'Restricted' },
                    { code: '9780874775174', tag: 'Reject' },
                  ].map((s) => (
                    <button
                      key={s.code}
                      onClick={() => {
                        setQuery(s.code);
                        setCustomPriceDollars('');
                        void runLookup(s.code, { record: true });
                      }}
                      className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-brand-50 hover:text-brand-700 dark:bg-[#1C202E] dark:hover:bg-indigo-500/20 dark:hover:text-indigo-300 text-[11px] font-medium text-slate-700 dark:text-slate-300"
                    >
                      {s.tag}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${
                      snapshot.settings.offlineDbMode
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                        : 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300'
                    }`}
                  >
                    {snapshot.settings.offlineDbMode ? (
                      <>
                        <WifiOff className="h-3 w-3" /> Database Mode
                      </>
                    ) : (
                      <>
                        <Cloud className="h-3 w-3" /> Cloud Live
                      </>
                    )}
                  </span>
                </div>
              </div>

              {notFoundMsg && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  {notFoundMsg}
                </div>
              )}
            </div>

            {/* Scan Result Card */}
            {scanResult && (
              <div className="bp-card overflow-hidden">
                {/* Decision Banner (Bookzy Style) */}
                <div
                  className={`px-5 py-3 flex flex-wrap items-center justify-between gap-2 ${verdictStyle(
                    scanResult.evaluation.verdict
                  )}`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-lg font-extrabold tracking-wide">
                      {scanResult.evaluation.verdict === 'STRONG_BUY'
                        ? `${channel} - BUY`
                        : scanResult.evaluation.verdict}
                    </span>
                    <span className="text-xs opacity-90 font-medium">
                      · {scanResult.evaluation.matchedRuleName}
                    </span>
                  </div>
                  <div className="text-sm font-bold tabular-nums">
                    Est. Profit:{' '}
                    {scanResult.evaluation.fees.netProfitCents >= 0 ? '+' : ''}
                    {fmtMoney(scanResult.evaluation.fees.netProfitCents)} (
                    {scanResult.evaluation.fees.roiPct}% ROI)
                  </div>
                </div>

                {/* Book Title + 3 Core KPIs */}
                <div className="p-5 space-y-5">
                  <div className="flex gap-4">
                    <div
                      className="w-16 h-22 rounded-lg shrink-0 flex items-center justify-center text-white font-bold text-xs p-2 text-center shadow-sm"
                      style={{ backgroundColor: scanResult.product.coverColor }}
                    >
                      {scanResult.product.binding}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug">
                        {scanResult.product.title}
                      </h2>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {scanResult.product.authors.join(', ')} · {scanResult.product.publisher} (
                        {scanResult.product.publicationYear})
                      </div>
                      <div className="flex flex-wrap gap-2 mt-2 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                        <span className="bg-slate-100 dark:bg-[#1C202E] px-2 py-0.5 rounded">
                          ASIN: {scanResult.product.asin}
                        </span>
                        <span className="bg-slate-100 dark:bg-[#1C202E] px-2 py-0.5 rounded">
                          ISBN-13: {scanResult.product.isbn13}
                        </span>
                        <span className="bg-slate-100 dark:bg-[#1C202E] px-2 py-0.5 rounded">
                          Weight: {scanResult.product.weightOz} oz
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bookzy Core Metric Trio */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bp-tile p-3 text-center">
                      <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                        6mo ASR
                      </div>
                      <div className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                        {fmtCompactRank(scanResult.product.asr6m)}
                      </div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500">
                        Live {fmtCompactRank(scanResult.product.currentRank)}
                      </div>
                    </div>

                    <div className="bp-tile p-3 text-center">
                      <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                        Sold Days (6m)
                      </div>
                      <div className="text-xl font-extrabold text-brand-700 dark:text-indigo-300 mt-0.5 tabular-nums">
                        {scanResult.product.soldDays6m}
                      </div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500">days w/ sales</div>
                    </div>

                    <div className="bp-tile p-3 text-center">
                      <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                        eScore / Velocity
                      </div>
                      <div className="text-xl font-extrabold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
                        {scanResult.product.eScore}/100
                      </div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500">
                        Amz OOS {scanResult.product.amazonOosPct90d}%
                      </div>
                    </div>

                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 p-3 text-center">
                      <div className="text-[11px] font-semibold uppercase text-emerald-700 dark:text-emerald-300">
                        Profit ({channel})
                      </div>
                      <div
                        className={`text-xl font-extrabold mt-0.5 tabular-nums ${
                          scanResult.evaluation.fees.netProfitCents >= 0
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {fmtMoney(scanResult.evaluation.fees.netProfitCents)}
                      </div>
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                        at {fmtMoney(scanResult.evaluation.recommendedListPriceCents)}
                      </div>
                    </div>
                  </div>

                  {/* Bookzy 4-Column Offer Grid: MU | FU | FN | MN */}
                  {offerGrid && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                        <div className="rounded-xl border border-slate-200 dark:border-[#2A3044] dark:bg-[#11141D] p-2.5 min-w-0">
                          <div className="text-xs font-bold text-slate-600 dark:text-slate-400">
                            MU ({offerGrid.mu.count})
                          </div>
                          <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                            {fmtMoney(offerGrid.mu.lowest)}
                          </div>
                        </div>
                        <div className="rounded-xl border-2 border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/15 p-2.5 min-w-0">
                          <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                            FU ({offerGrid.fu.count})
                          </div>
                          <div className="text-sm sm:text-base font-extrabold text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
                            {fmtMoney(offerGrid.fu.lowest)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-200 dark:border-[#2A3044] dark:bg-[#11141D] p-2.5 min-w-0">
                          <div className="text-xs font-bold text-slate-600 dark:text-slate-400">
                            FN ({offerGrid.fn.count})
                          </div>
                          <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                            {fmtMoney(offerGrid.fn.lowest)}
                          </div>
                        </div>
                        <div className="rounded-xl border border-slate-200 dark:border-[#2A3044] dark:bg-[#11141D] p-2.5 min-w-0">
                          <div className="text-xs font-bold text-slate-600 dark:text-slate-400">
                            MN ({offerGrid.mn.count})
                          </div>
                          <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                            {fmtMoney(offerGrid.mn.lowest)}
                          </div>
                        </div>
                      </div>

                      {/* Bottom Buy Box + Amazon Summary Row */}
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-xl bg-slate-100 dark:bg-[#1C202E] p-2.5">
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            6m Avg Used BB
                          </div>
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {fmtMoney(scanResult.product.avgBuyBoxUsed6mCents)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-100 dark:bg-[#1C202E] p-2.5">
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            6m Avg New BB
                          </div>
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {fmtMoney(scanResult.product.avgBuyBoxNew6mCents)}
                          </div>
                        </div>
                        <div className="rounded-xl bg-amber-100 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 p-2.5">
                          <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">Amazon</div>
                          <div className="text-sm font-bold text-amber-900 dark:text-amber-200 tabular-nums">
                            {scanResult.product.series[scanResult.product.series.length - 1]
                              ?.amazonCents
                              ? fmtMoney(
                                  scanResult.product.series[scanResult.product.series.length - 1]
                                    ?.amazonCents
                                )
                              : 'Out of Stock'}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Restricted Warning Banner */}
                  {(scanResult.product.restrictions.newRestricted ||
                    scanResult.product.restrictions.usedRestricted) && (
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <AlertOctagon className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        <div>
                          <div className="text-xs font-bold uppercase text-rose-800 dark:text-rose-300">
                            RESTRICTED ITEM
                          </div>
                          <div className="text-xs text-rose-700 dark:text-rose-200 mt-0.5">
                            New:{' '}
                            <strong>
                              {scanResult.product.restrictions.newRestricted ? 'Restricted' : 'Open'}
                            </strong>{' '}
                            · Used:{' '}
                            <strong>
                              {scanResult.product.restrictions.usedRestricted ? 'Restricted' : 'Open'}
                            </strong>{' '}
                            {scanResult.product.restrictions.reasonMessage &&
                              `— ${scanResult.product.restrictions.reasonMessage}`}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => onRequestUngate(scanResult.product.asin)}
                        disabled={scanResult.product.restrictions.ungateRequested}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:bg-emerald-600"
                      >
                        {scanResult.product.restrictions.ungateRequested
                          ? 'Ungate Requested ✓'
                          : 'Apply Now'}
                      </button>
                    </div>
                  )}

                  {/* Active Inventory & Previous Orders Integration */}
                  {(scanResult.activeMatchingSkus.length > 0 ||
                    scanResult.previousOrders.length > 0) && (
                    <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/25 p-3.5 space-y-1.5 text-xs">
                      <div className="font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                        <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                        Seller Central Sync: Active Stock &amp; Past Orders
                      </div>
                      {scanResult.activeMatchingSkus.map((sku) => (
                        <div key={sku.sku} className="text-indigo-800 dark:text-indigo-300">
                          In Stock SKU <span className="font-mono font-semibold">{sku.sku}</span>:{' '}
                          {sku.qtyAvailable} avail / {sku.qtyInbound} inbound · Priced{' '}
                          <strong>{fmtMoney(sku.currentPriceCents)}</strong> (Age {sku.ageDays}d)
                        </div>
                      ))}
                      {scanResult.previousOrders.map((ord) => (
                        <div key={ord.id} className="text-emerald-800 dark:text-emerald-300 font-medium">
                          Sold Recently ({fmtShortDate(ord.soldAt)}): {ord.channel} at{' '}
                          {fmtMoney(ord.soldPriceCents)} (+{fmtMoney(ord.netProfitCents)} profit)
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Reasons & Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-[#232838]">
                    <div className="text-xs text-slate-600 dark:text-slate-400 space-y-0.5">
                      {scanResult.evaluation.reasons.map((r, i) => (
                        <div key={i}>• {r}</div>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setShowMoreInfo((s) => !s)}
                        className="px-3 py-2 rounded-xl bp-btn-ghost text-xs font-semibold"
                      >
                        {showMoreInfo ? 'Hide Offers' : 'More Info'}
                      </button>
                      <button
                        onClick={() => onOpenInKeepa(scanResult.product.asin)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bp-btn-ghost text-xs font-semibold"
                      >
                        <TrendingUp className="h-3.5 w-3.5 text-brand-600 dark:text-indigo-400" />
                        Keepa Chart
                      </button>
                      <button
                        onClick={() =>
                          onSendToLister(
                            scanResult.product,
                            scanResult.evaluation.recommendedListPriceCents,
                            scanResult.evaluation.fees.buyCostCents
                          )
                        }
                        className="px-4 py-2 rounded-xl bg-brand-600 dark:bg-indigo-500 text-white text-xs font-semibold hover:bg-brand-700 dark:hover:bg-indigo-400"
                      >
                        Send to Rapid Lister →
                      </button>
                    </div>
                  </div>

                  {showMoreInfo && (
                    <div className="pt-3 border-t border-slate-100 dark:border-[#232838] overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="text-slate-400 dark:text-slate-500 uppercase border-b border-slate-100 dark:border-[#232838]">
                            <th className="py-1.5">Seller</th>
                            <th className="py-1.5">Ch</th>
                            <th className="py-1.5">Condition</th>
                            <th className="py-1.5 text-right">Total</th>
                            <th className="py-1.5 text-right">Stock</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-[#202536]">
                          {scanResult.product.offers.map((o) => (
                            <tr key={o.id}>
                              <td className="py-1.5 font-medium text-slate-800 dark:text-slate-200">
                                {o.sellerName} {o.isBuyBoxWinner && '🏆'}
                              </td>
                              <td className="py-1.5 text-slate-600 dark:text-slate-300">{o.channel}</td>
                              <td className="py-1.5 text-slate-600 dark:text-slate-300">{o.condition.replace(/_/g, ' ')}</td>
                              <td className="py-1.5 text-right font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                                {fmtMoney(o.priceCents + o.shippingCents)}
                              </td>
                              <td className="py-1.5 text-right text-slate-600 dark:text-slate-300">{o.stockQty}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right Panel: On-The-Fly Fee Calculator & Recent Scans */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bp-card p-4 space-y-3">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
                <SlidersHorizontal className="h-4 w-4 text-brand-600 dark:text-indigo-400" />
                Live Profit &amp; Fee Simulator
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Buy Cost ($)
                  </label>
                  <input
                    type="number"
                    step="0.50"
                    min="0"
                    value={buyCostDollars}
                    onChange={(e) => setBuyCostDollars(e.target.value)}
                    className="w-full bp-input px-2.5 py-1.5 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Custom Price ($)
                  </label>
                  <input
                    type="number"
                    step="0.50"
                    min="0"
                    placeholder="Auto"
                    value={customPriceDollars}
                    onChange={(e) => setCustomPriceDollars(e.target.value)}
                    className="w-full bp-input px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="flex rounded-lg border border-slate-200 dark:border-[#2A3044] dark:bg-[#11141D] p-0.5">
                  {(['FBA', 'FBM'] as const).map((ch) => (
                    <button
                      key={ch}
                      onClick={() => setChannel(ch)}
                      className={`flex-1 py-1.5 rounded-md font-semibold ${
                        channel === ch
                          ? 'bg-brand-600 dark:bg-indigo-500 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
                <div className="flex rounded-lg border border-slate-200 dark:border-[#2A3044] dark:bg-[#11141D] p-0.5">
                  {(['USED', 'NEW'] as const).map((cd) => (
                    <button
                      key={cd}
                      onClick={() => setCondition(cd)}
                      className={`flex-1 py-1.5 rounded-md font-semibold ${
                        condition === cd
                          ? 'bg-slate-900 dark:bg-slate-700 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {cd}
                    </button>
                  ))}
                </div>
              </div>

              {scanResult && (
                <div className="pt-2 border-t border-slate-100 dark:border-[#232838] space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Target List Price</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {fmtMoney(scanResult.evaluation.fees.salePriceCents)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">15% Referral Fee</span>
                    <span className="text-rose-600 dark:text-rose-400 tabular-nums">
                      -{fmtMoney(scanResult.evaluation.fees.referralFeeCents)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">BMVD Media Closing Fee</span>
                    <span className="text-rose-600 dark:text-rose-400 tabular-nums">
                      -{fmtMoney(scanResult.evaluation.fees.closingFeeCents)}
                    </span>
                  </div>
                  {channel === 'FBA' ? (
                    <>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">FBA Weight Fulfillment</span>
                        <span className="text-rose-600 dark:text-rose-400 tabular-nums">
                          -{fmtMoney(scanResult.evaluation.fees.fulfillmentFeeCents)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Inbound + Prep + Storage</span>
                        <span className="text-rose-600 dark:text-rose-400 tabular-nums">
                          -
                          {fmtMoney(
                            scanResult.evaluation.fees.inboundCostCents +
                              scanResult.evaluation.fees.prepFeeCents +
                              scanResult.evaluation.fees.storageEstCents
                          )}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Shipping Credit</span>
                        <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                          +{fmtMoney(scanResult.evaluation.fees.shippingCreditCents)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">Est. Postage Cost</span>
                        <span className="text-rose-600 dark:text-rose-400 tabular-nums">
                          -{fmtMoney(scanResult.evaluation.fees.fbmShippingCostCents)}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-[#232838] font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    <span>Amazon Net Payout</span>
                    <span>{fmtMoney(scanResult.evaluation.fees.netPayoutCents)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-extrabold tabular-nums">
                    <span className="text-slate-900 dark:text-slate-100">Net Profit</span>
                    <span
                      className={
                        scanResult.evaluation.fees.netProfitCents >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }
                    >
                      {fmtMoney(scanResult.evaluation.fees.netProfitCents)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 dark:text-slate-500">
                    Breakeven sell price: {fmtMoney(scanResult.evaluation.fees.breakevenPriceCents)}
                  </div>
                </div>
              )}
            </div>

            {/* Recent Scan History */}
            <div className="bp-card p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5">
                Recent Scans
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {snapshot.scanHistory.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setQuery(item.isbn13);
                      void runLookup(item.isbn13, { record: false });
                    }}
                    className="w-full text-left rounded-xl border border-slate-100 dark:border-[#232838] p-2.5 hover:bg-slate-50 dark:hover:bg-[#1C202E] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {item.title}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                        {item.isbn13} · {item.mode}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 tabular-nums ${
                        item.verdict === 'STRONG_BUY' || item.verdict === 'BUY'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : item.verdict === 'HOLD'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                      }`}
                    >
                      {fmtMoney(item.netProfitCents)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TRIGGERS LIST & EDITOR (Bookzy Style) */}
      {subTab === 'triggers' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Top-Tier Triggers ({snapshot.triggers.length})
            </h2>
            <button
              onClick={() =>
                setEditingTrigger({
                  id: `trg-${Date.now()}`,
                  name: 'Custom Book Trigger',
                  enabled: true,
                  minRank: 1,
                  maxRank: 500_000,
                  minSoldDays6m: 10,
                  minProfitCents: 500,
                  minRoiPct: 50,
                  maxBuyCostCents: 2000,
                  allowAmazonOnListing: true,
                  targetChannel: 'FBA',
                  targetCondition: 'USED',
                  verdictOnMatch: 'BUY',
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-600 dark:bg-indigo-500 text-white text-xs font-semibold hover:bg-brand-700 dark:hover:bg-indigo-400"
            >
              <Plus className="h-4 w-4" /> New Trigger
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {snapshot.triggers.map((trg, idx) => {
              const headerColor =
                trg.targetChannel === 'FBA'
                  ? 'bg-emerald-600'
                  : idx % 2 === 1
                    ? 'bg-orange-500'
                    : 'bg-slate-700';
              return (
                <div
                  key={trg.id}
                  className="bp-card overflow-hidden"
                >
                  <div className={`${headerColor} text-white px-4 py-2.5 flex items-center justify-between`}>
                    <span className="font-bold text-sm">
                      {idx + 1} | {trg.name}
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={trg.enabled}
                        onChange={() => onSaveTrigger({ ...trg, enabled: !trg.enabled })}
                        className="rounded"
                      />
                      <span>{trg.enabled ? 'ON' : 'OFF'}</span>
                    </label>
                  </div>
                  <div className="p-4 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-slate-400 dark:text-slate-500">Channel &amp; Condition</div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {trg.targetChannel} · {trg.targetCondition} ({trg.verdictOnMatch})
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 dark:text-slate-500">Target Profit / ROI</div>
                      <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {fmtMoney(trg.minProfitCents)} · {trg.minRoiPct}%+
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 dark:text-slate-500">6mo ASR Limits</div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        {fmtCompactRank(trg.minRank)} – {fmtCompactRank(trg.maxRank)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400 dark:text-slate-500">Min Sold Days</div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">{trg.minSoldDays6m} days</div>
                    </div>
                  </div>
                  <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#11141D] border-t border-slate-100 dark:border-[#232838] flex justify-end gap-2">
                    <button
                      onClick={() => setEditingTrigger(trg)}
                      className="px-3 py-1 rounded-lg bp-btn-ghost text-xs font-semibold"
                    >
                      Edit Rule
                    </button>
                    <button
                      onClick={() => onDeleteTrigger(trg.id)}
                      className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15"
                      aria-label="Delete trigger"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {editingTrigger && (
            <div className="bp-card border-2 border-brand-500 dark:border-indigo-400 p-5 space-y-4">
              <div className="font-bold text-slate-900 dark:text-slate-100">Edit Trigger: {editingTrigger.name}</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Trigger Name</label>
                  <input
                    type="text"
                    value={editingTrigger.name}
                    onChange={(e) =>
                      setEditingTrigger({ ...editingTrigger, name: e.target.value })
                    }
                    className="w-full bp-input px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Target Channel</label>
                  <select
                    value={editingTrigger.targetChannel}
                    onChange={(e) =>
                      setEditingTrigger({
                        ...editingTrigger,
                        targetChannel: e.target.value as FulfillmentChannel,
                      })
                    }
                    className="w-full bp-select px-3 py-2"
                  >
                    <option value="FBA">FBA</option>
                    <option value="FBM">FBM</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Min Profit ($)</label>
                  <input
                    type="number"
                    step="0.50"
                    value={(editingTrigger.minProfitCents / 100).toFixed(2)}
                    onChange={(e) =>
                      setEditingTrigger({
                        ...editingTrigger,
                        minProfitCents: Math.round((parseFloat(e.target.value) || 0) * 100),
                      })
                    }
                    className="w-full bp-input px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Min ASR ({minAsrUnit})
                  </label>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      value={
                        minAsrUnit === 'M'
                          ? editingTrigger.minRank / 1_000_000
                          : editingTrigger.minRank / 1_000
                      }
                      onChange={(e) => {
                        const v = parseFloat(e.target.value) || 0;
                        setEditingTrigger({
                          ...editingTrigger,
                          minRank: Math.max(1, Math.round(v * (minAsrUnit === 'M' ? 1_000_000 : 1_000))),
                        });
                      }}
                      className="flex-1 bp-input px-3 py-2"
                    />
                    {(['K', 'M'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setMinAsrUnit(u)}
                        className={`px-2.5 rounded-lg border font-bold ${
                          minAsrUnit === u
                            ? 'bg-brand-600 dark:bg-indigo-500 text-white border-brand-600 dark:border-indigo-500'
                            : 'bp-btn-ghost'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Max ASR ({maxAsrUnit})
                  </label>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      value={
                        maxAsrUnit === 'M'
                          ? editingTrigger.maxRank / 1_000_000
                          : editingTrigger.maxRank / 1_000
                      }
                      onChange={(e) => {
                        const v = parseFloat(e.target.value) || 0;
                        setEditingTrigger({
                          ...editingTrigger,
                          maxRank: Math.max(1, Math.round(v * (maxAsrUnit === 'M' ? 1_000_000 : 1_000))),
                        });
                      }}
                      className="flex-1 bp-input px-3 py-2"
                    />
                    {(['K', 'M'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setMaxAsrUnit(u)}
                        className={`px-2.5 rounded-lg border font-bold ${
                          maxAsrUnit === u
                            ? 'bg-brand-600 dark:bg-indigo-500 text-white border-brand-600 dark:border-indigo-500'
                            : 'bp-btn-ghost'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Min Sold Days (6m)
                  </label>
                  <input
                    type="number"
                    value={editingTrigger.minSoldDays6m}
                    onChange={(e) =>
                      setEditingTrigger({
                        ...editingTrigger,
                        minSoldDays6m: Math.max(0, parseInt(e.target.value, 10) || 0),
                      })
                    }
                    className="w-full bp-input px-3 py-2"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setEditingTrigger(null)}
                  className="px-4 py-2 rounded-xl bp-btn-ghost text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    await onSaveTrigger(editingTrigger);
                    setEditingTrigger(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-brand-600 dark:bg-indigo-500 text-white text-xs font-semibold hover:bg-brand-700 dark:hover:bg-indigo-400"
                >
                  Save Trigger
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DATABASE MODE (Bookzy Offline Database) */}
      {subTab === 'database' && (
        <div className="bp-card p-6 max-w-xl mx-auto text-center space-y-5">
          <div className="mx-auto h-16 w-16 rounded-2xl bg-brand-50 dark:bg-indigo-500/15 flex items-center justify-center">
            <Database className="h-8 w-8 text-brand-600 dark:text-indigo-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Offline Scouting Database Mode</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Cache full ISBN/ASIN pricing, 6-month ASR, and Sold Days locally for ultra-fast
              sub-10ms scanning in basements, book sales, and dead zones without internet.
            </p>
          </div>
          <div className="bp-tile p-4 text-xs space-y-2 text-left">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Last Download</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {new Date(snapshot.settings.offlineDbSyncedAt).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Cached Titles</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {snapshot.catalog.length} catalog records + 365d series
              </span>
            </div>
            <div className="flex justify-between items-center pt-1">
              <span className="text-slate-500 dark:text-slate-400">Active Search Mode</span>
              <button
                onClick={() => onToggleOfflineDb(!snapshot.settings.offlineDbMode)}
                className={`px-3 py-1 rounded-full font-bold ${
                  snapshot.settings.offlineDbMode
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                }`}
              >
                {snapshot.settings.offlineDbMode ? 'OFFLINE DATABASE ACTIVE' : 'LIVE CLOUD ACTIVE'}
              </button>
            </div>
          </div>
          <button
            onClick={onSyncOfflineDb}
            className="w-full py-2.5 rounded-xl bg-brand-600 dark:bg-indigo-500 text-white text-sm font-semibold hover:bg-brand-700 dark:hover:bg-indigo-400"
          >
            Download / Sync Database Snapshot
          </button>
        </div>
      )}

      {/* TAB 4: SOLD TODAY (Bookzy Daily Sales) */}
      {subTab === 'sold' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="bp-card p-4 text-center">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Sold Today</div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {fmtMoney(soldSummary.total)}
              </div>
            </div>
            <div className="bp-card p-4 text-center">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Average</div>
              <div className="text-2xl font-extrabold text-brand-700 dark:text-indigo-300 mt-1 tabular-nums">
                {fmtMoney(soldSummary.avg)}
              </div>
            </div>
            <div className="bp-card p-4 text-center">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Qty</div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">{soldSummary.qty}</div>
            </div>
          </div>

          <div className="bp-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2 text-xs">
                {(['ALL', 'FBA', 'FBM'] as const).map((ch) => (
                  <button
                    key={ch}
                    onClick={() => setSoldFilterChannel(ch)}
                    className={`px-3 py-1.5 rounded-lg font-semibold ${
                      soldFilterChannel === ch
                        ? 'bg-brand-600 dark:bg-indigo-500 text-white'
                        : 'bg-slate-100 text-slate-600 dark:bg-[#1C202E] dark:text-slate-300'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
              <select
                value={soldSort}
                onChange={(e) => setSoldSort(e.target.value as typeof soldSort)}
                className="bp-select px-3 py-1.5 text-xs font-semibold"
              >
                <option value="recent">Sort: Most Recent</option>
                <option value="price">Sort: Highest Sale Price</option>
                <option value="profit">Sort: Highest Profit</option>
              </select>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#202536]">
              {soldSummary.items.map((item) => (
                <div key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">{item.title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {item.sku} · {item.channel} {item.condition.replace('USED_', '')} · Order{' '}
                      {item.orderId}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right tabular-nums">
                      <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                        {fmtMoney(item.soldPriceCents)}
                      </div>
                      <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        +{fmtMoney(item.netProfitCents)} net
                      </div>
                    </div>
                    <button
                      onClick={() => onOpenInKeepa(item.asin)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bp-btn-ghost text-xs font-semibold text-brand-700 dark:text-indigo-300"
                    >
                      <DollarSign className="h-3.5 w-3.5" />
                      view details &gt;
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
