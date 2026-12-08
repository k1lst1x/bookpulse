import React, { useMemo, useState } from 'react';
import type { BookProduct, TimeSeriesPoint } from '@bookpulse/core';
import { fmtMoney, fmtRank, fmtShortDate } from '../lib/format';
import { useTheme } from '../lib/theme';

export type TimeframeKey = 'day' | 'week' | 'month' | '3m' | 'year' | 'all';

interface SeriesDef {
  key: string;
  label: string;
  color: string;
  defaultOn: boolean;
  accessor: (pt: TimeSeriesPoint) => number | null;
  type: 'price' | 'rank' | 'count';
}

const SERIES_DEFS: SeriesDef[] = [
  { key: 'amazon', label: 'Amazon', color: '#f97316', defaultOn: true, accessor: (p) => p.amazonCents, type: 'price' },
  { key: 'buyBox', label: 'Buy Box', color: '#ec4899', defaultOn: true, accessor: (p) => p.buyBoxCents, type: 'price' },
  { key: 'new', label: 'New', color: '#2563eb', defaultOn: true, accessor: (p) => p.newCents, type: 'price' },
  { key: 'newFba', label: 'New 3P FBA', color: '#f59e0b', defaultOn: false, accessor: (p) => p.newFbaCents, type: 'price' },
  { key: 'newFbm', label: 'New 3P FBM', color: '#0ea5e9', defaultOn: false, accessor: (p) => p.newFbmCents, type: 'price' },
  { key: 'used', label: 'Used', color: '#1e293b', defaultOn: true, accessor: (p) => p.usedCents, type: 'price' },
  { key: 'usedVeryGood', label: 'Used Very Good', color: '#64748b', defaultOn: false, accessor: (p) => p.usedVeryGoodCents, type: 'price' },
  { key: 'warehouse', label: 'Warehouse Deals', color: '#a855f7', defaultOn: false, accessor: (p) => p.warehouseCents, type: 'price' },
  { key: 'listPrice', label: 'List Price', color: '#94a3b8', defaultOn: false, accessor: (p) => p.listPriceCents, type: 'price' },
  { key: 'salesRank', label: 'Sales Rank', color: '#16a34a', defaultOn: true, accessor: (p) => p.salesRank, type: 'rank' },
  { key: 'countNew', label: 'New Offers #', color: '#0284c7', defaultOn: true, accessor: (p) => p.countNew, type: 'count' },
  { key: 'countUsed', label: 'Used Offers #', color: '#475569', defaultOn: true, accessor: (p) => p.countUsed, type: 'count' },
];

const TIMEFRAME_DAYS: Record<TimeframeKey, number> = {
  day: 3,
  week: 7,
  month: 30,
  '3m': 90,
  year: 365,
  all: 9999,
};

function buildStepPath(
  points: TimeSeriesPoint[],
  accessor: (p: TimeSeriesPoint) => number | null,
  xForTs: (ts: number) => number,
  yForVal: (v: number) => number
): string {
  let d = '';
  let prevX: number | null = null;
  let prevY: number | null = null;

  for (const pt of points) {
    const val = accessor(pt);
    const x = xForTs(pt.ts);
    if (val === null) {
      prevX = null;
      prevY = null;
      continue;
    }
    const y = yForVal(val);
    if (prevX === null || prevY === null) {
      d += `M ${x.toFixed(1)} ${y.toFixed(1)} `;
    } else {
      d += `L ${x.toFixed(1)} ${prevY.toFixed(1)} L ${x.toFixed(1)} ${y.toFixed(1)} `;
    }
    prevX = x;
    prevY = y;
  }
  return d;
}

function buildAreaPath(
  points: TimeSeriesPoint[],
  accessor: (p: TimeSeriesPoint) => number | null,
  xForTs: (ts: number) => number,
  yForVal: (v: number) => number,
  bottomY: number
): string {
  const segments: string[] = [];
  let segPts: Array<{ x: number; y: number }> = [];

  const flush = () => {
    if (segPts.length < 2) {
      segPts = [];
      return;
    }
    let path = `M ${segPts[0].x.toFixed(1)} ${bottomY.toFixed(1)} L ${segPts[0].x.toFixed(1)} ${segPts[0].y.toFixed(1)} `;
    for (let i = 1; i < segPts.length; i++) {
      path += `L ${segPts[i].x.toFixed(1)} ${segPts[i - 1].y.toFixed(1)} L ${segPts[i].x.toFixed(1)} ${segPts[i].y.toFixed(1)} `;
    }
    path += `L ${segPts[segPts.length - 1].x.toFixed(1)} ${bottomY.toFixed(1)} Z`;
    segments.push(path);
    segPts = [];
  };

  for (const pt of points) {
    const val = accessor(pt);
    if (val === null) {
      flush();
    } else {
      segPts.push({ x: xForTs(pt.ts), y: yForVal(val) });
    }
  }
  flush();
  return segments.join(' ');
}

export const KeepaChart: React.FC<{ product: BookProduct }> = ({ product }) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [timeframe, setTimeframe] = useState<TimeframeKey>('3m');
  const [visible, setVisible] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const def of SERIES_DEFS) init[def.key] = def.defaultOn;
    return init;
  });
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const colorFor = (def: SeriesDef) => {
    if (!isDark) return def.color;
    if (def.key === 'used') return '#e2e8f0';
    if (def.key === 'usedVeryGood' || def.key === 'countUsed') return '#94a3b8';
    return def.color;
  };

  const sliced = useMemo(() => {
    const all = product.series;
    if (all.length === 0) return [];
    const latestTs = all[all.length - 1].ts;
    const cutoff = latestTs - TIMEFRAME_DAYS[timeframe] * 86_400_000;
    const pts = all.filter((p) => p.ts >= cutoff);
    return pts.length >= 2 ? pts : all.slice(-5);
  }, [product.series, timeframe]);

  const width = 820;
  const padL = 58;
  const padR = 16;
  const plotW = width - padL - padR;

  const p1Top = 14;
  const p1H = 210;
  const p2Top = 248;
  const p2H = 120;
  const p3Top = 392;
  const p3H = 88;
  const totalH = 510;

  const minTs = sliced[0]?.ts ?? 0;
  const maxTs = Math.max(minTs + 1, sliced[sliced.length - 1]?.ts ?? 1);
  const xForTs = (ts: number) => padL + ((ts - minTs) / (maxTs - minTs)) * plotW;

  // Price bounds across active price series
  const activePriceDefs = SERIES_DEFS.filter((d) => d.type === 'price' && visible[d.key]);
  const priceBounds = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const pt of sliced) {
      for (const def of activePriceDefs) {
        const v = def.accessor(pt);
        if (v !== null) {
          if (v < min) min = v;
          if (v > max) max = v;
        }
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 10000 };
    const pad = Math.max(200, Math.round((max - min) * 0.14));
    return { min: Math.max(0, min - pad), max: max + pad };
  }, [sliced, activePriceDefs]);

  const yPrice = (cents: number) => {
    const span = Math.max(100, priceBounds.max - priceBounds.min);
    return p1Top + p1H - ((cents - priceBounds.min) / span) * p1H;
  };

  // Rank bounds (lower rank = higher on chart? Keepa standard puts lower rank lower or inverted—here Keepa puts lower rank toward bottom so drops are clearly visible)
  const rankBounds = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const pt of sliced) {
      if (pt.salesRank !== null) {
        if (pt.salesRank < min) min = pt.salesRank;
        if (pt.salesRank > max) max = pt.salesRank;
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 100, max: 100000 };
    const pad = Math.max(500, Math.round((max - min) * 0.1));
    return { min: Math.max(1, min - pad), max: max + pad };
  }, [sliced]);

  const yRank = (rank: number) => {
    const span = Math.max(100, rankBounds.max - rankBounds.min);
    return p2Top + p2H - ((rank - rankBounds.min) / span) * p2H;
  };

  // Offer count bounds
  const countBounds = useMemo(() => {
    let max = 5;
    for (const pt of sliced) {
      if ((pt.countNew ?? 0) > max) max = pt.countNew!;
      if ((pt.countUsed ?? 0) > max) max = pt.countUsed!;
    }
    return { min: 0, max: max + 3 };
  }, [sliced]);

  const yCount = (c: number) => p3Top + p3H - (c / Math.max(1, countBounds.max)) * p3H;

  const hoverPoint = hoverIdx !== null ? sliced[hoverIdx] : sliced[sliced.length - 1];
  const hoverX = hoverPoint ? xForTs(hoverPoint.ts) : null;

  const toggleSeries = (key: string) =>
    setVisible((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="bp-card p-3 sm:p-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-[#232838]">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'day', label: 'Day' },
              { id: 'week', label: 'Week' },
              { id: 'month', label: 'Month' },
              { id: '3m', label: '3 Months' },
              { id: 'year', label: 'Year' },
              { id: 'all', label: 'All' },
            ] as const
          ).map((tf) => (
            <button
              key={tf.id}
              onClick={() => setTimeframe(tf.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                timeframe === tf.id
                  ? 'bg-brand-600 dark:bg-indigo-500 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#1C202E] dark:text-slate-300 dark:hover:bg-[#242A3D]'
              }`}
            >
              {tf.label}
            </button>
          ))}
        </div>

        {hoverPoint && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span className="font-semibold text-slate-800 dark:text-slate-200">{fmtShortDate(hoverPoint.ts)}</span>
            <span>
              Buy Box:{' '}
              <strong className="text-pink-600 dark:text-pink-400">{fmtMoney(hoverPoint.buyBoxCents)}</strong>
            </span>
            <span>
              Amazon:{' '}
              <strong className="text-orange-600 dark:text-orange-400">
                {hoverPoint.amazonCents ? fmtMoney(hoverPoint.amazonCents) : 'OOS'}
              </strong>
            </span>
            <span>
              Used: <strong className="text-slate-900 dark:text-slate-100">{fmtMoney(hoverPoint.usedCents)}</strong>
            </span>
            <span>
              Rank: <strong className="text-emerald-700 dark:text-emerald-400">{fmtRank(hoverPoint.salesRank)}</strong>
            </span>
          </div>
        )}
      </div>

      {/* Main Chart + Right Legend */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 mt-3 items-start">
        <div className="xl:col-span-8 relative">
          <svg
            viewBox={`0 0 ${width} ${totalH}`}
            className="w-full h-auto select-none overflow-visible"
            onMouseLeave={() => setHoverIdx(null)}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = ((e.clientX - rect.left) / rect.width) * width;
              const ratio = Math.min(1, Math.max(0, (relX - padL) / plotW));
              const idx = Math.min(
                sliced.length - 1,
                Math.max(0, Math.round(ratio * (sliced.length - 1)))
              );
              setHoverIdx(idx);
            }}
          >
            {/* Pane 1 Frame & Grid */}
            <rect
              x={padL}
              y={p1Top}
              width={plotW}
              height={p1H}
              fill={isDark ? '#11141D' : '#fcfcfd'}
              stroke={isDark ? '#252B3D' : '#e2e8f0'}
            />
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = p1Top + p1H * (1 - t);
              const val = Math.round(priceBounds.min + (priceBounds.max - priceBounds.min) * t);
              return (
                <g key={t}>
                  <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke={isDark ? '#1C202E' : '#f1f5f9'} />
                  <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill={isDark ? '#94a3b8' : '#64748b'}>
                    ${Math.round(val / 100)}
                  </text>
                </g>
              );
            })}

            {/* Amazon Shaded Area */}
            {visible.amazon && (
              <path
                d={buildAreaPath(sliced, (p) => p.amazonCents, xForTs, yPrice, p1Top + p1H)}
                fill={isDark ? 'rgba(249, 115, 22, 0.20)' : 'rgba(249, 115, 22, 0.16)'}
              />
            )}

            {/* Price Lines */}
            {activePriceDefs.map((def) => (
              <path
                key={def.key}
                d={buildStepPath(sliced, def.accessor, xForTs, yPrice)}
                fill="none"
                stroke={colorFor(def)}
                strokeWidth={def.key === 'buyBox' || def.key === 'amazon' ? 2.1 : 1.6}
                strokeDasharray={def.key === 'listPrice' ? '4 4' : undefined}
              />
            ))}

            {/* Pane 1 Label */}
            <text x={padL + 8} y={p1Top + 14} fontSize="11" fontWeight="600" fill={isDark ? '#cbd5e1' : '#475569'}>
              Price History ($)
            </text>

            {/* Pane 2: Sales Rank */}
            <rect
              x={padL}
              y={p2Top}
              width={plotW}
              height={p2H}
              fill={isDark ? '#11141D' : '#fcfcfd'}
              stroke={isDark ? '#252B3D' : '#e2e8f0'}
            />
            {[0, 0.5, 1].map((t) => {
              const y = p2Top + p2H * (1 - t);
              const val = Math.round(rankBounds.min + (rankBounds.max - rankBounds.min) * t);
              return (
                <g key={t}>
                  <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke={isDark ? '#1C202E' : '#f1f5f9'} />
                  <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill={isDark ? '#94a3b8' : '#64748b'}>
                    {val >= 1000 ? `${Math.round(val / 1000)}k` : val}
                  </text>
                </g>
              );
            })}
            {visible.salesRank && (
              <path
                d={buildStepPath(sliced, (p) => p.salesRank, xForTs, yRank)}
                fill="none"
                stroke={isDark ? '#4ade80' : '#16a34a'}
                strokeWidth={1.6}
              />
            )}
            <text x={padL + 8} y={p2Top + 14} fontSize="11" fontWeight="600" fill={isDark ? '#4ade80' : '#15803d'}>
              Sales Rank (BSR — drops indicate sales)
            </text>

            {/* Pane 3: Offers Count */}
            <rect
              x={padL}
              y={p3Top}
              width={plotW}
              height={p3H}
              fill={isDark ? '#11141D' : '#fcfcfd'}
              stroke={isDark ? '#252B3D' : '#e2e8f0'}
            />
            {[0, 0.5, 1].map((t) => {
              const y = p3Top + p3H * (1 - t);
              const val = Math.round(countBounds.max * t);
              return (
                <g key={t}>
                  <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke={isDark ? '#1C202E' : '#f1f5f9'} />
                  <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="10" fill={isDark ? '#94a3b8' : '#64748b'}>
                    {val}
                  </text>
                </g>
              );
            })}
            {visible.countNew && (
              <path
                d={buildStepPath(sliced, (p) => p.countNew, xForTs, yCount)}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={1.5}
              />
            )}
            {visible.countUsed && (
              <path
                d={buildStepPath(sliced, (p) => p.countUsed, xForTs, yCount)}
                fill="none"
                stroke={isDark ? '#94a3b8' : '#475569'}
                strokeWidth={1.5}
              />
            )}
            <text x={padL + 8} y={p3Top + 14} fontSize="11" fontWeight="600" fill={isDark ? '#cbd5e1' : '#475569'}>
              Offer Counts (New / Used)
            </text>

            {/* X-Axis Dates */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const ts = minTs + (maxTs - minTs) * t;
              const x = xForTs(ts);
              return (
                <text key={t} x={x} y={totalH - 6} textAnchor="middle" fontSize="10" fill={isDark ? '#94a3b8' : '#64748b'}>
                  {fmtShortDate(ts)}
                </text>
              );
            })}

            {/* Synchronized Hover Crosshair */}
            {hoverX !== null && (
              <line
                x1={hoverX}
                y1={p1Top}
                x2={hoverX}
                y2={p3Top + p3H}
                stroke="#818cf8"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            )}
          </svg>
        </div>

        {/* Right-Hand Interactive Legend Toggles */}
        <div className="xl:col-span-4 border border-slate-200 dark:border-[#232838] rounded-xl p-2.5 bg-slate-50/70 dark:bg-[#11141D] space-y-1 self-start">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5 px-1">
            Chart Series Legend
          </div>
          {SERIES_DEFS.map((def) => {
            const on = visible[def.key];
            const val = hoverPoint ? def.accessor(hoverPoint) : null;
            const formatted =
              def.type === 'price'
                ? fmtMoney(val)
                : def.type === 'rank'
                  ? fmtRank(val)
                  : val !== null
                    ? String(val)
                    : '—';
            return (
              <button
                key={def.key}
                onClick={() => toggleSeries(def.key)}
                className={`w-full flex items-center justify-between px-2.5 py-1 rounded-lg text-xs transition-colors ${
                  on
                    ? 'bg-white dark:bg-[#1C202E] shadow-2xs text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-[#2D3448]'
                    : 'text-slate-400 dark:text-slate-500 hover:bg-white/60 dark:hover:bg-[#191D2B]'
                }`}
              >
                <span className="flex items-center gap-2 whitespace-nowrap">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: on ? colorFor(def) : isDark ? '#334155' : '#cbd5e1' }}
                  />
                  <span>{def.label}</span>
                </span>
                <span className="font-mono font-semibold ml-2 whitespace-nowrap tabular-nums">{formatted}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
