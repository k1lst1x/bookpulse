import React, { useState } from 'react';
import { GitBranch, Volume2, VolumeX } from 'lucide-react';
import { calculateBookFees, type BookProduct } from '@bookpulse/core';
import type { WorkspaceSnapshot } from '../lib/provider';
import { fmtCompactRank, fmtMoney } from '../lib/format';

type SortBucket = 'FBA' | 'FBM' | 'SBYB' | 'RECYCLE';

interface SortLogEntry {
  id: string;
  title: string;
  asin: string;
  bucket: SortBucket;
  valueCents: number;
  reason: string;
}

export const SorterPage: React.FC<{ snapshot: WorkspaceSnapshot }> = ({ snapshot }) => {
  const [query, setQuery] = useState('');
  const [soundOn, setSoundOn] = useState(true);
  const [sbybRatePct, setSbybRatePct] = useState(35);
  const [lastDecision, setLastDecision] = useState<SortLogEntry | null>(null);
  const [sessionLogs, setSessionLogs] = useState<SortLogEntry[]>([]);

  const playTone = (bucket: SortBucket) => {
    if (!soundOn) return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value =
        bucket === 'FBA' ? 880 : bucket === 'FBM' ? 660 : bucket === 'SBYB' ? 520 : 220;
      gain.gain.value = 0.08;
      osc.start();
      osc.stop(ctx.currentTime + 0.14);
    } catch {
      // Ignore audio lock
    }
  };

  const routeBook = (book: BookProduct) => {
    const fbaFees = calculateBookFees({
      salePriceCents: book.avgBuyBoxUsed6mCents,
      buyCostCents: snapshot.settings.defaultBuyCostCents,
      weightOz: book.weightOz,
      dimensionsIn: book.dimensionsIn,
      channel: 'FBA',
      settings: snapshot.settings,
    });
    const fbmFees = calculateBookFees({
      salePriceCents: book.avgBuyBoxUsed6mCents,
      buyCostCents: snapshot.settings.defaultBuyCostCents,
      weightOz: book.weightOz,
      dimensionsIn: book.dimensionsIn,
      channel: 'FBM',
      settings: snapshot.settings,
    });

    const sbybOfferCents = Math.round((book.avgBuyBoxUsed6mCents * sbybRatePct) / 100);
    let bucket: SortBucket = 'RECYCLE';
    let valueCents = 0;
    let reason = `Low demand (ASR ${fmtCompactRank(book.asr6m)}) or negative margin`;

    if (book.restrictions.usedRestricted && book.restrictions.newRestricted) {
      bucket = sbybOfferCents >= 500 ? 'SBYB' : 'RECYCLE';
      valueCents = bucket === 'SBYB' ? sbybOfferCents : 0;
      reason =
        bucket === 'SBYB'
          ? 'Restricted on Amazon — routed to SBYB buyback partner'
          : 'Restricted & low buyback value — recycle';
    } else if (fbaFees.netProfitCents >= 450 && book.asr6m <= 750_000) {
      bucket = 'FBA';
      valueCents = fbaFees.netProfitCents;
      reason = `Strong FBA net profit (${fmtMoney(fbaFees.netProfitCents)}) & ${book.soldDays6m} Sold Days`;
    } else if (fbmFees.netProfitCents >= 650 && book.weightOz >= 48) {
      bucket = 'FBM';
      valueCents = fbmFees.netProfitCents;
      reason = `Heavy item (${book.weightOz} oz) more profitable via FBM (${fmtMoney(fbmFees.netProfitCents)})`;
    } else if (sbybOfferCents >= 400 && book.asr6m <= 400_000) {
      bucket = 'SBYB';
      valueCents = sbybOfferCents;
      reason = `Guaranteed SBYB buyback payout ${fmtMoney(sbybOfferCents)}`;
    }

    const entry: SortLogEntry = {
      id: `SRT-${Date.now()}`,
      title: book.title,
      asin: book.asin,
      bucket,
      valueCents,
      reason,
    };
    setLastDecision(entry);
    setSessionLogs((prev) => [entry, ...prev].slice(0, 40));
    playTone(bucket);
  };

  const bucketStyle = (b: SortBucket) => {
    switch (b) {
      case 'FBA':
        return 'bg-emerald-600 text-white';
      case 'FBM':
        return 'bg-indigo-600 text-white';
      case 'SBYB':
        return 'bg-amber-500 text-white';
      case 'RECYCLE':
      default:
        return 'bg-rose-600 text-white';
    }
  };

  const counts = {
    FBA: sessionLogs.filter((l) => l.bucket === 'FBA').length,
    FBM: sessionLogs.filter((l) => l.bucket === 'FBM').length,
    SBYB: sessionLogs.filter((l) => l.bucket === 'SBYB').length,
    RECYCLE: sessionLogs.filter((l) => l.bucket === 'RECYCLE').length,
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            Bookz Pro Sorter &amp; SBYB Routing
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            High-speed intake routing into FBA, FBM, Sell-Back-Your-Book (SBYB), or Recycle bins
          </p>
        </div>
        <button
          onClick={() => setSoundOn((s) => !s)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bp-btn-ghost text-xs font-semibold"
        >
          {soundOn ? <Volume2 className="h-4 w-4 text-brand-600 dark:text-indigo-400" /> : <VolumeX className="h-4 w-4" />}
          Audio Cues: {soundOn ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Quick Sort Bar */}
      <div className="bp-card p-4 space-y-3">
        <div className="flex flex-wrap gap-3 items-center">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = query.trim().toLowerCase();
              const found =
                snapshot.catalog.find(
                  (b) =>
                    b.isbn13 === clean ||
                    b.asin.toLowerCase() === clean ||
                    b.title.toLowerCase().includes(clean)
                ) ?? snapshot.catalog[0];
              if (found) routeBook(found);
              setQuery('');
            }}
            className="flex-1 min-w-[220px] flex gap-2"
          >
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Scan barcode or enter ISBN/ASIN to sort..."
              className="flex-1 bp-input px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-brand-600 dark:bg-indigo-500 text-white text-sm font-semibold hover:bg-brand-700 dark:hover:bg-indigo-400"
            >
              Route Book
            </button>
          </form>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-semibold">SBYB Offer %:</span>
            <input
              type="number"
              min="10"
              max="70"
              value={sbybRatePct}
              onChange={(e) => setSbybRatePct(Number(e.target.value) || 35)}
              className="w-16 bp-input px-2 py-1.5 text-center font-semibold"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {snapshot.catalog.slice(0, 6).map((b) => (
            <button
              key={b.asin}
              onClick={() => routeBook(b)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-brand-50 dark:bg-[#1C202E] dark:hover:bg-indigo-500/20 text-xs font-medium text-slate-700 dark:text-slate-200 truncate max-w-[220px]"
            >
              Sort: {b.title}
            </button>
          ))}
        </div>
      </div>

      {/* Visual Flash Bucket Output */}
      {lastDecision && (
        <div className={`rounded-2xl p-6 shadow-sm ${bucketStyle(lastDecision.bucket)}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <GitBranch className="h-8 w-8" />
              <div>
                <div className="text-xs uppercase font-bold opacity-85">Assigned Bin</div>
                <div className="text-3xl font-extrabold tracking-tight">{lastDecision.bucket}</div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs uppercase font-bold opacity-85">Est. Value</div>
              <div className="text-2xl font-extrabold tabular-nums">{fmtMoney(lastDecision.valueCents)}</div>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-white/20 text-sm">
            <div className="font-bold">{lastDecision.title}</div>
            <div className="text-xs opacity-90 mt-0.5">{lastDecision.reason}</div>
          </div>
        </div>
      )}

      {/* Session Throughput Counts */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(['FBA', 'FBM', 'SBYB', 'RECYCLE'] as const).map((b) => (
          <div key={b} className="bp-card p-4 text-center">
            <div className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">{b} Bin</div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">{counts[b]}</div>
          </div>
        ))}
      </div>

      {sessionLogs.length > 0 && (
        <div className="bp-card p-4">
          <div className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400 mb-2">
            Sorting Session History ({sessionLogs.length})
          </div>
          <div className="divide-y divide-slate-100 dark:divide-[#202536] text-xs">
            {sessionLogs.map((l) => (
              <div key={l.id} className="py-2 flex items-center justify-between gap-2">
                <div className="truncate font-medium text-slate-800 dark:text-slate-200">{l.title}</div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-semibold text-slate-600 dark:text-slate-300 tabular-nums">{fmtMoney(l.valueCents)}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${bucketStyle(l.bucket)}`}>
                    {l.bucket}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
