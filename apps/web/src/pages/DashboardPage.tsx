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
            className="stroke-slate-100 dark:stroke-[#232838]"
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
                className="h-1.5 w-2.5 rounded-full shrink-0"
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

const HorizontalStatRow: React.FC<{
  label: string;
  count: number;
  total: number;
  barClass: string;
  onClick?: () => void;
}> = ({ label, count, total, barClass, onClick }) => {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  const content = (
    <div className="flex items-center gap-3 text-xs w-full">
      <span className="w-24 shrink-0 text-slate-600 dark:text-slate-400 font-medium text-left truncate">
        {label}
      </span>
      <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-[#222738] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barClass}`}
          style={{ width: `${Math.max(count > 0 ? 4 : 0, Math.min(100, pct))}%` }}
        />
      </div>
      <span className="w-16 shrink-0 text-right font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
        {count} <span className="text-slate-400 dark:text-slate-500 font-normal">({pct}%)</span>
      </span>
    </div>
  );

  if (!onClick) return content;
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full py-0.5 rounded-lg hover:bg-slate-50 dark:hover:bg-[#1C202E] transition-colors px-1 -mx-1"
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

  // Interactive toggles for reference-style report arrows
  const [salesWeekOffset, setSalesWeekOffset] = useState(0); // 0 = latest 7d, 1 = prior 7d
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [ageBasis, setAgeBasis] = useState<'units' | 'skus'>('units');
  const [asrBasis, setAsrBasis] = useState<'units' | 'skus'>('units');

  // To-Do form state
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
  const maxDayRevenue = Math.max(5000, ...salesWindow.map((d) => d.revenueCents));
  const yMaxDollars = Math.ceil(maxDayRevenue / 100 / 40) * 40 || 200;
  const yTicks = [yMaxDollars, Math.round(yMaxDollars * 0.75), Math.round(yMaxDollars * 0.5), Math.round(yMaxDollars * 0.25), 0];

  const activeDay = hoveredDayIdx !== null ? salesWindow[hoveredDayIdx] : null;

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
    { key: '0-6m', label: '0–6 Months', value: ageCounts['0-6m'], color: '#22c55e' },
    { key: '6-12m', label: '6–12 Months', value: ageCounts['6-12m'], color: '#eab308' },
    { key: '12m+', label: '12+ Months', value: ageCounts['12m+'], color: '#ef4444' },
  ];

  // ASR Report Donut
  const asrCounts = asrBasis === 'units' ? dashboard.asrReport.byUnits : dashboard.asrReport.bySkus;
  const avgAsrVal =
    asrBasis === 'units' ? dashboard.asrReport.avgAsrUnits : dashboard.asrReport.avgAsrSkus;
  const asrSlices: DonutSlice[] = [
    { key: '0-500k', label: '0–500K', value: asrCounts['0-500k'], color: '#22c55e' },
    { key: '500k-1m', label: '500K–1M', value: asrCounts['500k-1m'], color: '#15803d' },
    { key: '1m-2m', label: '1M–2M', value: asrCounts['1m-2m'], color: '#eab308' },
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
            className="px-3 py-1.5 rounded-lg bg-brand-600 dark:bg-indigo-500 text-white text-xs font-semibold hover:bg-brand-700 dark:hover:bg-indigo-400"
          >
            Product Finder
          </button>
        </div>
      </div>

      {/* Main 3-Column Bento Dashboard (Matches Reference Priority & Ergonomics) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* ================= LEFT COLUMN: Sales -> 7 Days Sales -> Inventory Overview -> Low/High ================= */}
        <div className="lg:col-span-4 space-y-4">
          {/* Today Sales Hero Trio */}
          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('scout')}
              className="bp-card p-3.5 text-center hover:border-brand-500/60 dark:hover:border-indigo-400/60 transition-colors"
            >
              <div className="flex items-baseline justify-center gap-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">$</span>
                <span>{(dashboard.financials.todayRevenueCents / 100).toFixed(0)}</span>
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                Sold Today
              </div>
            </button>

            <div className="bp-card p-3.5 text-center">
              <div className="flex items-baseline justify-center gap-1 text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">$</span>
                <span>{(dashboard.financials.avgSoldPriceCents / 100).toFixed(2)}</span>
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                Ave. Today
              </div>
            </div>

            <div className="bp-card p-3.5 text-center">
              <div className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {dashboard.financials.todayUnits}
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">
                Quantity
              </div>
            </div>
          </div>

          {/* 7 DAYS SALES Bar Chart Card */}
          <div className="bp-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  7 Days Sales
                </h2>
                <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 h-4">
                  {activeDay
                    ? `${activeDay.label}: ${fmtMoney(activeDay.revenueCents)} · ${activeDay.units} units (+${fmtMoney(activeDay.profitCents)})`
                    : clampedOffset === 0
                      ? 'Trailing 7 days (hover bar for details)'
                      : 'Previous 7-day period'}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous 7 days"
                  disabled={clampedOffset >= totalWeeks - 1}
                  onClick={() => {
                    setHoveredDayIdx(null);
                    setSalesWeekOffset((o) => Math.min(totalWeeks - 1, o + 1));
                  }}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-[#232838] disabled:opacity-30"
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
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-[#232838] disabled:opacity-30"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Chart Area */}
            <div className="flex gap-2 items-stretch h-40">
              <div className="flex flex-col justify-between text-[10px] text-slate-400 dark:text-slate-500 tabular-nums py-1 text-right w-6 shrink-0">
                {yTicks.map((t) => (
                  <span key={t}>${t}</span>
                ))}
              </div>
              <div className="flex-1 relative flex items-end gap-1.5 border-b border-slate-100 dark:border-[#232838] pb-0.5">
                {/* Subtle horizontal guides */}
                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none py-1">
                  {yTicks.slice(0, -1).map((t) => (
                    <div
                      key={t}
                      className="w-full border-t border-dashed border-slate-100 dark:border-[#222738]"
                    />
                  ))}
                  <div />
                </div>

                {salesWindow.map((day, idx) => {
                  const pct = Math.max(6, Math.round((day.revenueCents / (yMaxDollars * 100)) * 100));
                  const isActive = hoveredDayIdx === idx;
                  const isToday = clampedOffset === 0 && idx === salesWindow.length - 1;
                  return (
                    <button
                      key={day.date}
                      type="button"
                      onMouseEnter={() => setHoveredDayIdx(idx)}
                      onMouseLeave={() => setHoveredDayIdx(null)}
                      onFocus={() => setHoveredDayIdx(idx)}
                      onBlur={() => setHoveredDayIdx(null)}
                      aria-label={`${day.label}: ${fmtMoney(day.revenueCents)}`}
                      className="relative z-10 flex-1 h-full flex flex-col justify-end items-center group"
                    >
                      <div
                        className={`w-full max-w-[30px] rounded-t-md transition-all duration-200 ${
                          isActive
                            ? 'bg-brand-600 dark:bg-indigo-400'
                            : isToday
                              ? 'bg-indigo-500 dark:bg-[#7594FF]'
                              : 'bg-indigo-400/85 dark:bg-[#6A8DFF]/85 group-hover:bg-indigo-500 dark:group-hover:bg-[#7594FF]'
                        }`}
                        style={{ height: `${Math.min(100, pct)}%` }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* X Labels */}
            <div className="flex gap-1.5 pl-8">
              {salesWindow.map((day) => (
                <div
                  key={day.date}
                  className="flex-1 text-center text-[10px] font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap"
                >
                  {day.label === 'Today' ? 'Today' : day.label.split(' ')[1]}
                </div>
              ))}
            </div>

            {/* 7 Days Footer Totals */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-[#232838] text-center">
              <div>
                <div className="text-[11px] text-slate-400 dark:text-slate-500">Sold</div>
                <div className="text-sm font-bold text-indigo-600 dark:text-indigo-300 tabular-nums">
                  {fmtCompactMoney(windowTotalCents)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400 dark:text-slate-500">Average</div>
                <div className="text-sm font-bold text-violet-600 dark:text-violet-300 tabular-nums">
                  {fmtMoney(windowAvgUnitCents)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400 dark:text-slate-500">Net Profit</div>
                <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  +{fmtCompactMoney(windowProfitCents)}
                </div>
              </div>
            </div>
          </div>

          {/* INVENTORY OVERVIEW */}
          <div className="bp-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Inventory Overview
              </h2>
              <span className="h-7 w-7 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
                <DollarSign className="h-4 w-4" />
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="bp-tile p-2.5">
                <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                  ({dashboard.inventoryUnits.activePct}%)
                </div>
                <div className="text-lg font-bold text-indigo-600 dark:text-indigo-300 tabular-nums">
                  {dashboard.inventoryUnits.active}
                </div>
                <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Active
                </div>
              </div>
              <div className="bp-tile p-2.5">
                <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                  ({dashboard.inventoryUnits.reservedPct}%)
                </div>
                <div className="text-lg font-bold text-violet-600 dark:text-violet-300 tabular-nums">
                  {dashboard.inventoryUnits.reserved}
                </div>
                <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Reserved
                </div>
              </div>
              <div className="bp-tile p-2.5">
                <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                  ({dashboard.inventoryUnits.inboundPct}%)
                </div>
                <div className="text-lg font-bold text-sky-600 dark:text-sky-300 tabular-nums">
                  {dashboard.inventoryUnits.inbound}
                </div>
                <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Inbound
                </div>
              </div>
            </div>

            {/* 4 Clean Comparison Rows matching Reference */}
            <div className="space-y-2.5 pt-1 text-xs">
              {[
                {
                  label: 'Ave. Price',
                  value: fmtMoney(dashboard.financials.avgPriceCents),
                  pct: 100,
                  barClass: 'bg-violet-500 dark:bg-[#B287FA]',
                },
                {
                  label: 'Ave. Payout',
                  value: fmtMoney(dashboard.financials.avgPayoutCents),
                  pct: avgPayoutRatio,
                  barClass: 'bg-blue-500 dark:bg-[#6A8DFF]',
                },
                {
                  label: 'Total Price',
                  value: fmtCompactMoney(dashboard.financials.totalPriceCents),
                  pct: 100,
                  barClass: 'bg-violet-500 dark:bg-[#B287FA]',
                },
                {
                  label: 'Total Payout',
                  value: fmtCompactMoney(dashboard.financials.totalPayoutCents),
                  pct: totalPayoutRatio,
                  barClass: 'bg-blue-500 dark:bg-[#6A8DFF]',
                },
              ].map((row) => (
                <div key={row.label} className="flex items-center gap-3">
                  <span className="w-20 shrink-0 text-slate-600 dark:text-slate-400 font-medium">
                    {row.label}
                  </span>
                  <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-[#222738] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${row.barClass}`}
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

          {/* LOW & HIGH PRICED ITEMS */}
          <div className="bp-card p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Low &amp; High Priced Items
              </h2>
              <AlertTriangle className="h-4 w-4 text-rose-500 dark:text-rose-400" />
            </div>

            <div className="space-y-2.5">
              <HorizontalStatRow
                label="High Priced"
                count={dashboard.health.highPriceErrors}
                total={activeSkusCount}
                barClass="bg-amber-500 dark:bg-amber-400"
                onClick={() => onNavigate('stock', 'HIGH_PRICE_ALERT')}
              />
              <HorizontalStatRow
                label="Global Min"
                count={dashboard.health.belowPayoutCount}
                total={activeSkusCount}
                barClass="bg-rose-500 dark:bg-rose-400"
                onClick={() => onNavigate('stock', 'BELOW_PAYOUT_LIMIT')}
              />
            </div>

            <div className="text-[11px] text-slate-400 dark:text-slate-500 pt-2 border-t border-slate-100 dark:border-[#232838] flex items-center justify-between">
              <span>Floor: {fmtMoney(snapshot.settings.globalPayoutLimitCents)} net payout</span>
              <button
                type="button"
                onClick={() => onNavigate('stock', 'BELOW_PAYOUT_LIMIT')}
                className="text-brand-600 dark:text-indigo-400 font-semibold hover:underline"
              >
                Inspect SKUs →
              </button>
            </div>
          </div>
        </div>

        {/* ================= MIDDLE COLUMN: Min & Max -> Buy Box -> Distribution -> ASR ================= */}
        <div className="lg:col-span-4 space-y-4">
          {/* MIN & MAX REPORT (Prominent Top-Center per Customer Request!) */}
          <div className="bp-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Min &amp; Max Report
              </h2>
              <BadgeCheck className="h-4 w-4 text-indigo-500 dark:text-indigo-400" />
            </div>

            <div className="space-y-2.5">
              <HorizontalStatRow
                label="Min Set"
                count={dashboard.minMaxReport.minSetCount}
                total={activeSkusCount}
                barClass="bg-violet-500 dark:bg-[#B287FA]"
              />
              <HorizontalStatRow
                label="At Min"
                count={dashboard.minMaxReport.atMinCount}
                total={activeSkusCount}
                barClass="bg-blue-500 dark:bg-[#6A8DFF]"
              />
              <div className="pt-1 border-t border-slate-100/80 dark:border-[#202536]" />
              <HorizontalStatRow
                label="Max Set"
                count={dashboard.minMaxReport.maxSetCount}
                total={activeSkusCount}
                barClass="bg-violet-500 dark:bg-[#B287FA]"
              />
              <HorizontalStatRow
                label="At Max"
                count={dashboard.minMaxReport.atMaxCount}
                total={activeSkusCount}
                barClass="bg-blue-500 dark:bg-[#6A8DFF]"
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 pt-2 border-t border-slate-100 dark:border-[#232838]">
              <span>{dashboard.health.manualLocks} Manual Price Locks</span>
              <button
                type="button"
                onClick={() => onNavigate('repricer')}
                className="text-brand-600 dark:text-indigo-400 font-semibold hover:underline"
              >
                Repricer Rules →
              </button>
            </div>
          </div>

          {/* BUY BOX REPORT */}
          <div className="bp-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Buy Box Report
              </h2>
              <Star className="h-4 w-4 text-emerald-500 fill-emerald-500/20" />
            </div>

            <div className="space-y-3 text-xs">
              {[
                {
                  label: 'Buy Box Win',
                  pct: dashboard.buyBoxReport.winPct,
                  count: dashboard.buyBoxReport.winCount,
                  bar: 'bg-emerald-500 dark:bg-emerald-400',
                  track: 'bg-emerald-500/15',
                },
                {
                  label: 'Buy Box Lost',
                  pct: dashboard.buyBoxReport.lostPct,
                  count: dashboard.buyBoxReport.lostCount,
                  bar: 'bg-amber-500 dark:bg-amber-400',
                  track: 'bg-amber-500/15',
                },
                {
                  label: 'No Buy Box',
                  pct: dashboard.buyBoxReport.noBuyBoxPct,
                  count: dashboard.buyBoxReport.noBuyBoxCount,
                  bar: 'bg-slate-400 dark:bg-slate-500',
                  track: 'bg-slate-200/70 dark:bg-[#222738]',
                },
              ].map((row) => (
                <div key={row.label} className="flex items-center gap-3">
                  <span className="w-24 shrink-0 text-slate-600 dark:text-slate-400 font-medium">
                    {row.label}
                  </span>
                  <div className={`flex-1 h-2 rounded-full ${row.track} overflow-hidden`}>
                    <div
                      className={`h-full rounded-full ${row.bar}`}
                      style={{ width: `${Math.max(row.pct > 0 ? 4 : 0, row.pct)}%` }}
                    />
                  </div>
                  <span className="w-16 shrink-0 text-right font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    {row.count} <span className="text-slate-400 dark:text-slate-500 font-normal">({row.pct}%)</span>
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-100 dark:border-[#232838]">
              <span className="text-slate-500 dark:text-slate-400">
                Win Rate: <strong className="text-emerald-600 dark:text-emerald-400">{dashboard.buyBoxReport.winPct}%</strong>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('repricer')}
                className="text-brand-600 dark:text-indigo-400 font-semibold inline-flex items-center gap-0.5 hover:underline"
              >
                Optimize <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* INVENTORY DISTRIBUTION */}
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
                  color: 'bg-emerald-500 dark:bg-emerald-400',
                },
                {
                  leftLabel: 'FBA Book',
                  leftPct: dashboard.distribution.fbaPct,
                  rightLabel: 'FBM Book',
                  rightPct: dashboard.distribution.fbmPct,
                  color: 'bg-teal-500 dark:bg-teal-400',
                },
                {
                  leftLabel: 'New Book',
                  leftPct: dashboard.distribution.newPct,
                  rightLabel: 'Used Book',
                  rightPct: dashboard.distribution.usedPct,
                  color: 'bg-indigo-500 dark:bg-[#6A8DFF]',
                },
              ].map((row) => (
                <div
                  key={row.leftLabel}
                  className="grid grid-cols-[minmax(0,1fr)_56px_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_72px_minmax(0,1fr)] items-center gap-2"
                >
                  <div className="text-right text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                    <span className="text-slate-400 dark:text-slate-500">({row.leftPct}%)</span>{' '}
                    {row.leftLabel}
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-[#222738] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${row.color}`}
                      style={{ width: `${row.leftPct}%` }}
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

          {/* ASR REPORT Donut Card */}
          <div className="bp-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  ASR Report
                </h2>
                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#222738] text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                  {asrBasis}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Toggle ASR basis"
                  onClick={() => setAsrBasis((b) => (b === 'units' ? 'skus' : 'units'))}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-[#232838]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Toggle ASR basis next"
                  onClick={() => setAsrBasis((b) => (b === 'units' ? 'skus' : 'units'))}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-[#232838]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <DonutRing
              slices={asrSlices}
              centerValue={fmtCompactRank(avgAsrVal).replace('#', '')}
              centerLabel="Average"
            />
          </div>
        </div>

        {/* ================= RIGHT COLUMN: Age Report -> Repricing Report -> To Do List -> Refund ================= */}
        <div className="lg:col-span-4 space-y-4">
          {/* AGE REPORT Donut Card (Top Right per Reference) */}
          <div className="bp-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Age Report
                </h2>
                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#222738] text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                  {ageBasis}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Toggle age basis"
                  onClick={() => setAgeBasis((b) => (b === 'units' ? 'skus' : 'units'))}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-[#232838]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Toggle age basis next"
                  onClick={() => setAgeBasis((b) => (b === 'units' ? 'skus' : 'units'))}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-[#232838]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <DonutRing
              slices={ageSlices}
              centerValue={`${avgAgeDays} Days`}
              centerLabel="Average"
            />

            <div className="flex items-center justify-between text-[11px] pt-2 border-t border-slate-100 dark:border-[#232838]">
              <span className="text-slate-500 dark:text-slate-400">
                180d+ LTSF Risk: <strong className="text-amber-600 dark:text-amber-400">{ageCounts['6-12m'] + ageCounts['12m+']}</strong>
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

          {/* REPRICING REPORT Card */}
          <div className="bp-card p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Repricing Report
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('repricer')}
                className="text-[11px] font-semibold text-brand-600 dark:text-indigo-400 hover:underline"
              >
                Open Log →
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bp-tile p-3.5 text-center">
                <div className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatRelativeTime(dashboard.repricingReport.lastRepriceAt)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Last Reprice
                </div>
              </div>
              <div className="bp-tile p-3.5 text-center">
                <div className="text-base sm:text-lg font-bold text-indigo-600 dark:text-indigo-300 tabular-nums">
                  {dashboard.repricingReport.repricesToday}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Reprices Today
                </div>
              </div>
            </div>

            {repriceAudit.length > 0 ? (
              <div className="space-y-1.5 pt-1 text-xs">
                {repriceAudit.slice(0, 2).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-[#1C202E] px-2.5 py-1.5"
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
            ) : (
              <div className="flex items-center justify-between gap-2 pt-1 text-xs text-slate-400 dark:text-slate-500">
                <span>No reprice cycle run yet</span>
                <button
                  type="button"
                  onClick={onRunReprice}
                  disabled={repricerRunning}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-600 dark:bg-indigo-500 text-white text-[11px] font-semibold hover:bg-brand-700 dark:hover:bg-indigo-400 disabled:opacity-60"
                >
                  <Play className="h-3 w-3" />
                  Run Now
                </button>
              </div>
            )}
          </div>

          {/* TO DO LIST Card */}
          <div className="bp-card p-5 flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                To Do List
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
              className="space-y-2 mb-3"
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
                  className="px-2.5 py-1.5 rounded-xl bg-brand-600 dark:bg-indigo-500 text-white hover:bg-brand-700 dark:hover:bg-indigo-400 shrink-0"
                  aria-label="Add task"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as DashboardTask['priority'])}
                  className="w-full bp-select px-2.5 py-1.5 text-xs"
                >
                  <option value="HIGH">Priority: High</option>
                  <option value="MEDIUM">Priority: Medium</option>
                  <option value="LOW">Priority: Low</option>
                </select>
                <select
                  value={taskCategory}
                  onChange={(e) => setTaskCategory(e.target.value as DashboardTask['category'])}
                  className="w-full bp-select px-2.5 py-1.5 text-xs"
                >
                  <option value="REPRICING">Area: Repricing</option>
                  <option value="INVENTORY">Area: Inventory</option>
                  <option value="SOURCING">Area: Sourcing</option>
                  <option value="REFUNDS">Area: Refunds</option>
                </select>
              </div>
            </form>

            <div className="space-y-2 overflow-y-auto max-h-56">
              {tasks.length === 0 ? (
                <div className="text-center text-xs text-slate-400 dark:text-slate-500 py-4">
                  No to do found
                </div>
              ) : (
                tasks.map((task) => (
                  <button
                    key={task.id}
                    onClick={() => onToggleTask(task.id)}
                    className="w-full text-left flex items-start gap-2.5 rounded-xl border border-slate-100 dark:border-[#232838] p-2.5 hover:bg-slate-50 dark:hover:bg-[#1C202E] transition-colors"
                  >
                    {task.done ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="h-4 w-4 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div
                        className={`text-xs font-medium ${
                          task.done
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {task.title}
                      </div>
                      <div className="flex gap-2 mt-1 text-[10px] font-semibold">
                        <span className="text-slate-400 dark:text-slate-500">{task.category}</span>
                        <span
                          className={
                            task.priority === 'HIGH'
                              ? 'text-rose-600 dark:text-rose-400'
                              : task.priority === 'MEDIUM'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-400 dark:text-slate-500'
                          }
                        >
                          {task.priority}
                        </span>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* REFUND HUNTER RECOVERY Card */}
          <div className="bp-card p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Refund Hunter Recovery
              </h2>
              <ShieldAlert className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-2xl font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                {fmtMoney(dashboard.financials.recoverableCents)}
              </div>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                {eligibleRefundsCount} Ready
              </span>
            </div>
            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-[#232838]">
              <span className="text-slate-500 dark:text-slate-400">FBA discrepancy recovery</span>
              <button
                onClick={() => onNavigate('refunds')}
                className="text-brand-600 dark:text-indigo-400 font-semibold inline-flex items-center gap-0.5 hover:underline whitespace-nowrap shrink-0"
              >
                View Claims <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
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
            className="text-xs font-semibold text-brand-600 dark:text-indigo-400 hover:underline"
          >
            Open Full Sold Today View →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-[#232838] text-slate-400 dark:text-slate-500 uppercase">
                <th className="py-2 pr-3">Order / SKU</th>
                <th className="py-2 pr-3">Title</th>
                <th className="py-2 pr-3">Channel</th>
                <th className="py-2 pr-3 text-right">Sold Price</th>
                <th className="py-2 pr-3 text-right">Buy Cost</th>
                <th className="py-2 text-right">Net Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#202536]">
              {soldToday.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-[#1C202E]">
                  <td className="py-2.5 pr-3 font-mono text-slate-600 dark:text-slate-300">
                    <div>{s.sku}</div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500">{s.orderId}</div>
                  </td>
                  <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100 max-w-xs truncate">
                    {s.title}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 dark:bg-[#222738] dark:text-slate-300 font-semibold whitespace-nowrap">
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
