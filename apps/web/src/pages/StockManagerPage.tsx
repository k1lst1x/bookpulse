import React, { useEffect, useMemo, useState } from 'react';
import { Download, Lock, Printer, Trash2, TrendingUp, X } from 'lucide-react';
import { calculateBookFees, type InventoryItem, type SkuHealthTag } from '@bookpulse/core';
import type { LabelData } from '../components/PrintableLabelModal';
import type { WorkspaceSnapshot } from '../lib/provider';
import { downloadCsv, fmtCompactRank, fmtMoney } from '../lib/format';

interface StockManagerPageProps {
  snapshot: WorkspaceSnapshot;
  initialTagFilter?: string;
  onUpdateItem: (sku: string, patch: Partial<InventoryItem>) => Promise<void>;
  onBulkAction: (input: {
    skus: string[];
    action: 'ASSIGN_RULE' | 'APPLY_MIN_MAX_PCT' | 'LOCK_PRICE' | 'UNLOCK_PRICE' | 'CREATE_REMOVAL';
    repricerRuleId?: string;
    minPct?: number;
    maxPct?: number;
    removalType?: 'RETURN' | 'DISPOSE';
  }) => Promise<void>;
  onRepriceSelected: (skus: string[]) => Promise<void>;
  onOpenKeepa: (asin: string) => void;
  onPrintLabel: (label: LabelData) => void;
}

const TAG_COLORS: Record<SkuHealthTag, { badge: string; short: string }> = {
  WINNING_BUY_BOX: { badge: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300', short: 'BB' },
  BELOW_PAYOUT_LIMIT: { badge: 'bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300', short: 'LOW' },
  SUPPRESSED_BUY_BOX: { badge: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300', short: 'SUP' },
  HIGH_PRICE_ALERT: { badge: 'bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300', short: 'HI' },
  AGING_180_PLUS: { badge: 'bg-purple-100 text-purple-800 dark:bg-purple-500/15 dark:text-purple-300', short: 'AGE' },
  RESTRICTED: { badge: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300', short: 'RST' },
  MANUAL_LOCK: { badge: 'bg-slate-200 text-slate-800 dark:bg-slate-700/50 dark:text-slate-200', short: 'LCK' },
};

export const StockManagerPage: React.FC<StockManagerPageProps> = ({
  snapshot,
  initialTagFilter,
  onUpdateItem,
  onBulkAction,
  onRepriceSelected,
  onOpenKeepa,
  onPrintLabel,
}) => {
  const [viewMode, setViewMode] = useState<'all' | 'fbm' | 'removals'>('all');
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<'ALL' | 'FBA' | 'FBM'>('ALL');
  const [tagFilter, setTagFilter] = useState<string>(initialTagFilter ?? '');
  const [selectedSkus, setSelectedSkus] = useState<string[]>([]);
  const [inspectedSku, setInspectedSku] = useState<string | null>(
    snapshot.inventory[0]?.sku ?? null
  );
  const [draftShelf, setDraftShelf] = useState('');
  const [draftPrice, setDraftPrice] = useState('');

  useEffect(() => {
    setTagFilter(initialTagFilter ?? '');
  }, [initialTagFilter]);

  const filteredInventory = useMemo(() => {
    return snapshot.inventory.filter((item) => {
      if (viewMode === 'fbm' && item.channel !== 'FBM') return false;
      if (channelFilter !== 'ALL' && item.channel !== channelFilter) return false;
      if (tagFilter && !item.tags.includes(tagFilter as SkuHealthTag)) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const match =
          item.sku.toLowerCase().includes(q) ||
          item.asin.toLowerCase().includes(q) ||
          item.isbn13.includes(q) ||
          item.title.toLowerCase().includes(q) ||
          item.shelfLocation.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [snapshot.inventory, viewMode, channelFilter, tagFilter, search]);

  const inspectedItem =
    snapshot.inventory.find((i) => i.sku === inspectedSku) ?? null;

  useEffect(() => {
    if (
      inspectedSku !== null &&
      filteredInventory.length > 0 &&
      !filteredInventory.some((i) => i.sku === inspectedSku)
    ) {
      setInspectedSku(filteredInventory[0].sku);
    }
  }, [filteredInventory, inspectedSku]);

  useEffect(() => {
    if (!inspectedItem) return;
    setDraftShelf(inspectedItem.shelfLocation);
    setDraftPrice((inspectedItem.currentPriceCents / 100).toFixed(2));
  }, [inspectedItem?.sku, inspectedItem?.shelfLocation, inspectedItem?.currentPriceCents]);

  const commitShelfEdit = () => {
    if (!inspectedItem) return;
    const trimmed = draftShelf.trim();
    if (trimmed && trimmed !== inspectedItem.shelfLocation) {
      void onUpdateItem(inspectedItem.sku, { shelfLocation: trimmed });
    }
  };

  const commitPriceEdit = () => {
    if (!inspectedItem) return;
    const parsedCents = Math.round((parseFloat(draftPrice) || 0) * 100);
    if (parsedCents > 0 && parsedCents !== inspectedItem.currentPriceCents) {
      void onUpdateItem(inspectedItem.sku, { currentPriceCents: parsedCents });
    } else {
      setDraftPrice((inspectedItem.currentPriceCents / 100).toFixed(2));
    }
  };
  const inspectedProduct = inspectedItem
    ? snapshot.catalog.find((p) => p.asin === inspectedItem.asin)
    : undefined;
  const inspectedFees = inspectedItem
    ? calculateBookFees({
        salePriceCents: inspectedItem.currentPriceCents,
        buyCostCents: inspectedItem.buyCostCents,
        weightOz: inspectedItem.weightOz,
        dimensionsIn: inspectedProduct?.dimensionsIn,
        channel: inspectedItem.channel,
        settings: snapshot.settings,
      })
    : null;

  const toggleSelect = (sku: string) => {
    setSelectedSkus((prev) =>
      prev.includes(sku) ? prev.filter((x) => x !== sku) : [...prev, sku]
    );
  };

  const toggleAllVisible = () => {
    if (selectedSkus.length === filteredInventory.length) {
      setSelectedSkus([]);
    } else {
      setSelectedSkus(filteredInventory.map((i) => i.sku));
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            Stock Manager, FBM &amp; Removal Orders
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            SKU health tags · Split-screen Market Insights · Bulk min/max &amp; removal workflows
          </p>
        </div>

        <div className="flex bg-white dark:bg-[#161923] border border-slate-200 dark:border-[#232838] rounded-xl p-1 self-start">
          {(
            [
              { id: 'all', label: `All Inventory (${snapshot.inventory.length})` },
              {
                id: 'fbm',
                label: `FBM Manager (${snapshot.inventory.filter((i) => i.channel === 'FBM').length})`,
              },
              { id: 'removals', label: `Removals (${snapshot.removalOrders.length})` },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              onClick={() => setViewMode(m.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                viewMode === m.id
                  ? 'bg-brand-600 dark:bg-indigo-500 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1C202E]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* FBM Pipeline Strip */}
      {viewMode === 'fbm' && (
        <div className="bg-indigo-900 dark:bg-indigo-950/80 dark:border dark:border-indigo-500/30 text-white rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="font-bold">
            FBM Multi-Channel Workflow: List → Auto Price → Store → Order → Pick → Ship
          </div>
          <div className="flex flex-wrap gap-2">
            {['Amazon', 'eBay', 'Walmart', 'AbeBooks', 'Alibris'].map((mp) => (
              <span key={mp} className="px-2.5 py-1 rounded-full bg-white/15 font-semibold">
                {mp} Synced
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Removal Orders View */}
      {viewMode === 'removals' ? (
        <div className="bp-card p-5 space-y-3">
          <h2 className="font-bold text-sm text-slate-900 dark:text-slate-100">FBA Removal &amp; Disposal Orders</h2>
          <div className="divide-y divide-slate-100 dark:divide-[#202536] text-xs">
            {snapshot.removalOrders.map((rem) => (
              <div key={rem.id} className="py-3 space-y-1.5">
                <div className="flex flex-wrap justify-between gap-2 font-bold">
                  <span className="text-slate-900 dark:text-slate-100">
                    {rem.id} · {rem.type} ({rem.items.length} SKU)
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                    {rem.status} · Est. Fee {fmtMoney(rem.estimatedFeeCents)}
                  </span>
                </div>
                {rem.items.map((it) => (
                  <div key={it.sku} className="text-slate-600 dark:text-slate-400 pl-3">
                    • {it.sku} — {it.title} ({it.qty}x, Age {it.ageDays}d)
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Filter & Bulk Action Toolbar */}
          <div className="bp-card p-4 space-y-3">
            <div className="flex flex-wrap gap-2.5 items-center text-xs">
              <input
                type="text"
                placeholder="Filter SKU, ASIN, title, shelf..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="flex-1 min-w-[200px] bp-input px-3 py-1.5"
              />
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value as typeof channelFilter)}
                className="bp-select px-3 py-1.5 font-semibold"
              >
                <option value="ALL">All Channels</option>
                <option value="FBA">FBA Only</option>
                <option value="FBM">FBM Only</option>
              </select>
              <select
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                className="bp-select px-3 py-1.5 font-semibold"
              >
                <option value="">All Health Tags</option>
                <option value="WINNING_BUY_BOX">Winning Buy Box</option>
                <option value="BELOW_PAYOUT_LIMIT">Below Payout Limit</option>
                <option value="HIGH_PRICE_ALERT">High Price Alert</option>
                <option value="SUPPRESSED_BUY_BOX">Suppressed Buy Box</option>
                <option value="AGING_180_PLUS">Aging 180d+</option>
                <option value="MANUAL_LOCK">Manual Lock</option>
              </select>
              <button
                onClick={() =>
                  downloadCsv(
                    'bookpulse-inventory.csv',
                    ['SKU', 'ASIN', 'Title', 'Channel', 'Shelf', 'Price', 'Cost', 'ASR6m', 'AgeDays'],
                    filteredInventory.map((i) => [
                      i.sku,
                      i.asin,
                      i.title,
                      i.channel,
                      i.shelfLocation,
                      (i.currentPriceCents / 100).toFixed(2),
                      (i.buyCostCents / 100).toFixed(2),
                      i.asr6m,
                      i.ageDays,
                    ])
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bp-btn-ghost font-semibold"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            </div>

            {selectedSkus.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-[#232838] text-xs">
                <span className="font-bold text-brand-700 dark:text-indigo-300">{selectedSkus.length} selected:</span>
                <button
                  onClick={() => onRepriceSelected(selectedSkus)}
                  className="px-2.5 py-1 rounded-lg bg-brand-600 dark:bg-indigo-500 text-white font-semibold"
                >
                  Reprice Selected
                </button>
                <button
                  onClick={() =>
                    onBulkAction({
                      skus: selectedSkus,
                      action: 'APPLY_MIN_MAX_PCT',
                      minPct: 140,
                      maxPct: 320,
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bp-btn-ghost font-semibold"
                >
                  Apply 140%–320% Min/Max
                </button>
                <button
                  onClick={() => onBulkAction({ skus: selectedSkus, action: 'LOCK_PRICE' })}
                  className="px-2.5 py-1 rounded-lg bp-btn-ghost font-semibold"
                >
                  Lock Price
                </button>
                <button
                  onClick={async () => {
                    await onBulkAction({
                      skus: selectedSkus,
                      action: 'CREATE_REMOVAL',
                      removalType: 'RETURN',
                    });
                    setSelectedSkus([]);
                    setViewMode('removals');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Create FBA Removal
                </button>
              </div>
            )}
          </div>

          {/* Split Screen: Inventory Table + Instant Market Insights Drawer */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div
              className={`${
                inspectedItem ? 'xl:col-span-8' : 'xl:col-span-12'
              } bp-card overflow-x-auto`}
            >
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#232838] bg-slate-50 dark:bg-[#1C202E] text-slate-500 dark:text-slate-400 uppercase">
                    <th className="p-3 w-8">
                      <input
                        type="checkbox"
                        checked={
                          filteredInventory.length > 0 &&
                          selectedSkus.length === filteredInventory.length
                        }
                        onChange={toggleAllVisible}
                      />
                    </th>
                    <th className="p-3">SKU / Book</th>
                    <th className="p-3">Tags</th>
                    <th className="p-3">Ch / Shelf</th>
                    <th className="p-3 text-right">Price</th>
                    <th className="p-3 text-right">Min / Max</th>
                    <th className="p-3 text-right">ASR / Age</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#202536]">
                  {filteredInventory.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center">
                        <div className="text-sm font-medium text-slate-600 dark:text-slate-300">
                          No SKUs match the current filters
                        </div>
                        <div className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                          Adjust the search query, channel filter, or health tag to view inventory items.
                        </div>
                        {(search || channelFilter !== 'ALL' || tagFilter) && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearch('');
                              setChannelFilter('ALL');
                              setTagFilter('');
                            }}
                            className="mt-3 bp-btn-ghost px-3 py-1.5 text-xs font-semibold"
                          >
                            Clear Filters
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredInventory.map((item) => (
                    <tr
                      key={item.sku}
                      onClick={() => setInspectedSku(item.sku)}
                      className={`cursor-pointer hover:bg-brand-50/30 dark:hover:bg-indigo-500/10 ${
                        inspectedSku === item.sku ? 'bg-brand-50/50 dark:bg-indigo-500/15' : ''
                      }`}
                    >
                      <td className="p-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedSkus.includes(item.sku)}
                          onChange={() => toggleSelect(item.sku)}
                        />
                      </td>
                      <td className="p-3 max-w-[230px]">
                        <div className="font-mono font-bold text-slate-800 dark:text-slate-200">{item.sku}</div>
                        <div className="text-slate-600 dark:text-slate-400 truncate">{item.title}</div>
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1">
                          {item.tags.map((tag) => (
                            <span
                              key={tag}
                              title={tag}
                              className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${TAG_COLORS[tag].badge}`}
                            >
                              {TAG_COLORS[tag].short}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="p-3 font-mono text-slate-600 dark:text-slate-300">
                        <div>
                          {item.channel} ({item.qtyAvailable})
                        </div>
                        <div className="text-[10px] text-slate-400 dark:text-slate-500">{item.shelfLocation}</div>
                      </td>
                      <td className="p-3 text-right font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {fmtMoney(item.currentPriceCents)}
                      </td>
                      <td className="p-3 text-right text-slate-500 dark:text-slate-400 tabular-nums">
                        {fmtMoney(item.minPriceCents)} / {fmtMoney(item.maxPriceCents)}
                      </td>
                      <td className="p-3 text-right tabular-nums">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{fmtCompactRank(item.asr6m)}</div>
                        <div
                          className={`text-[10px] ${
                            item.ageDays >= 180 ? 'text-amber-700 dark:text-amber-400 font-bold' : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {item.ageDays}d
                        </div>
                      </td>
                    </tr>
                  ))
                  )}
                </tbody>
              </table>
            </div>

            {inspectedItem && inspectedFees && (
              <div className="xl:col-span-4 bp-card p-4 space-y-4 self-start">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase text-brand-600 dark:text-indigo-400">
                      Instant Market Insights
                    </div>
                    <div className="font-bold text-sm text-slate-900 dark:text-slate-100">{inspectedItem.title}</div>
                    <div className="text-xs font-mono text-slate-400 dark:text-slate-500">
                      {inspectedItem.sku} · {inspectedItem.asin}
                    </div>
                  </div>
                  <button
                    onClick={() => setInspectedSku(null)}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bp-tile p-2">
                    <div className="text-slate-400 dark:text-slate-500">6mo ASR</div>
                    <div className="font-bold text-slate-900 dark:text-slate-100">{fmtCompactRank(inspectedItem.asr6m)}</div>
                  </div>
                  <div className="bp-tile p-2">
                    <div className="text-slate-400 dark:text-slate-500">Sold Days</div>
                    <div className="font-bold text-brand-700 dark:text-indigo-300">{inspectedItem.soldDays6m}d</div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 p-2 border border-emerald-100 dark:border-emerald-500/25">
                    <div className="text-emerald-700 dark:text-emerald-300">Est. Payout</div>
                    <div className="font-bold text-emerald-800 dark:text-emerald-200 tabular-nums">
                      {fmtMoney(inspectedFees.netPayoutCents)}
                    </div>
                  </div>
                </div>

                {/* Inline Cost / Shelf / Lock Editor */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">Shelf Location</label>
                    <input
                      type="text"
                      value={draftShelf}
                      onChange={(e) => setDraftShelf(e.target.value)}
                      onBlur={commitShelfEdit}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitShelfEdit();
                        }
                      }}
                      className="w-full bp-input px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">Price ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      value={draftPrice}
                      onChange={(e) => setDraftPrice(e.target.value)}
                      onBlur={commitPriceEdit}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitPriceEdit();
                        }
                      }}
                      className="w-full bp-input px-2.5 py-1.5 font-bold"
                    />
                  </div>
                </div>

                {inspectedProduct && (
                  <div className="space-y-1 text-xs pt-2 border-t border-slate-100 dark:border-[#232838]">
                    <div className="font-semibold text-slate-700 dark:text-slate-300">Competitor Offers</div>
                    {inspectedProduct.offers.slice(0, 5).map((o) => (
                      <div key={o.id} className="flex justify-between">
                        <span className="text-slate-600 dark:text-slate-400">
                          {o.sellerName} ({o.channel}) {o.isBuyBoxWinner && '🏆'}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-200 tabular-nums">
                          {fmtMoney(o.priceCents + o.shippingCents)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-[#232838] text-xs">
                  <button
                    onClick={() =>
                      onUpdateItem(inspectedItem.sku, {
                        manualPriceLock: !inspectedItem.manualPriceLock,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bp-btn-ghost font-semibold"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    {inspectedItem.manualPriceLock ? 'Unlock Price' : 'Lock Price'}
                  </button>
                  <button
                    onClick={() =>
                      onPrintLabel({
                        sku: inspectedItem.sku,
                        asin: inspectedItem.asin,
                        title: inspectedItem.title,
                        condition: inspectedItem.condition,
                        channel: inspectedItem.channel,
                        priceCents: inspectedItem.currentPriceCents,
                        shelfLocation: inspectedItem.shelfLocation,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bp-btn-ghost font-semibold"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Ticket
                  </button>
                  <button
                    onClick={() => onOpenKeepa(inspectedItem.asin)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-600 dark:bg-indigo-500 text-white font-semibold"
                  >
                    <TrendingUp className="h-3.5 w-3.5" />
                    Keepa Chart
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
