import React, { useMemo, useState } from 'react';
import {
  Bell,
  Download,
  Filter,
  Flame,
  FolderTree,
  Search,
  Star,
  Store,
  Trash2,
} from 'lucide-react';
import {
  queryDeals,
  queryProductFinder,
  type BindingType,
  type BookProduct,
  type PriceAlertRule,
  type ProductFinderQuery,
} from '@bookpulse/core';
import { KeepaChart } from '../components/KeepaChart';
import type { WorkspaceSnapshot } from '../lib/provider';
import { downloadCsv, fmtCompactRank, fmtMoney, fmtRank } from '../lib/format';

type KeepaSubView = 'product' | 'finder' | 'deals' | 'bestsellers' | 'sellers' | 'alerts';
type ProductSubTab = 'stats' | 'offers' | 'buybox' | 'track' | 'json';

interface KeepaExplorerPageProps {
  snapshot: WorkspaceSnapshot;
  selectedAsin: string;
  onSelectAsin: (asin: string) => void;
  onCreateAlert: (alert: Omit<PriceAlertRule, 'id' | 'triggered' | 'createdAt'>) => Promise<void>;
  onDeleteAlert: (id: string) => Promise<void>;
  onGetStats: (product: BookProduct) => {
    amazon: { current: number | null; min: number | null; max: number | null; avg30: number | null; avg90: number | null; avg180: number | null };
    newPrice: { current: number | null; min: number | null; max: number | null; avg30: number | null; avg90: number | null; avg180: number | null };
    usedPrice: { current: number | null; min: number | null; max: number | null; avg30: number | null; avg90: number | null; avg180: number | null };
    buyBox: { current: number | null; min: number | null; max: number | null; avg30: number | null; avg90: number | null; avg180: number | null };
    salesRank: { current: number | null; min: number | null; max: number | null; avg30: number | null; avg90: number | null; avg180: number | null };
  };
}

export const KeepaExplorerPage: React.FC<KeepaExplorerPageProps> = ({
  snapshot,
  selectedAsin,
  onSelectAsin,
  onCreateAlert,
  onDeleteAlert,
  onGetStats,
}) => {
  const [subView, setSubView] = useState<KeepaSubView>('product');
  const [productTab, setProductTab] = useState<ProductSubTab>('stats');

  // Product Finder Filters
  const [finderQuery, setFinderQuery] = useState<ProductFinderQuery>({
    sortBy: 'rank',
    sortDir: 'asc',
  });

  // Deals Filters
  const [dealInterval, setDealInterval] = useState<'7d' | '30d'>('7d');
  const [dealMinDrop, setDealMinDrop] = useState(15);
  const [dealCondition, setDealCondition] = useState<'ALL' | 'NEW' | 'USED' | 'WAREHOUSE'>('ALL');
  const [dealViewMode, setDealViewMode] = useState<'boxes' | 'table'>('boxes');

  // Best Sellers Category Tree
  const [activeCategoryId, setActiveCategoryId] = useState<string>('books-root');
  const [bestSellerRankBasis, setBestSellerRankBasis] = useState<'current' | 'asr'>('current');

  // Seller Lookup
  const [selectedSellerName, setSelectedSellerName] = useState<string>('Apex Book Vault');

  // Track alert form
  const [alertMetric, setAlertMetric] = useState<PriceAlertRule['metric']>('USED');
  const [alertTargetInput, setAlertTargetInput] = useState('25.00');
  const [alertEmail, setAlertEmail] = useState(true);
  const [alertTelegram, setAlertTelegram] = useState(true);

  const activeProduct = useMemo(
    () => snapshot.catalog.find((p) => p.asin === selectedAsin) ?? snapshot.catalog[0],
    [snapshot.catalog, selectedAsin]
  );

  const stats = useMemo(() => onGetStats(activeProduct), [activeProduct, onGetStats]);

  const finderResults = useMemo(
    () => queryProductFinder(snapshot.catalog, finderQuery),
    [snapshot.catalog, finderQuery]
  );

  const finderInsights = useMemo(() => {
    const count = Math.max(1, finderResults.length);
    const avgBb = Math.round(
      finderResults.reduce((s, p) => s + p.avgBuyBoxNew6mCents, 0) / count
    );
    const fbaCount = finderResults.filter((p) =>
      p.offers.some((o) => o.isBuyBoxWinner && o.channel === 'FBA')
    ).length;
    const avgRating =
      Math.round((finderResults.reduce((s, p) => s + p.rating, 0) / count) * 10) / 10;
    const publishers = new Set(finderResults.map((p) => p.publisher)).size;
    return {
      avgBb,
      fbaPct: Math.round((fbaCount / count) * 100),
      avgRating,
      publishers,
    };
  }, [finderResults]);

  const dealsList = useMemo(
    () =>
      queryDeals(snapshot.catalog, {
        minDropPct: dealMinDrop,
        interval: dealInterval,
        condition: dealCondition,
      }),
    [snapshot.catalog, dealMinDrop, dealInterval, dealCondition]
  );

  const categoryProducts = useMemo(() => {
    const base =
      activeCategoryId === 'books-root'
        ? snapshot.catalog
        : snapshot.catalog.filter((p) => p.categoryId === activeCategoryId);
    return [...base].sort((a, b) =>
      bestSellerRankBasis === 'current' ? a.currentRank - b.currentRank : a.asr6m - b.asr6m
    );
  }, [snapshot.catalog, activeCategoryId, bestSellerRankBasis]);

  const sellerDirectory = useMemo(() => {
    const map = new Map<
      string,
      {
        sellerId: string;
        sellerName: string;
        rating: number;
        count: number;
        channel: string;
        asins: Array<{ product: BookProduct; priceCents: number; condition: string; isBb: boolean }>;
      }
    >();
    for (const p of snapshot.catalog) {
      for (const o of p.offers) {
        const entry = map.get(o.sellerName) ?? {
          sellerId: o.sellerId,
          sellerName: o.sellerName,
          rating: o.feedbackRating,
          count: o.feedbackCount,
          channel: o.channel,
          asins: [],
        };
        entry.asins.push({
          product: p,
          priceCents: o.priceCents + o.shippingCents,
          condition: o.condition,
          isBb: o.isBuyBoxWinner,
        });
        map.set(o.sellerName, entry);
      }
    }
    return Array.from(map.values());
  }, [snapshot.catalog]);

  const currentSeller =
    sellerDirectory.find((s) => s.sellerName === selectedSellerName) ?? sellerDirectory[0];

  const openProductChart = (asin: string) => {
    onSelectAsin(asin);
    setSubView('product');
  };

  return (
    <div className="space-y-5">
      {/* Keepa Header & Navigation Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Keepa Market Intelligence Suite
          </h1>
          <p className="text-sm text-slate-500">
            365-day price/rank charts · Buy Box stats · Product Finder · Deals · Category Tree · Alerts
          </p>
        </div>

        <div className="flex flex-wrap gap-1 bg-white border border-slate-200 rounded-xl p-1">
          {(
            [
              { id: 'product', label: 'Product Viewer', icon: Search },
              { id: 'finder', label: 'Product Finder', icon: Filter },
              { id: 'deals', label: 'Deals', icon: Flame },
              { id: 'bestsellers', label: 'Best Sellers & Tree', icon: FolderTree },
              { id: 'sellers', label: 'Seller Lookup', icon: Store },
              { id: 'alerts', label: `Tracking (${snapshot.alerts.length})`, icon: Bell },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setSubView(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  subView === t.id
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* VIEW 1: PRODUCT VIEWER & INTERACTIVE KEEPA CHART */}
      {subView === 'product' && (
        <div className="space-y-4">
          {/* Product Picker + Header */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="h-14 w-12 rounded-lg shrink-0 flex items-center justify-center text-xs font-extrabold tracking-wide text-white text-center p-1"
                style={{ backgroundColor: activeProduct.coverColor }}
                title={activeProduct.binding}
              >
                {activeProduct.binding === 'Hardcover'
                  ? 'HC'
                  : activeProduct.binding === 'Paperback'
                    ? 'PB'
                    : activeProduct.binding === 'Spiral-bound'
                      ? 'SP'
                      : 'BK'}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-base text-slate-900 truncate">
                  {activeProduct.title}
                </div>
                <div className="text-xs text-slate-500 flex flex-wrap gap-2 mt-0.5">
                  <span>{activeProduct.authors.join(', ')}</span>
                  <span>· ASIN: {activeProduct.asin}</span>
                  <span>· ISBN-13: {activeProduct.isbn13}</span>
                  <span>· {activeProduct.categoryPath.join(' › ')}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                value={activeProduct.asin}
                onChange={(e) => onSelectAsin(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium bg-white max-w-xs"
              >
                {snapshot.catalog.map((b) => (
                  <option key={b.asin} value={b.asin}>
                    {b.asin} — {b.title.slice(0, 44)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <KeepaChart product={activeProduct} />

          {/* Sub-Tabs below Keepa Chart */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="flex flex-wrap border-b border-slate-200 bg-slate-50 px-3 pt-2 gap-1">
              {(
                [
                  { id: 'stats', label: 'Price History Stats' },
                  { id: 'offers', label: `Offers (${activeProduct.offers.length})` },
                  { id: 'buybox', label: 'Buy Box Statistics' },
                  { id: 'track', label: 'Track Product' },
                  { id: 'json', label: 'Data / Keepa csv[0..35]' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setProductTab(tab.id)}
                  className={`px-4 py-2 text-xs font-semibold rounded-t-xl border-b-2 transition-colors ${
                    productTab === tab.id
                      ? 'bg-white border-brand-600 text-brand-600'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-4 sm:p-5">
              {productTab === 'stats' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-400 uppercase">
                        <th className="py-2">Metric</th>
                        <th className="py-2 text-right">Current</th>
                        <th className="py-2 text-right">Lowest</th>
                        <th className="py-2 text-right">Highest</th>
                        <th className="py-2 text-right">30d Avg</th>
                        <th className="py-2 text-right">90d Avg</th>
                        <th className="py-2 text-right">180d Avg</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[
                        { label: 'Amazon', s: stats.amazon, isRank: false },
                        { label: 'Buy Box', s: stats.buyBox, isRank: false },
                        { label: 'New', s: stats.newPrice, isRank: false },
                        { label: 'Used', s: stats.usedPrice, isRank: false },
                        { label: 'Sales Rank', s: stats.salesRank, isRank: true },
                      ].map((row) => (
                        <tr key={row.label} className="hover:bg-slate-50">
                          <td className="py-2.5 font-bold text-slate-800">{row.label}</td>
                          <td className="py-2.5 text-right font-semibold">
                            {row.isRank ? fmtRank(row.s.current) : fmtMoney(row.s.current)}
                          </td>
                          <td className="py-2.5 text-right text-emerald-700 font-semibold">
                            {row.isRank ? fmtRank(row.s.min) : fmtMoney(row.s.min)}
                          </td>
                          <td className="py-2.5 text-right text-rose-600">
                            {row.isRank ? fmtRank(row.s.max) : fmtMoney(row.s.max)}
                          </td>
                          <td className="py-2.5 text-right">
                            {row.isRank ? fmtRank(row.s.avg30) : fmtMoney(row.s.avg30)}
                          </td>
                          <td className="py-2.5 text-right">
                            {row.isRank ? fmtRank(row.s.avg90) : fmtMoney(row.s.avg90)}
                          </td>
                          <td className="py-2.5 text-right font-semibold">
                            {row.isRank ? fmtRank(row.s.avg180) : fmtMoney(row.s.avg180)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {productTab === 'offers' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-400 uppercase">
                        <th className="py-2">Seller</th>
                        <th className="py-2">Channel</th>
                        <th className="py-2">Condition</th>
                        <th className="py-2 text-right">Price + Ship</th>
                        <th className="py-2 text-right">Stock</th>
                        <th className="py-2 text-right">Rating</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeProduct.offers.map((o) => (
                        <tr key={o.id} className="hover:bg-slate-50">
                          <td className="py-2.5 font-semibold text-slate-800">
                            <button
                              onClick={() => {
                                setSelectedSellerName(o.sellerName);
                                setSubView('sellers');
                              }}
                              className="hover:text-brand-600 hover:underline text-left"
                            >
                              {o.sellerName}
                            </button>{' '}
                            {o.isBuyBoxWinner && (
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-pink-100 text-pink-700 text-[10px]">
                                Buy Box
                              </span>
                            )}
                            {o.isJustLaunched && (
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                                Just Launched
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 font-semibold">{o.channel}</td>
                          <td className="py-2.5">{o.condition.replace(/_/g, ' ')}</td>
                          <td className="py-2.5 text-right font-bold">
                            {fmtMoney(o.priceCents + o.shippingCents)}
                          </td>
                          <td className="py-2.5 text-right">{o.stockQty}</td>
                          <td className="py-2.5 text-right">
                            {o.feedbackRating}% ({o.feedbackCount.toLocaleString()})
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {productTab === 'buybox' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-400 uppercase">
                        <th className="py-2">Seller</th>
                        <th className="py-2">Fulfillment</th>
                        <th className="py-2 text-right">30d Share</th>
                        <th className="py-2 text-right">90d Share</th>
                        <th className="py-2 text-right">180d Share</th>
                        <th className="py-2 text-right">Avg BB Price</th>
                        <th className="py-2 text-right">Last Won</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeProduct.buyBoxStats.map((st) => (
                        <tr key={st.sellerId} className="hover:bg-slate-50">
                          <td className="py-2.5 font-semibold text-slate-900">{st.sellerName}</td>
                          <td className="py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-full font-semibold text-[10px] ${
                                st.isAmazon
                                  ? 'bg-orange-100 text-orange-800'
                                  : st.channel === 'FBA'
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {st.isAmazon ? 'Amazon' : st.channel}
                            </span>
                          </td>
                          <td className="py-2.5 text-right font-bold">{st.share30d}%</td>
                          <td className="py-2.5 text-right">{st.share90d}%</td>
                          <td className="py-2.5 text-right">{st.share180d}%</td>
                          <td className="py-2.5 text-right font-semibold">
                            {fmtMoney(st.avgPriceCents)}
                          </td>
                          <td className="py-2.5 text-right text-slate-500">
                            {st.lastWonMinutesAgo < 60
                              ? `${st.lastWonMinutesAgo}m ago`
                              : `${Math.round(st.lastWonMinutesAgo / 60)}h ago`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {productTab === 'track' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const raw = parseFloat(alertTargetInput) || 20;
                    const targetValue =
                      alertMetric === 'SALES_RANK' ? Math.round(raw) : Math.round(raw * 100);
                    await onCreateAlert({
                      asin: activeProduct.asin,
                      title: activeProduct.title,
                      metric: alertMetric,
                      targetValue,
                      notifyEmail: alertEmail,
                      notifyTelegram: alertTelegram,
                      notifyWebhook: false,
                    });
                    setSubView('alerts');
                  }}
                  className="max-w-lg space-y-3 text-xs"
                >
                  <div className="font-bold text-sm text-slate-900">
                    Set Price / Sales Rank Trap for {activeProduct.asin}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">Metric</label>
                      <select
                        value={alertMetric}
                        onChange={(e) =>
                          setAlertMetric(e.target.value as PriceAlertRule['metric'])
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                      >
                        <option value="USED">Used Lowest ($)</option>
                        <option value="NEW">New Lowest ($)</option>
                        <option value="BUY_BOX">Buy Box ($)</option>
                        <option value="AMAZON">Amazon Direct ($)</option>
                        <option value="SALES_RANK">Sales Rank Drops Below (#)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        Target Threshold
                      </label>
                      <input
                        type="number"
                        step="0.50"
                        value={alertTargetInput}
                        onChange={(e) => setAlertTargetInput(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2"
                      />
                    </div>
                  </div>
                  <div className="flex gap-4">
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={alertEmail}
                        onChange={(e) => setAlertEmail(e.target.checked)}
                      />
                      Email Alert
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={alertTelegram}
                        onChange={(e) => setAlertTelegram(e.target.checked)}
                      />
                      Telegram Bot Push
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700"
                  >
                    Start Tracking Product
                  </button>
                </form>
              )}

              {productTab === 'json' && (
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <div className="text-xs text-slate-600">
                      Keepa-compatible integer stream arrays (<code className="font-mono">csv[0..35]</code>{' '}
                      with Keepa epoch minute timestamps).
                    </div>
                    <button
                      onClick={() =>
                        downloadCsv(
                          `${activeProduct.asin}-keepa-history.csv`,
                          ['Timestamp', 'Amazon', 'BuyBox', 'New', 'Used', 'SalesRank', 'OffersNew', 'OffersUsed'],
                          activeProduct.series.map((pt) => [
                            new Date(pt.ts).toISOString(),
                            pt.amazonCents !== null ? (pt.amazonCents / 100).toFixed(2) : '',
                            pt.buyBoxCents !== null ? (pt.buyBoxCents / 100).toFixed(2) : '',
                            pt.newCents !== null ? (pt.newCents / 100).toFixed(2) : '',
                            pt.usedCents !== null ? (pt.usedCents / 100).toFixed(2) : '',
                            pt.salesRank ?? '',
                            pt.countNew ?? '',
                            pt.countUsed ?? '',
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </button>
                  </div>
                  <pre className="rounded-xl bg-slate-900 text-emerald-300 p-4 text-[11px] overflow-x-auto max-h-64">
                    {JSON.stringify(
                      {
                        asin: activeProduct.asin,
                        title: activeProduct.title,
                        csvPreview: {
                          '0_AMAZON': activeProduct.keepaCsv[0]?.slice(0, 12) ?? null,
                          '1_NEW': activeProduct.keepaCsv[1]?.slice(0, 12) ?? null,
                          '2_USED': activeProduct.keepaCsv[2]?.slice(0, 12) ?? null,
                          '3_SALES': activeProduct.keepaCsv[3]?.slice(0, 12) ?? null,
                          '18_BUY_BOX': activeProduct.keepaCsv[18]?.slice(0, 12) ?? null,
                        },
                      },
                      null,
                      2
                    )}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: KEEPA PRODUCT FINDER */}
      {subView === 'finder' && (
        <div className="space-y-4">
          {/* Search Insights Bar */}
          <div className="bg-indigo-900 text-white rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
            <div>
              <div className="text-[11px] text-indigo-200">Matched Products</div>
              <div className="text-xl font-extrabold">{finderResults.length}</div>
            </div>
            <div>
              <div className="text-[11px] text-indigo-200">Avg Buy Box</div>
              <div className="text-xl font-extrabold">{fmtMoney(finderInsights.avgBb)}</div>
            </div>
            <div>
              <div className="text-[11px] text-indigo-200">Sold via FBA</div>
              <div className="text-xl font-extrabold">{finderInsights.fbaPct}%</div>
            </div>
            <div>
              <div className="text-[11px] text-indigo-200">Publishers</div>
              <div className="text-xl font-extrabold">{finderInsights.publishers}</div>
            </div>
            <div>
              <div className="text-[11px] text-indigo-200">Avg Rating</div>
              <div className="text-xl font-extrabold">{finderInsights.avgRating} ★</div>
            </div>
          </div>

          {/* Filters */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs">
              <input
                type="text"
                placeholder="Search title / ASIN..."
                value={finderQuery.search ?? ''}
                onChange={(e) => setFinderQuery({ ...finderQuery, search: e.target.value })}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <select
                value={finderQuery.categoryId ?? ''}
                onChange={(e) =>
                  setFinderQuery({ ...finderQuery, categoryId: e.target.value || undefined })
                }
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
              >
                <option value="">All Categories</option>
                {snapshot.categories
                  .filter((c) => c.parentId !== null)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
              <select
                value={finderQuery.binding ?? ''}
                onChange={(e) =>
                  setFinderQuery({ ...finderQuery, binding: (e.target.value as BindingType) || undefined })
                }
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
              >
                <option value="">Any Binding</option>
                <option value="Hardcover">Hardcover</option>
                <option value="Paperback">Paperback</option>
                <option value="Spiral-bound">Spiral-bound</option>
              </select>
              <input
                type="number"
                placeholder="Max 6mo ASR"
                value={finderQuery.maxAsr ?? ''}
                onChange={(e) =>
                  setFinderQuery({
                    ...finderQuery,
                    maxAsr: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <input
                type="number"
                placeholder="Min Sold Days"
                value={finderQuery.minSoldDays ?? ''}
                onChange={(e) =>
                  setFinderQuery({
                    ...finderQuery,
                    minSoldDays: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <input
                type="number"
                placeholder="Min Used ($)"
                value={finderQuery.minUsedCents !== undefined ? finderQuery.minUsedCents / 100 : ''}
                onChange={(e) =>
                  setFinderQuery({
                    ...finderQuery,
                    minUsedCents: e.target.value ? Math.round(Number(e.target.value) * 100) : undefined,
                  })
                }
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <input
                type="number"
                placeholder="Min Amz OOS %"
                value={finderQuery.minAmazonOosPct ?? ''}
                onChange={(e) =>
                  setFinderQuery({
                    ...finderQuery,
                    minAmazonOosPct: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <input
                type="number"
                placeholder="Max FBA Offers"
                value={finderQuery.maxFbaOffers ?? ''}
                onChange={(e) =>
                  setFinderQuery({
                    ...finderQuery,
                    maxFbaOffers: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <label className="inline-flex items-center gap-1.5 px-2 py-1.5">
                <input
                  type="checkbox"
                  checked={Boolean(finderQuery.excludeAmazonBuyBox)}
                  onChange={(e) =>
                    setFinderQuery({ ...finderQuery, excludeAmazonBuyBox: e.target.checked })
                  }
                />
                <span>Exclude Amz Buy Box</span>
              </label>
              <button
                onClick={() => setFinderQuery({ sortBy: 'rank', sortDir: 'asc' })}
                className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold hover:bg-slate-50"
              >
                Reset Filters
              </button>
              <button
                onClick={() =>
                  downloadCsv(
                    'keepa-product-finder.csv',
                    ['ASIN', 'ISBN13', 'Title', 'Rank', 'ASR6m', 'SoldDays', 'UsedAvgBB', 'NewAvgBB'],
                    finderResults.map((r) => [
                      r.asin,
                      r.isbn13,
                      r.title,
                      r.currentRank,
                      r.asr6m,
                      r.soldDays6m,
                      (r.avgBuyBoxUsed6mCents / 100).toFixed(2),
                      (r.avgBuyBoxNew6mCents / 100).toFixed(2),
                    ])
                  )
                }
                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-brand-600 text-white font-semibold hover:bg-brand-700"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            </div>
          </div>

          {/* Results Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                  <th className="p-3">Product</th>
                  <th className="p-3">Category</th>
                  <th className="p-3 text-right">Current Rank</th>
                  <th className="p-3 text-right">6mo ASR</th>
                  <th className="p-3 text-right">Sold Days</th>
                  <th className="p-3 text-right">Used Avg BB</th>
                  <th className="p-3 text-right">New Avg BB</th>
                  <th className="p-3 text-right">Amz OOS%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {finderResults.map((p) => (
                  <tr
                    key={p.asin}
                    onClick={() => openProductChart(p.asin)}
                    className="hover:bg-brand-50/40 cursor-pointer"
                  >
                    <td className="p-3 max-w-xs">
                      <div className="font-semibold text-slate-900 truncate">{p.title}</div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {p.asin} · {p.binding}
                      </div>
                    </td>
                    <td className="p-3 text-slate-600">{p.categoryPath[1] ?? 'Books'}</td>
                    <td className="p-3 text-right font-semibold">{fmtCompactRank(p.currentRank)}</td>
                    <td className="p-3 text-right font-semibold text-brand-700">
                      {fmtCompactRank(p.asr6m)}
                    </td>
                    <td className="p-3 text-right font-bold text-emerald-700">{p.soldDays6m}d</td>
                    <td className="p-3 text-right font-semibold">
                      {fmtMoney(p.avgBuyBoxUsed6mCents)}
                    </td>
                    <td className="p-3 text-right">{fmtMoney(p.avgBuyBoxNew6mCents)}</td>
                    <td className="p-3 text-right">{p.amazonOosPct90d}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: KEEPA DEALS */}
      {subView === 'deals' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={dealCondition}
                onChange={(e) => setDealCondition(e.target.value as typeof dealCondition)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 bg-white font-semibold"
              >
                <option value="ALL">Deal Type: All</option>
                <option value="NEW">New</option>
                <option value="USED">Used</option>
                <option value="WAREHOUSE">Warehouse Deals</option>
              </select>
              <select
                value={dealInterval}
                onChange={(e) => setDealInterval(e.target.value as '7d' | '30d')}
                className="rounded-lg border border-slate-300 px-3 py-1.5 bg-white font-semibold"
              >
                <option value="7d">Drop Interval: Week</option>
                <option value="30d">Drop Interval: Month</option>
              </select>
              <label className="flex items-center gap-2">
                <span className="font-semibold text-slate-600">Min Drop %: {dealMinDrop}%</span>
                <input
                  type="range"
                  min="5"
                  max="40"
                  value={dealMinDrop}
                  onChange={(e) => setDealMinDrop(Number(e.target.value))}
                />
              </label>
            </div>
            <div className="flex gap-1 bg-slate-100 p-0.5 rounded-lg">
              {(['boxes', 'table'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setDealViewMode(m)}
                  className={`px-2.5 py-1 rounded-md font-semibold capitalize ${
                    dealViewMode === m ? 'bg-white shadow-2xs text-slate-900' : 'text-slate-500'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {dealViewMode === 'boxes' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {dealsList.map((p) => {
                const drop = dealInterval === '7d' ? p.dropPct7d : p.dropPct30d;
                const latest = p.series[p.series.length - 1];
                return (
                  <button
                    key={p.asin}
                    onClick={() => openProductChart(p.asin)}
                    className="text-left bg-white rounded-2xl border border-slate-200 p-4 hover:border-brand-500 transition-colors space-y-2"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-xs font-extrabold">
                        -{drop}%
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        {fmtCompactRank(p.currentRank)}
                      </span>
                    </div>
                    <div className="font-bold text-sm text-slate-900 line-clamp-2">{p.title}</div>
                    <div className="flex justify-between text-xs pt-2 border-t border-slate-100">
                      <span>
                        Buy Box: <strong>{fmtMoney(latest?.buyBoxCents)}</strong>
                      </span>
                      <span>
                        Used: <strong>{fmtMoney(latest?.usedCents)}</strong>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                    <th className="p-3">Drop</th>
                    <th className="p-3">Title</th>
                    <th className="p-3 text-right">Current BB</th>
                    <th className="p-3 text-right">6m Avg BB</th>
                    <th className="p-3 text-right">Rank</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dealsList.map((p) => (
                    <tr
                      key={p.asin}
                      onClick={() => openProductChart(p.asin)}
                      className="hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="p-3 font-extrabold text-rose-600">
                        -{dealInterval === '7d' ? p.dropPct7d : p.dropPct30d}%
                      </td>
                      <td className="p-3 font-semibold text-slate-900">{p.title}</td>
                      <td className="p-3 text-right font-bold">
                        {fmtMoney(p.series[p.series.length - 1]?.buyBoxCents)}
                      </td>
                      <td className="p-3 text-right">{fmtMoney(p.avgBuyBoxNew6mCents)}</td>
                      <td className="p-3 text-right">{fmtCompactRank(p.currentRank)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* VIEW 4: BEST SELLERS & CATEGORY TREE */}
      {subView === 'bestsellers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
            <div className="text-xs font-bold uppercase text-slate-400 mb-2">Category Tree</div>
            {snapshot.categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategoryId(cat.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold ${
                  cat.parentId ? 'pl-6' : ''
                } ${
                  activeCategoryId === cat.id
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{cat.name}</span>
                <span className="text-slate-400">{cat.itemCount}</span>
              </button>
            ))}
          </div>
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm text-slate-900">Best Sellers Leaderboard</div>
              <div className="flex gap-1 bg-slate-100 p-0.5 rounded-lg text-xs">
                <button
                  onClick={() => setBestSellerRankBasis('current')}
                  className={`px-2.5 py-1 rounded-md font-semibold ${
                    bestSellerRankBasis === 'current' ? 'bg-white shadow-2xs' : ''
                  }`}
                >
                  Current Rank
                </button>
                <button
                  onClick={() => setBestSellerRankBasis('asr')}
                  className={`px-2.5 py-1 rounded-md font-semibold ${
                    bestSellerRankBasis === 'asr' ? 'bg-white shadow-2xs' : ''
                  }`}
                >
                  180d Average
                </button>
              </div>
            </div>
            <div className="divide-y divide-slate-100">
              {categoryProducts.map((p, i) => (
                <button
                  key={p.asin}
                  onClick={() => openProductChart(p.asin)}
                  className="w-full text-left py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 px-2 rounded-lg"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-xs font-bold text-slate-400">#{i + 1}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">{p.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.authors[0]} · {p.soldDays6m} Sold Days
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-xs">
                    <div className="font-bold text-emerald-700">{fmtCompactRank(p.currentRank)}</div>
                    <div className="text-[11px] text-slate-400">ASR {fmtCompactRank(p.asr6m)}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* VIEW 5: SELLER LOOKUP */}
      {subView === 'sellers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <div className="text-xs font-bold uppercase text-slate-400">Tracked Sellers</div>
            {sellerDirectory.map((s) => (
              <button
                key={s.sellerId}
                onClick={() => setSelectedSellerName(s.sellerName)}
                className={`w-full text-left p-2.5 rounded-xl border text-xs ${
                  currentSeller?.sellerName === s.sellerName
                    ? 'border-brand-500 bg-brand-50'
                    : 'border-slate-100 hover:bg-slate-50'
                }`}
              >
                <div className="font-bold text-slate-900">{s.sellerName}</div>
                <div className="text-slate-500 flex justify-between mt-0.5">
                  <span>
                    {s.rating}% positive · {s.count.toLocaleString()} ratings
                  </span>
                  <span>{s.asins.length} ASINs</span>
                </div>
              </button>
            ))}
          </div>
          {currentSeller && (
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{currentSeller.sellerName}</h2>
                  <div className="text-xs text-slate-500 font-mono">
                    Seller ID: {currentSeller.sellerId} · Channel: {currentSeller.channel}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600 bg-amber-50 px-3 py-1.5 rounded-xl">
                  <Star className="h-4 w-4 fill-amber-500" />
                  {currentSeller.rating}% positive ({currentSeller.count.toLocaleString()} ratings)
                </div>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {currentSeller.asins.map((row, idx) => (
                  <div
                    key={`${row.product.asin}-${idx}`}
                    onClick={() => openProductChart(row.product.asin)}
                    className="py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 cursor-pointer px-2 rounded-lg"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">
                        {row.product.title}
                      </div>
                      <div className="text-slate-500">
                        {row.condition.replace(/_/g, ' ')} {row.isBb && '· Holds Buy Box 🏆'}
                      </div>
                    </div>
                    <div className="font-bold text-slate-900 shrink-0">
                      {fmtMoney(row.priceCents)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 6: TRACKING & ALERTS */}
      {subView === 'alerts' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="font-bold text-sm text-slate-900">
            Active Price &amp; Sales Rank Alerts ({snapshot.alerts.length})
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {snapshot.alerts.map((a) => (
              <div key={a.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900">{a.title}</div>
                  <div className="text-slate-500">
                    Trigger when <strong>{a.metric}</strong> ≤{' '}
                    <strong>
                      {a.metric === 'SALES_RANK' ? fmtRank(a.targetValue) : fmtMoney(a.targetValue)}
                    </strong>{' '}
                    · {a.notifyEmail ? 'Email' : ''} {a.notifyTelegram ? 'Telegram' : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-bold ${
                      a.triggered
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {a.triggered ? 'TRIGGERED' : 'WATCHING'}
                  </span>
                  <button
                    onClick={() => openProductChart(a.asin)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 font-semibold hover:bg-slate-50"
                  >
                    Chart
                  </button>
                  <button
                    onClick={() => onDeleteAlert(a.id)}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                    aria-label="Delete alert"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
