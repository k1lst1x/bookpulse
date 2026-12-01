import React, { useMemo, useState } from 'react';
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
  WINNING_BUY_BOX: { badge: 'bg-emerald-100 text-emerald-800', short: 'BB' },
  BELOW_PAYOUT_LIMIT: { badge: 'bg-rose-100 text-rose-800', short: 'LOW' },
  SUPPRESSED_BUY_BOX: { badge: 'bg-amber-100 text-amber-800', short: 'SUP' },
  HIGH_PRICE_ALERT: { badge: 'bg-orange-100 text-orange-800', short: 'HI' },
  AGING_180_PLUS: { badge: 'bg-purple-100 text-purple-800', short: 'AGE' },
  RESTRICTED: { badge: 'bg-red-100 text-red-800', short: 'RST' },
  MANUAL_LOCK: { badge: 'bg-slate-200 text-slate-800', short: 'LCK' },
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
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Stock Manager, FBM &amp; Removal Orders
          </h1>
          <p className="text-sm text-slate-500">
            SKU health tags · Split-screen Market Insights · Bulk min/max &amp; removal workflows
          </p>
        </div>

        <div className="flex bg-white border border-slate-200 rounded-xl p-1 self-start">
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
                viewMode === m.id ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* FBM Pipeline Strip */}
      {viewMode === 'fbm' && (
        <div className="bg-indigo-900 text-white rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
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
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="font-bold text-sm text-slate-900">FBA Removal &amp; Disposal Orders</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {snapshot.removalOrders.map((rem) => (
              <div key={rem.id} className="py-3 space-y-1.5">
                <div className="flex flex-wrap justify-between gap-2 font-bold">
                  <span>
                    {rem.id} · {rem.type} ({rem.items.length} SKU)
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                    {rem.status} · Est. Fee {fmtMoney(rem.estimatedFeeCents)}
                  </span>
                </div>
                {rem.items.map((it) => (
                  <div key={it.sku} className="text-slate-600 pl-3">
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
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap gap-2.5 items-center text-xs">
              <input
                type="text"
                placeholder="Filter SKU, ASIN, title, shelf..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="flex-1 min-w-[200px] rounded-xl border border-slate-300 px-3 py-1.5"
              />
              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value as typeof channelFilter)}
                className="rounded-xl border border-slate-300 px-3 py-1.5 bg-white font-semibold"
              >
                <option value="ALL">All Channels</option>
                <option value="FBA">FBA Only</option>
                <option value="FBM">FBM Only</option>
              </select>
              <select
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-1.5 bg-white font-semibold"
              >
                <option value="">All Health Tags</option>
                <option value="WINNING_BUY_BOX">Winning Buy Box</option>
                <option value="BELOW_PAYOUT_LIMIT">Below Payout Limit</option>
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 font-semibold hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            </div>

            {selectedSkus.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                <span className="font-bold text-brand-700">{selectedSkus.length} selected:</span>
                <button
                  onClick={() => onRepriceSelected(selectedSkus)}
                  className="px-2.5 py-1 rounded-lg bg-brand-600 text-white font-semibold"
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
                  className="px-2.5 py-1 rounded-lg border border-slate-200 font-semibold hover:bg-slate-50"
                >
                  Apply 140%–320% Min/Max
                </button>
                <button
                  onClick={() => onBulkAction({ skus: selectedSkus, action: 'LOCK_PRICE' })}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 font-semibold hover:bg-slate-50"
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
              } bg-white rounded-2xl border border-slate-200 overflow-x-auto`}
            >
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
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
                <tbody className="divide-y divide-slate-100">
                  {filteredInventory.map((item) => (
                    <tr
                      key={item.sku}
                      onClick={() => setInspectedSku(item.sku)}
                      className={`cursor-pointer hover:bg-brand-50/30 ${
                        inspectedSku === item.sku ? 'bg-brand-50/50' : ''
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
                        <div className="font-mono font-bold text-slate-800">{item.sku}</div>
                        <div className="text-slate-600 truncate">{item.title}</div>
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
                      <td className="p-3 font-mono text-slate-600">
                        <div>
                          {item.channel} ({item.qtyAvailable})
                        </div>
                        <div className="text-[10px] text-slate-400">{item.shelfLocation}</div>
                      </td>
                      <td className="p-3 text-right font-bold text-slate-900">
                        {fmtMoney(item.currentPriceCents)}
                      </td>
                      <td className="p-3 text-right text-slate-500">
                        {fmtMoney(item.minPriceCents)} / {fmtMoney(item.maxPriceCents)}
                      </td>
                      <td className="p-3 text-right">
                        <div className="font-semibold">{fmtCompactRank(item.asr6m)}</div>
                        <div
                          className={`text-[10px] ${
                            item.ageDays >= 180 ? 'text-amber-700 font-bold' : 'text-slate-400'
                          }`}
                        >
                          {item.ageDays}d
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {inspectedItem && inspectedFees && (
              <div className="xl:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-4 self-start">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase text-brand-600">
                      Instant Market Insights
                    </div>
                    <div className="font-bold text-sm text-slate-900">{inspectedItem.title}</div>
                    <div className="text-xs font-mono text-slate-400">
                      {inspectedItem.sku} · {inspectedItem.asin}
                    </div>
                  </div>
                  <button
                    onClick={() => setInspectedSku(null)}
                    className="p-1 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-slate-50 p-2 border border-slate-100">
                    <div className="text-slate-400">6mo ASR</div>
                    <div className="font-bold">{fmtCompactRank(inspectedItem.asr6m)}</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2 border border-slate-100">
                    <div className="text-slate-400">Sold Days</div>
                    <div className="font-bold text-brand-700">{inspectedItem.soldDays6m}d</div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-2 border border-emerald-100">
                    <div className="text-emerald-700">Est. Payout</div>
                    <div className="font-bold text-emerald-800">
                      {fmtMoney(inspectedFees.netPayoutCents)}
                    </div>
                  </div>
                </div>

                {/* Inline Cost / Shelf / Lock Editor */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="block text-slate-500 mb-1">Shelf Location</label>
                    <input
                      type="text"
                      value={inspectedItem.shelfLocation}
                      onChange={(e) =>
                        onUpdateItem(inspectedItem.sku, { shelfLocation: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-1">Price ($)</label>
                    <input
                      type="number"
                      step="0.50"
                      value={(inspectedItem.currentPriceCents / 100).toFixed(2)}
                      onChange={(e) =>
                        onUpdateItem(inspectedItem.sku, {
                          currentPriceCents: Math.round((parseFloat(e.target.value) || 0) * 100),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold"
                    />
                  </div>
                </div>

                {inspectedProduct && (
                  <div className="space-y-1 text-xs pt-2 border-t border-slate-100">
                    <div className="font-semibold text-slate-700">Competitor Offers</div>
                    {inspectedProduct.offers.slice(0, 5).map((o) => (
                      <div key={o.id} className="flex justify-between">
                        <span className="text-slate-600">
                          {o.sellerName} ({o.channel}) {o.isBuyBoxWinner && '🏆'}
                        </span>
                        <span className="font-semibold">
                          {fmtMoney(o.priceCents + o.shippingCents)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 text-xs">
                  <button
                    onClick={() =>
                      onUpdateItem(inspectedItem.sku, {
                        manualPriceLock: !inspectedItem.manualPriceLock,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 font-semibold hover:bg-slate-50"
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
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 font-semibold hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Ticket
                  </button>
                  <button
                    onClick={() => onOpenKeepa(inspectedItem.asin)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-600 text-white font-semibold"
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
