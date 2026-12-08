import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BadgeCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  DollarSign,
  Play,
  Plus,
  Share2,
  ShieldAlert,
  Star,
  TrendingUp,
} from 'lucide-react';
import type { DashboardTask } from '@bookpulse/core';
import type { NavTab } from '../components/Layout';
import type { WorkspaceSnapshot } from '../lib/provider';
import { fmtCompactMoney, fmtCompactRank, fmtMoney } from '../lib/format';

interface DashboardPageProps {
  snapshot: WorkspaceSnapshot;
  onNavigate: (tab: NavTab, filterTag?: string) => void;
  onAddTask: (input: {
    title: string;
    category: DashboardTask['category'];
    priority: DashboardTask['priority'];
  }) => Promise<void>;
  onToggleTask: (id: string) => Promise<void>;
  onRunReprice: () => void;
  repricerRunning: boolean;
}

interface DonutSlice {
  key: string;
  label: string;
  value: number;
  color: string;
}

const BasisSwitch: React.FC<{
  value: 'units' | 'skus';
  onChange: (next: 'units' | 'skus') => void;
  label: string;
}> = ({ value, onChange, label }) => (
  <div
    role="group"
    aria-label={label}
    className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-[#161D29] border border-slate-200/80 dark:border-[#243043] p-0.5 text-[10px] font-semibold"
  >
    {(['units', 'skus'] as const).map((opt) => (
      <button
        key={opt}
        type="button"
        aria-pressed={value === opt}
        onClick={() => onChange(opt)}
        className={`px-2 py-0.5 rounded-md uppercase transition-all ${
          value === opt
            ? 'bg-white dark:bg-[#0D1117] text-sky-700 dark:text-sky-300 shadow-2xs'
            : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
        }`}
      >
        {opt}
      </button>
    ))}
  </div>
);

const DonutRing: React.FC<{
  slices: DonutSlice[];
  centerValue: string;
  centerLabel: string;
}> = ({ slices, centerValue, centerLabel }) => {
  const total = slices.reduce((s, item) => s + item.value, 0);
  const radius = 44;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    if (total <= 0) return [];
    let accOffset = 0;
    return slices
      .filter((s) => s.value > 0)
      .map((slice) => {
        const fraction = slice.value / total;
        const dash = fraction * circumference;
        const gap = slices.filter((s) => s.value > 0).length > 1 ? Math.min(3, dash * 0.15) : 0;
        const seg = {
          ...slice,
          strokeDasharray: `${Math.max(1, dash - gap).toFixed(2)} ${(circumference - Math.max(1, dash - gap)).toFixed(2)}`,
          strokeDashoffset: (-accOffset).toFixed(2),
        };
        accOffset += dash;
        return seg;
      });
  }, [slices, total, circumference]);

  return (
    <div className="flex items-center gap-3 xl:gap-4">
      <div className="relative h-24 w-24 xl:h-28 xl:w-28 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
          <circle
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            strokeWidth="10"
            className="stroke-slate-100 dark:stroke-[#1C2535]"
          />
          {segments.map((seg) => (
            <circle
              key={seg.key}
              cx="56"
              cy="56"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={seg.strokeDasharray}
              strokeDashoffset={seg.strokeDashoffset}
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
          <span className="text-xs xl:text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums leading-tight">
            {centerValue}
          </span>
          <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
            ({centerLabel})
          </span>
        </div>
      </div>

      <div className="flex-1 min-w-0 space-y-2 text-[11px] xl:text-xs">
        {slices.map((slice) => {
          const pct = total > 0 ? Math.round((slice.value / total) * 100) : 0;
          return (
            <div key={slice.key} className="flex items-center gap-1.5 min-w-0">
              <span className="w-8 text-right text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                ({pct}%)
              </span>
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: slice.color }}
              />
              <span className="text-slate-700 dark:text-slate-200 font-medium whitespace-nowrap">
                {slice.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const StackedMetricRow: React.FC<{
  label: string;
  count: number;
  total: number;
  barClass: string;
  trackClass?: string;
  onClick?: () => void;
}> = ({ label, count, total, barClass, trackClass = 'bg-slate-100 dark:bg-[#1C2535]', onClick }) => {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  const content = (
    <div className="space-y-1 text-xs w-full">
      <div className="flex items-center justify-between gap-2">
        <span className="text-slate-600 dark:text-slate-300 font-medium">{label}</span>
        <span className="font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
          {count} <span className="text-slate-400 dark:text-slate-500 font-normal">({pct}%)</span>
        </span>
      </div>
      <div className={`w-full h-1.5 rounded-full ${trackClass} overflow-hidden`}>
        <div
          className={`h-full rounded-full transition-all duration-300 ${barClass}`}
          style={{ width: `${Math.max(count > 0 ? 4 : 0, Math.min(100, pct))}%` }}
        />
      </div>
    </div>
  );

  if (!onClick) return content;
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left py-1 px-1.5 -mx-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-[#161D29] transition-colors"
    >
      {content}
    </button>
  );
};

function formatRelativeTime(iso: string | null): string {
  if (!iso) return '—';
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  snapshot,
  onNavigate,
  onAddTask,
  onToggleTask,
  onRunReprice,
  repricerRunning,
}) => {
  const { dashboard, tasks, soldToday, repriceAudit } = snapshot;

  const [salesWeekOffset, setSalesWeekOffset] = useState(0);
  const [salesMetric, setSalesMetric] = useState<'revenue' | 'profit'>('revenue');
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [ageBasis, setAgeBasis] = useState<'units' | 'skus'>('units');
  const [asrBasis, setAsrBasis] = useState<'units' | 'skus'>('units');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskCategory, setTaskCategory] = useState<DashboardTask['category']>('REPRICING');
  const [taskPriority, setTaskPriority] = useState<DashboardTask['priority']>('MEDIUM');

  // 7-Day Sales window calculation
  const allSales = dashboard.dailySales ?? [];
  const totalWeeks = Math.max(1, Math.ceil(allSales.length / 7));
  const clampedOffset = Math.min(salesWeekOffset, totalWeeks - 1);
  const windowEnd = Math.max(7, allSales.length - clampedOffset * 7);
  const windowStart = Math.max(0, windowEnd - 7);
  const salesWindow = allSales.slice(windowStart, windowEnd);

  const windowTotalCents = salesWindow.reduce((s, d) => s + d.revenueCents, 0);
  const windowProfitCents = salesWindow.reduce((s, d) => s + d.profitCents, 0);
  const windowUnits = salesWindow.reduce((s, d) => s + d.units, 0);
  const windowAvgUnitCents = windowUnits > 0 ? Math.round(windowTotalCents / windowUnits) : 0;
  const windowMarginPct =
    windowTotalCents > 0 ? Math.round((windowProfitCents / windowTotalCents) * 100) : 0;

  const dayValue = (d: (typeof salesWindow)[number]) =>
    salesMetric === 'revenue' ? d.revenueCents : d.profitCents;
  const maxDayMetricCents = Math.max(3000, ...salesWindow.map(dayValue));
  const tickStep = salesMetric === 'revenue' ? 40 : 20;
  const yMaxDollars = Math.ceil(maxDayMetricCents / 100 / tickStep) * tickStep || 120;
  const yTicks = [
    yMaxDollars,
    Math.round(yMaxDollars * 0.75),
    Math.round(yMaxDollars * 0.5),
    Math.round(yMaxDollars * 0.25),
    0,
  ];
  const avgDayMetricCents =
    salesWindow.length > 0
      ? Math.round(salesWindow.reduce((s, d) => s + dayValue(d), 0) / salesWindow.length)
      : 0;
  const avgLinePct = Math.min(96, Math.max(4, Math.round((avgDayMetricCents / (yMaxDollars * 100)) * 100)));

  const activeDay = hoveredDayIdx !== null ? salesWindow[hoveredDayIdx] : null;
  const todayMarginPct =
    dashboard.financials.todayRevenueCents > 0
      ? Math.round(
          (dashboard.financials.todayProfitCents / dashboard.financials.todayRevenueCents) * 100
        )
      : 0;

  // Inventory Overview proportional bars
  const maxAvgBar = Math.max(1, dashboard.financials.avgPriceCents);
  const maxTotalBar = Math.max(1, dashboard.financials.totalPriceCents);
  const avgPayoutRatio = Math.min(
    100,
    Math.round((dashboard.financials.avgPayoutCents / maxAvgBar) * 100)
  );
  const totalPayoutRatio = Math.min(
    100,
    Math.round((dashboard.financials.totalPayoutCents / maxTotalBar) * 100)
  );

  // Age Report Donut
  const ageCounts = ageBasis === 'units' ? dashboard.ageReport.byUnits : dashboard.ageReport.bySkus;
  const avgAgeDays =
    ageBasis === 'units' ? dashboard.ageReport.avgAgeDaysUnits : dashboard.ageReport.avgAgeDaysSkus;
  const ageSlices: DonutSlice[] = [
    { key: '0-6m', label: '0–6 Months', value: ageCounts['0-6m'], color: '#10b981' },
    { key: '6-12m', label: '6–12 Months', value: ageCounts['6-12m'], color: '#f59e0b' },
    { key: '12m+', label: '12+ Months', value: ageCounts['12m+'], color: '#ef4444' },
  ];

  // ASR Report Donut
  const asrCounts = asrBasis === 'units' ? dashboard.asrReport.byUnits : dashboard.asrReport.bySkus;
  const avgAsrVal =
    asrBasis === 'units' ? dashboard.asrReport.avgAsrUnits : dashboard.asrReport.avgAsrSkus;
  const asrSlices: DonutSlice[] = [
    { key: '0-500k', label: '0–500K', value: asrCounts['0-500k'], color: '#0ea5e9' },
    { key: '500k-1m', label: '500K–1M', value: asrCounts['500k-1m'], color: '#10b981' },
    { key: '1m-2m', label: '1M–2M', value: asrCounts['1m-2m'], color: '#f59e0b' },
    { key: '2m+', label: '2M+', value: asrCounts['2m+'], color: '#ef4444' },
  ];

  const activeSkusCount = Math.max(1, dashboard.minMaxReport.activeSkus);
  const eligibleRefundsCount = snapshot.refundClaims.filter((c) => c.status === 'ELIGIBLE').length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            Inventory &amp; Sales Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Daily sales velocity, Min/Max protection, Buy Box share, ASR &amp; inventory age telemetry
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onNavigate('scout')}
            className="px-3 py-1.5 rounded-lg bp-btn-ghost text-xs font-semibold"
          >
            Open Mobile Scout
          </button>
          <button
            onClick={() => onNavigate('keepa')}
            className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-sky-600 to-teal-600 dark:from-sky-500 dark:to-emerald-500 text-white text-xs font-semibold hover:opacity-95 shadow-xs"
          >
            Product Finder
          </button>
        </div>
      </div>

      {/* Top Executive KPI Strip (BookPulse Signature Hierarchy) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* KPI 1: Today's Sales & Profit */}
        <button
          type="button"
          onClick={() => onNavigate('scout')}
          className="bp-card p-4 text-left hover:border-sky-400/70 dark:hover:border-sky-400/50 transition-colors flex flex-col justify-between gap-2.5"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Today&apos;s Sales
            </span>
            <span className="h-7 w-7 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-1.5">
            <span className="text-xl xl:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
              {fmtMoney(dashboard.financials.todayRevenueCents)}
            </span>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 tabular-nums whitespace-nowrap">
              +{fmtMoney(dashboard.financials.todayProfitCents)} ({todayMarginPct}%)
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {dashboard.financials.todayUnits} units · Avg {fmtMoney(dashboard.financials.avgSoldPriceCents)}
          </div>
        </button>

        {/* KPI 2: Buy Box Share */}
        <button
          type="button"
          onClick={() => onNavigate('repricer')}
          className="bp-card p-4 text-left hover:border-emerald-400/70 dark:hover:border-emerald-400/50 transition-colors flex flex-col justify-between gap-2.5"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Buy Box Share
            </span>
            <span className="h-7 w-7 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Star className="h-4 w-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {dashboard.buyBoxReport.winPct}%
            </span>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {dashboard.buyBoxReport.winCount} of {activeSkusCount} SKUs
            </span>
          </div>
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#1C2535] overflow-hidden flex">
              <div
                className="h-full bg-emerald-500 dark:bg-emerald-400"
                style={{ width: `${dashboard.buyBoxReport.winPct}%` }}
              />
              <div
                className="h-full bg-amber-500 dark:bg-amber-400"
                style={{ width: `${dashboard.buyBoxReport.lostPct}%` }}
              />
              <div
                className="h-full bg-slate-400 dark:bg-slate-600"
                style={{ width: `${dashboard.buyBoxReport.noBuyBoxPct}%` }}
              />
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {dashboard.buyBoxReport.winCount} Win · {dashboard.buyBoxReport.lostCount} Lost ·{' '}
              {dashboard.buyBoxReport.noBuyBoxCount} No BB
            </div>
          </div>
        </button>

        {/* KPI 3: Active Catalog Valuation */}
        <button
          type="button"
          onClick={() => onNavigate('stock')}
          className="bp-card p-4 text-left hover:border-teal-400/70 dark:hover:border-teal-400/50 transition-colors flex flex-col justify-between gap-2.5"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Catalog Valuation
            </span>
            <span className="h-7 w-7 rounded-lg bg-teal-50 dark:bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <DollarSign className="h-4 w-4" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-1.5">
            <span className="text-xl xl:text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
              {fmtCompactMoney(dashboard.financials.totalPriceCents)}
            </span>
            <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums whitespace-nowrap">
              {fmtCompactMoney(dashboard.financials.totalPayoutCents)} Payout
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {dashboard.inventoryUnits.active} Active · {dashboard.inventoryUnits.reserved} Res ·{' '}
            {dashboard.inventoryUnits.inbound} Inb
          </div>
        </button>

        {/* KPI 4: Action Alerts & Recovery */}
        <div className="bp-card p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between w-full">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Alerts &amp; Recovery
            </span>
            <span className="h-7 w-7 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {dashboard.health.highPriceErrors + dashboard.health.belowPayoutCount}{' '}
              <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">alerts</span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('refunds')}
              className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline tabular-nums"
            >
              +{fmtMoney(dashboard.financials.recoverableCents)} Refund
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
            <button
              type="button"
              onClick={() => onNavigate('stock', 'HIGH_PRICE_ALERT')}
              className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300 hover:opacity-80 tabular-nums"
            >
              {dashboard.health.highPriceErrors} High
            </button>
            <button
              type="button"
              onClick={() => onNavigate('stock', 'BELOW_PAYOUT_LIMIT')}
              className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300 hover:opacity-80 tabular-nums"
            >
              {dashboard.health.belowPayoutCount} Low
            </button>
            <button
              type="button"
              onClick={() => onNavigate('stock', 'AGING_180_PLUS')}
              className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 dark:bg-[#1C2535] dark:text-slate-300 hover:opacity-80 tabular-nums"
            >
              {dashboard.ageReport.bySkus['6-12m'] + dashboard.ageReport.bySkus['12m+']} Aging
            </button>
          </div>
        </div>
      </div>

      {/* ================= ROW 1: Primary Asymmetric Command Center (5 + 7) ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* LEFT (5 cols): 7 DAYS SALES & MARGIN Interactive Flagship Chart */}
        <div className="lg:col-span-5 bp-card p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                7 Days Sales
              </h2>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 min-h-[16px]">
                {activeDay
                  ? `${activeDay.label}: ${fmtMoney(activeDay.revenueCents)} · ${activeDay.units} units (+${fmtMoney(activeDay.profitCents)})`
                  : clampedOffset === 0
                    ? 'Trailing 7 days (hover bar for details)'
                    : 'Previous 7-day period'}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Unique Revenue / Profit Toggle */}
              <div
                role="group"
                aria-label="Sales chart metric"
                className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-[#161D29] border border-slate-200/80 dark:border-[#243043] p-0.5 text-[10px] font-semibold"
              >
                {(['revenue', 'profit'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={salesMetric === m}
                    onClick={() => setSalesMetric(m)}
                    className={`px-2 py-0.5 rounded-md capitalize transition-all ${
                      salesMetric === m
                        ? 'bg-white dark:bg-[#0D1117] text-sky-700 dark:text-sky-300 shadow-2xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <button
                type="button"
                aria-label="Previous 7 days"
                disabled={clampedOffset >= totalWeeks - 1}
                onClick={() => {
                  setHoveredDayIdx(null);
                  setSalesWeekOffset((o) => Math.min(totalWeeks - 1, o + 1));
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-[#1C2535] disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next 7 days"
                disabled={clampedOffset === 0}
                onClick={() => {
                  setHoveredDayIdx(null);
                  setSalesWeekOffset((o) => Math.max(0, o - 1));
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-[#1C2535] disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Chart Body */}
          <div className="space-y-2 flex-1 flex flex-col justify-end">
            <div className="flex gap-2 items-stretch h-48 sm:h-52">
              <div className="flex flex-col justify-between text-[10px] text-slate-400 dark:text-slate-500 tabular-nums py-1 text-right w-7 shrink-0">
                {yTicks.map((t) => (
                  <span key={t}>${t}</span>
                ))}
              </div>
              <div className="flex-1 relative flex items-end gap-1.5 border-b border-slate-100 dark:border-[#1E2736] pb-0.5">
                {/* Grid Guides */}
                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none py-1">
                  {yTicks.slice(0, -1).map((t) => (
                    <div
                      key={t}
                      className="w-full border-t border-dashed border-slate-100 dark:border-[#1B2331]"
                    />
                  ))}
                  <div />
                </div>

                {/* Average Benchmark Reference Line */}
                {avgDayMetricCents > 0 && (
                  <div
                    className="absolute inset-x-0 pointer-events-none z-20 border-t border-dashed border-sky-500/50 dark:border-sky-400/50 flex justify-end"
                    style={{ bottom: `${avgLinePct}%` }}
                  >
                    <span className="-translate-y-4 px-1.5 py-0.5 rounded bg-sky-50/90 dark:bg-[#0D1117]/90 border border-sky-200/80 dark:border-sky-500/30 text-[9px] font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
                      Avg {fmtMoney(avgDayMetricCents)}
                    </span>
                  </div>
                )}

                {salesWindow.map((day, idx) => {
                  const valCents = dayValue(day);
                  const pct = Math.max(6, Math.round((valCents / (yMaxDollars * 100)) * 100));
                  const isActive = hoveredDayIdx === idx;
                  const isToday = clampedOffset === 0 && idx === salesWindow.length - 1;
                  const barTone =
                    salesMetric === 'profit'
                      ? isActive
                        ? 'bg-gradient-to-t from-emerald-400 to-teal-200 dark:from-emerald-400 dark:to-teal-200'
                        : isToday
                          ? 'bg-gradient-to-t from-emerald-600 to-teal-400 dark:from-emerald-500 dark:to-teal-300'
                          : 'bg-gradient-to-t from-emerald-500/80 to-teal-400/90 dark:from-emerald-500/75 dark:to-teal-400/80 group-hover:from-emerald-400 group-hover:to-teal-300'
                      : isActive
                        ? 'bg-gradient-to-t from-sky-400 to-cyan-200 dark:from-sky-400 dark:to-cyan-200'
                        : isToday
                          ? 'bg-gradient-to-t from-sky-600 to-cyan-400 dark:from-sky-500 dark:to-teal-300'
                          : 'bg-gradient-to-t from-sky-500/80 to-cyan-400/90 dark:from-sky-500/75 dark:to-cyan-400/90 group-hover:from-sky-400 group-hover:to-cyan-300';

                  return (
                    <button
                      key={day.date}
                      type="button"
                      onMouseEnter={() => setHoveredDayIdx(idx)}
                      onMouseLeave={() => setHoveredDayIdx(null)}
                      onFocus={() => setHoveredDayIdx(idx)}
                      onBlur={() => setHoveredDayIdx(null)}
                      aria-label={`${day.label}: ${fmtMoney(valCents)}`}
                      className="relative z-10 flex-1 h-full flex flex-col justify-end items-center group"
                    >
                      <div
                        className={`w-full max-w-[34px] rounded-t-md transition-all duration-200 ${barTone}`}
                        style={{ height: `${Math.min(100, pct)}%` }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* X Labels */}
            <div className="flex gap-1.5 pl-9">
              {salesWindow.map((day) => (
                <div
                  key={day.date}
                  className="flex-1 text-center text-[10px] font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap"
                >
                  {day.label === 'Today' ? 'Today' : day.label.split(' ')[1]}
                </div>
              ))}
            </div>
          </div>

          {/* 4-Metric Chart Footer */}
          <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-100 dark:border-[#1E2736] text-center">
            <div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500">Sold</div>
              <div className="text-sm font-bold text-sky-600 dark:text-sky-300 tabular-nums">
                {fmtCompactMoney(windowTotalCents)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500">Average</div>
              <div className="text-sm font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                {fmtMoney(windowAvgUnitCents)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500">Net Profit</div>
              <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                +{fmtCompactMoney(windowProfitCents)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500">Margin</div>
              <div className="text-sm font-bold text-teal-600 dark:text-teal-300 tabular-nums">
                {windowMarginPct}%
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT (7 cols): 2x2 Operational Guardrails Matrix */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Card A: MIN & MAX REPORT */}
          <div className="bp-card p-5 flex flex-col justify-between gap-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Min &amp; Max Report
              </h2>
              <BadgeCheck className="h-4 w-4 text-sky-500 dark:text-sky-400" />
            </div>

            <div className="space-y-2.5">
              <StackedMetricRow
                label="Min Set"
                count={dashboard.minMaxReport.minSetCount}
                total={activeSkusCount}
                barClass="bg-sky-500 dark:bg-sky-400"
              />
              <StackedMetricRow
                label="At Min"
                count={dashboard.minMaxReport.atMinCount}
                total={activeSkusCount}
                barClass="bg-cyan-500 dark:bg-cyan-400"
              />
              <StackedMetricRow
                label="Max Set"
                count={dashboard.minMaxReport.maxSetCount}
                total={activeSkusCount}
                barClass="bg-teal-500 dark:bg-teal-400"
              />
              <StackedMetricRow
                label="At Max"
                count={dashboard.minMaxReport.atMaxCount}
                total={activeSkusCount}
                barClass="bg-emerald-500 dark:bg-emerald-400"
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 pt-2 border-t border-slate-100 dark:border-[#1E2736]">
              <span>{dashboard.health.manualLocks} Manual Price Locks</span>
              <button
                type="button"
                onClick={() => onNavigate('repricer')}
                className="text-sky-600 dark:text-sky-400 font-semibold hover:underline"
              >
                Repricer Rules →
              </button>
            </div>
          </div>

          {/* Card B: BUY BOX REPORT */}
          <div className="bp-card p-5 flex flex-col justify-between gap-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Buy Box Report
              </h2>
              <Star className="h-4 w-4 text-emerald-500 fill-emerald-500/20" />
            </div>

            <div className="space-y-2.5">
              <StackedMetricRow
                label="Buy Box Win"
                count={dashboard.buyBoxReport.winCount}
                total={activeSkusCount}
                barClass="bg-emerald-500 dark:bg-emerald-400"
                trackClass="bg-emerald-500/15"
                onClick={() => onNavigate('stock', 'WINNING_BUY_BOX')}
              />
              <StackedMetricRow
                label="Buy Box Lost"
                count={dashboard.buyBoxReport.lostCount}
                total={activeSkusCount}
                barClass="bg-amber-500 dark:bg-amber-400"
                trackClass="bg-amber-500/15"
              />
              <StackedMetricRow
                label="No Buy Box"
                count={dashboard.buyBoxReport.noBuyBoxCount}
                total={activeSkusCount}
                barClass="bg-slate-400 dark:bg-slate-500"
                trackClass="bg-slate-200/70 dark:bg-[#1C2535]"
                onClick={() => onNavigate('stock', 'SUPPRESSED_BUY_BOX')}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-100 dark:border-[#1E2736]">
              <span className="text-slate-500 dark:text-slate-400">
                Win Rate:{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {dashboard.buyBoxReport.winPct}%
                </strong>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('repricer')}
                className="text-sky-600 dark:text-sky-400 font-semibold inline-flex items-center gap-0.5 hover:underline"
              >
                Optimize <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Card C: LOW & HIGH PRICED ITEMS */}
          <div className="bp-card p-5 flex flex-col justify-between gap-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Low &amp; High Priced Items
              </h2>
              <AlertTriangle className="h-4 w-4 text-rose-500 dark:text-rose-400" />
            </div>

            <div className="space-y-3">
              <StackedMetricRow
                label="High Priced"
                count={dashboard.health.highPriceErrors}
                total={activeSkusCount}
                barClass="bg-amber-500 dark:bg-amber-400"
                trackClass="bg-amber-500/15"
                onClick={() => onNavigate('stock', 'HIGH_PRICE_ALERT')}
              />
              <StackedMetricRow
                label="Global Min"
                count={dashboard.health.belowPayoutCount}
                total={activeSkusCount}
                barClass="bg-rose-500 dark:bg-rose-400"
                trackClass="bg-rose-500/15"
                onClick={() => onNavigate('stock', 'BELOW_PAYOUT_LIMIT')}
              />
            </div>

            <div className="text-[11px] text-slate-400 dark:text-slate-500 pt-2 border-t border-slate-100 dark:border-[#1E2736] flex items-center justify-between">
              <span>Floor: {fmtMoney(snapshot.settings.globalPayoutLimitCents)} net</span>
              <button
                type="button"
                onClick={() => onNavigate('stock', 'BELOW_PAYOUT_LIMIT')}
                className="text-sky-600 dark:text-sky-400 font-semibold hover:underline"
              >
                Inspect SKUs →
              </button>
            </div>
          </div>

          {/* Card D: REPRICING REPORT */}
          <div className="bp-card p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Repricing Report
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('repricer')}
                className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
              >
                Open Log →
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bp-tile p-3 text-center">
                <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatRelativeTime(dashboard.repricingReport.lastRepriceAt)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Last Reprice
                </div>
              </div>
              <div className="bp-tile p-3 text-center">
                <div className="text-base font-bold text-sky-600 dark:text-sky-300 tabular-nums">
                  {dashboard.repricingReport.repricesToday}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Reprices Today
                </div>
              </div>
            </div>

            {repriceAudit.length > 0 ? (
              <div className="space-y-1.5 text-xs">
                {repriceAudit.slice(0, 2).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-[#161D29] px-2.5 py-1.5"
                  >
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 truncate">
                      {entry.sku}
                    </span>
                    <span className="tabular-nums shrink-0 font-semibold">
                      <span className="text-slate-400 line-through mr-1.5">
                        {fmtMoney(entry.oldPriceCents)}
                      </span>
                      <span
                        className={
                          entry.newPriceCents >= entry.oldPriceCents
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }
                      >
                        {fmtMoney(entry.newPriceCents)}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-[#1E2736] text-[11px]">
              <span className="text-slate-400 dark:text-slate-500 truncate">
                {repriceAudit.length > 0 ? 'Auto-floor guard active' : 'No cycle run yet'}
              </span>
              <button
                type="button"
                onClick={onRunReprice}
                disabled={repricerRunning}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-600 dark:bg-sky-500 text-white text-[11px] font-semibold hover:bg-sky-700 dark:hover:bg-sky-400 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Play className="h-3 w-3" />
                Run Now
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ================= ROW 2: Portfolio Telemetry (Inventory Overview + Age Donut + ASR Donut) ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Inventory Overview */}
        <div className="lg:col-span-4 bp-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Inventory Overview
            </h2>
            <span className="h-7 w-7 rounded-full bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center justify-center">
              <DollarSign className="h-4 w-4" />
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="bp-tile p-2.5">
              <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                ({dashboard.inventoryUnits.activePct}%)
              </div>
              <div className="text-lg font-bold text-sky-600 dark:text-sky-300 tabular-nums">
                {dashboard.inventoryUnits.active}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Active</div>
            </div>
            <div className="bp-tile p-2.5">
              <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                ({dashboard.inventoryUnits.reservedPct}%)
              </div>
              <div className="text-lg font-bold text-teal-600 dark:text-teal-300 tabular-nums">
                {dashboard.inventoryUnits.reserved}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Reserved</div>
            </div>
            <div className="bp-tile p-2.5">
              <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                ({dashboard.inventoryUnits.inboundPct}%)
              </div>
              <div className="text-lg font-bold text-emerald-600 dark:text-emerald-300 tabular-nums">
                {dashboard.inventoryUnits.inbound}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Inbound</div>
            </div>
          </div>

          <div className="space-y-2.5 text-xs pt-1">
            {[
              {
                label: 'Ave. Price',
                value: fmtMoney(dashboard.financials.avgPriceCents),
                pct: 100,
                bar: 'bg-sky-500 dark:bg-sky-400',
              },
              {
                label: 'Ave. Payout',
                value: fmtMoney(dashboard.financials.avgPayoutCents),
                pct: avgPayoutRatio,
                bar: 'bg-emerald-500 dark:bg-emerald-400',
              },
              {
                label: 'Total Price',
                value: fmtCompactMoney(dashboard.financials.totalPriceCents),
                pct: 100,
                bar: 'bg-sky-500 dark:bg-sky-400',
              },
              {
                label: 'Total Payout',
                value: fmtCompactMoney(dashboard.financials.totalPayoutCents),
                pct: totalPayoutRatio,
                bar: 'bg-emerald-500 dark:bg-emerald-400',
              },
            ].map((row, i) => (
              <div
                key={row.label}
                className={`flex items-center gap-3 ${
                  i === 2 ? 'pt-2 border-t border-slate-100 dark:border-[#1E2736]' : ''
                }`}
              >
                <span className="w-20 shrink-0 text-slate-500 dark:text-slate-400 font-medium">
                  {row.label}
                </span>
                <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-[#1C2535] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${row.bar}`}
                    style={{ width: `${Math.max(4, row.pct)}%` }}
                  />
                </div>
                <span className="w-16 shrink-0 text-right font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* AGE REPORT Donut Card */}
        <div className="lg:col-span-4 bp-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Age Report
            </h2>
            <BasisSwitch value={ageBasis} onChange={setAgeBasis} label="Age basis toggle" />
          </div>

          <DonutRing slices={ageSlices} centerValue={`${avgAgeDays} Days`} centerLabel="Average" />

          <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-100 dark:border-[#1E2736]">
            <span className="text-slate-500 dark:text-slate-400">
              180d+ LTSF Risk:{' '}
              <strong className="text-amber-600 dark:text-amber-400 tabular-nums">
                {ageCounts['6-12m'] + ageCounts['12m+']}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('stock', 'AGING_180_PLUS')}
              className="text-amber-700 dark:text-amber-400 font-semibold hover:underline"
            >
              View 180d+ →
            </button>
          </div>
        </div>

        {/* ASR REPORT Donut Card */}
        <div className="lg:col-span-4 bp-card p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              ASR Report
            </h2>
            <BasisSwitch value={asrBasis} onChange={setAsrBasis} label="ASR basis toggle" />
          </div>

          <DonutRing
            slices={asrSlices}
            centerValue={fmtCompactRank(avgAsrVal).replace('#', '')}
            centerLabel="Average"
          />

          <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-100 dark:border-[#1E2736]">
            <span className="text-slate-500 dark:text-slate-400">
              Fast Movers (&lt;500K):{' '}
              <strong className="text-sky-600 dark:text-sky-300 tabular-nums">
                {asrCounts['0-500k']}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('keepa')}
              className="text-sky-600 dark:text-sky-400 font-semibold hover:underline"
            >
              Keepa Explorer →
            </button>
          </div>
        </div>
      </div>

      {/* ================= ROW 3: Distribution & Recovery (5) + Operations To-Do List (7) ================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* INVENTORY DISTRIBUTION (Dual-Tone Opposing Split Bars) */}
          <div className="bp-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Inventory Distribution
              </h2>
              <Share2 className="h-4 w-4 text-amber-500 dark:text-amber-400" />
            </div>

            <div className="space-y-3 text-[11px] xl:text-xs">
              {[
                {
                  leftLabel: 'Book',
                  leftPct: dashboard.distribution.bookPct,
                  rightLabel: 'Other',
                  rightPct: dashboard.distribution.otherPct,
                  leftColor: 'bg-emerald-500 dark:bg-emerald-400',
                  rightColor: 'bg-slate-200 dark:bg-[#253042]',
                },
                {
                  leftLabel: 'FBA Book',
                  leftPct: dashboard.distribution.fbaPct,
                  rightLabel: 'FBM Book',
                  rightPct: dashboard.distribution.fbmPct,
                  leftColor: 'bg-teal-500 dark:bg-teal-400',
                  rightColor: 'bg-sky-500/70 dark:bg-sky-500/50',
                },
                {
                  leftLabel: 'New Book',
                  leftPct: dashboard.distribution.newPct,
                  rightLabel: 'Used Book',
                  rightPct: dashboard.distribution.usedPct,
                  leftColor: 'bg-sky-500 dark:bg-sky-400',
                  rightColor: 'bg-amber-500/80 dark:bg-amber-400/70',
                },
              ].map((row) => (
                <div
                  key={row.leftLabel}
                  className="grid grid-cols-[minmax(0,1fr)_68px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_88px_minmax(0,1fr)] items-center gap-2"
                >
                  <div className="text-right text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                    <span className="text-slate-400 dark:text-slate-500">({row.leftPct}%)</span>{' '}
                    {row.leftLabel}
                  </div>
                  <div className="h-2 rounded-full overflow-hidden flex bg-slate-100 dark:bg-[#1C2535]">
                    <div className={`h-full ${row.leftColor}`} style={{ width: `${row.leftPct}%` }} />
                    <div
                      className={`h-full ${row.rightColor}`}
                      style={{ width: `${row.rightPct}%` }}
                    />
                  </div>
                  <div className="text-left text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                    {row.rightLabel}{' '}
                    <span className="text-slate-400 dark:text-slate-500">({row.rightPct}%)</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* REFUND HUNTER RECOVERY */}
          <div className="bp-card p-5 flex-1 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Refund Hunter Recovery
              </h2>
              <ShieldAlert className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-2xl font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                {fmtMoney(dashboard.financials.recoverableCents)}
              </div>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                {eligibleRefundsCount} Ready
              </span>
            </div>
            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-[#1E2736]">
              <span className="text-slate-500 dark:text-slate-400">FBA discrepancy recovery</span>
              <button
                onClick={() => onNavigate('refunds')}
                className="text-sky-600 dark:text-sky-400 font-semibold inline-flex items-center gap-0.5 hover:underline whitespace-nowrap shrink-0"
              >
                View Claims <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* OPERATIONS TO-DO LIST (7 cols — Wide Ergonomic Queue) */}
        <div className="lg:col-span-7 bp-card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Operations To-Do List
            </h2>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {dashboard.health.openTasks} open
            </span>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!taskTitle.trim()) return;
              await onAddTask({
                title: taskTitle.trim(),
                category: taskCategory,
                priority: taskPriority,
              });
              setTaskTitle('');
            }}
            className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_148px_144px] gap-2 mb-3.5"
          >
            <div className="flex gap-1.5">
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Type and Hit Enter..."
                className="flex-1 min-w-0 bp-input px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded-xl bg-sky-600 dark:bg-sky-500 text-white hover:bg-sky-700 dark:hover:bg-sky-400 shrink-0"
                aria-label="Add task"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <div>
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as DashboardTask['priority'])}
                className="w-full bp-select px-2.5 py-1.5 text-xs whitespace-nowrap"
              >
                <option value="HIGH">Priority: High</option>
                <option value="MEDIUM">Priority: Medium</option>
                <option value="LOW">Priority: Low</option>
              </select>
            </div>
            <div>
              <select
                value={taskCategory}
                onChange={(e) => setTaskCategory(e.target.value as DashboardTask['category'])}
                className="w-full bp-select px-2.5 py-1.5 text-xs whitespace-nowrap"
              >
                <option value="REPRICING">Area: Repricing</option>
                <option value="INVENTORY">Area: Inventory</option>
                <option value="SOURCING">Area: Sourcing</option>
                <option value="REFUNDS">Area: Refunds</option>
              </select>
            </div>
          </form>

          <div className="space-y-2 overflow-y-auto max-h-64 flex-1">
            {tasks.length === 0 ? (
              <div className="text-center text-xs text-slate-400 dark:text-slate-500 py-8">
                No to do found
              </div>
            ) : (
              tasks.map((task) => (
                <button
                  key={task.id}
                  onClick={() => onToggleTask(task.id)}
                  className="w-full text-left flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-slate-100 dark:border-[#1E2736] px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-[#161D29] transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                    {task.done ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
                    ) : (
                      <Circle className="h-4 w-4 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5 sm:mt-0" />
                    )}
                    <span
                      className={`text-xs font-medium leading-snug ${
                        task.done
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {task.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 pl-6 sm:pl-0 text-[10px] font-semibold">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#161D29] text-slate-500 dark:text-slate-400">
                      {task.category}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md ${
                        task.priority === 'HIGH'
                          ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300'
                          : task.priority === 'MEDIUM'
                            ? 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-[#161D29] dark:text-slate-400'
                      }`}
                    >
                      {task.priority}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Full-Width: Recent Daily Sales Feed */}
      <div className="bp-card p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
            Recent Daily Sales Feed
          </h2>
          <button
            onClick={() => onNavigate('scout')}
            className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
          >
            Open Full Sold Today View →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-[#1E2736] text-slate-400 dark:text-slate-500 uppercase">
                <th className="py-2 pr-3">Order / SKU</th>
                <th className="py-2 pr-3">Title</th>
                <th className="py-2 pr-3">Channel</th>
                <th className="py-2 pr-3 text-right">Sold Price</th>
                <th className="py-2 pr-3 text-right">Buy Cost</th>
                <th className="py-2 text-right">Net Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1A2230]">
              {soldToday.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-[#161D29]">
                  <td className="py-2.5 pr-3 font-mono text-slate-600 dark:text-slate-300">
                    <div>{s.sku}</div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500">{s.orderId}</div>
                  </td>
                  <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100 max-w-xs truncate">
                    {s.title}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 dark:bg-[#1C2535] dark:text-slate-300 font-semibold whitespace-nowrap">
                      {s.channel} · {s.condition.replace('USED_', '')}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">
                    {fmtMoney(s.soldPriceCents)}
                  </td>
                  <td className="py-2.5 pr-3 text-right text-slate-500 dark:text-slate-400 tabular-nums">
                    {fmtMoney(s.buyCostCents)}
                  </td>
                  <td className="py-2.5 text-right font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    +{fmtMoney(s.netProfitCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
