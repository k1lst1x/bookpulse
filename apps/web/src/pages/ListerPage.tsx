import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Package, Printer, Search, Unlock } from 'lucide-react';
import {
  calculateBookFees,
  resolveProductByQuery,
  type BookProduct,
  type FulfillmentChannel,
  type ItemCondition,
  type MarketplaceChannel,
} from '@bookpulse/core';
import type { LabelData } from '../components/PrintableLabelModal';
import type { WorkspaceSnapshot } from '../lib/provider';
import { fmtCompactRank, fmtMoney } from '../lib/format';

interface ListerPageProps {
  snapshot: WorkspaceSnapshot;
  prefill?: { product: BookProduct; priceCents: number; costCents: number } | null;
  onPublishListing: (input: {
    asin: string;
    sku?: string;
    condition: ItemCondition;
    conditionNote: string;
    channel: FulfillmentChannel;
    qty: number;
    buyCostCents: number;
    listPriceCents: number;
    shelfLocation: string;
    repricerRuleId: string;
    marketplaces: MarketplaceChannel[];
  }) => Promise<void>;
  onPrintLabel: (label: LabelData) => void;
}

const CONDITION_NOTES: Record<ItemCondition, string> = {
  NEW: 'Brand new unread copy, sealed/mint condition.',
  USED_LIKE_NEW: 'Crisp pages, clean cover, no markings or highlighting.',
  USED_VERY_GOOD: 'Tight binding, clean pages, light shelf wear.',
  USED_GOOD: 'Complete readable copy, minor corner wear or light notes.',
  USED_ACCEPTABLE: 'Readable copy with visible wear or highlighting. Great value.',
  COLLECTIBLE: 'Collectible edition carefully poly-bagged and stored.',
};

export const ListerPage: React.FC<ListerPageProps> = ({
  snapshot,
  prefill,
  onPublishListing,
  onPrintLabel,
}) => {
  const [scanInput, setScanInput] = useState(prefill?.product.isbn13 ?? '9781491950357');
  const [selectedProduct, setSelectedProduct] = useState<BookProduct>(
    prefill?.product ?? snapshot.catalog[0]
  );

  const [lockedDefaults, setLockedDefaults] = useState(true);
  const [condition, setCondition] = useState<ItemCondition>('USED_VERY_GOOD');
  const [conditionNote, setConditionNote] = useState(CONDITION_NOTES.USED_VERY_GOOD);
  const [channel, setChannel] = useState<FulfillmentChannel>('FBA');
  const [qty, setQty] = useState(1);
  const [buyCostDollars, setBuyCostDollars] = useState(
    prefill ? (prefill.costCents / 100).toFixed(2) : '4.00'
  );
  const [listPriceDollars, setListPriceDollars] = useState(
    prefill ? (prefill.priceCents / 100).toFixed(2) : '34.90'
  );
  const [skuPrefix, setSkuPrefix] = useState('BP');
  const [shelfLocation, setShelfLocation] = useState('A-01-B1');
  const [repricerRuleId, setRepricerRuleId] = useState(
    snapshot.repricerRules[0]?.id ?? 'rule-fast-movers'
  );
  const [marketplaces, setMarketplaces] = useState<MarketplaceChannel[]>(['Amazon']);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (prefill) {
      setSelectedProduct(prefill.product);
      setScanInput(prefill.product.isbn13);
      setListPriceDollars((prefill.priceCents / 100).toFixed(2));
      setBuyCostDollars((prefill.costCents / 100).toFixed(2));
    }
  }, [prefill]);

  const handleLookup = (raw: string) => {
    const found = resolveProductByQuery(snapshot.catalog, raw);
    if (!found) return;
    setSelectedProduct(found);
    const estPrice =
      condition === 'NEW' ? found.avgBuyBoxNew6mCents : found.avgBuyBoxUsed6mCents;
    setListPriceDollars((estPrice / 100).toFixed(2));
  };

  const feePreview = useMemo(() => {
    return calculateBookFees({
      salePriceCents: Math.round((parseFloat(listPriceDollars) || 0) * 100),
      buyCostCents: Math.round((parseFloat(buyCostDollars) || 0) * 100),
      weightOz: selectedProduct.weightOz,
      dimensionsIn: selectedProduct.dimensionsIn,
      channel,
      settings: snapshot.settings,
    });
  }, [listPriceDollars, buyCostDollars, selectedProduct, channel, snapshot.settings]);

  const toggleMarketplace = (mp: MarketplaceChannel) => {
    if (mp === 'Amazon') return;
    setMarketplaces((prev) =>
      prev.includes(mp) ? prev.filter((x) => x !== mp) : [...prev, mp]
    );
  };

  const activeBatch =
    snapshot.shipments.find((b) => b.status === 'WORKING') ?? snapshot.shipments[0];

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const generatedSku = `${skuPrefix}-${selectedProduct.asin.slice(-4)}-${Math.floor(100 + Math.random() * 900)}`;
      const priceCents = Math.round((parseFloat(listPriceDollars) || 0) * 100);
      const costCents = Math.round((parseFloat(buyCostDollars) || 0) * 100);
      await onPublishListing({
        asin: selectedProduct.asin,
        sku: generatedSku,
        condition,
        conditionNote,
        channel,
        qty,
        buyCostCents: costCents,
        listPriceCents: priceCents,
        shelfLocation: channel === 'FBA' ? 'FBA-IND4' : shelfLocation,
        repricerRuleId,
        marketplaces: channel === 'FBA' ? ['Amazon'] : marketplaces,
      });

      if (!lockedDefaults) {
        setCondition('USED_VERY_GOOD');
        setConditionNote(CONDITION_NOTES.USED_VERY_GOOD);
      }
      if (channel === 'FBM') {
        // Auto-increment shelf ticket like Bookz Pro FBM Manager
        const m = shelfLocation.match(/^(.*?)(\d+)$/);
        if (m) {
          setShelfLocation(`${m[1]}${Number(m[2]) + 1}`);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
            Bookz Pro Rapid Lister &amp; FBA Boxing
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            LOCK condition &amp; SKU templates · Live market check · Auto FBA shipment &amp; thermal labels
          </p>
        </div>
        <button
          onClick={() => setLockedDefaults((l) => !l)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border ${
            lockedDefaults
              ? 'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-300'
              : 'bp-btn-ghost'
          }`}
        >
          {lockedDefaults ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          {lockedDefaults ? 'Workflow LOCKED' : 'Workflow Unlocked'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Rapid Scan & Listing Form */}
        <div className="lg:col-span-7 bp-card p-5 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLookup(scanInput);
            }}
            className="flex gap-2"
          >
            <div className="flex-1 flex items-center bg-slate-100 dark:bg-[#11141D] rounded-xl px-3 py-2 border border-slate-200 dark:border-[#2A3044]">
              <Search className="h-4 w-4 text-slate-400 dark:text-slate-500 mr-2" />
              <input
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Scan barcode / ISBN / ASIN..."
                className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-indigo-500 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-indigo-400"
            >
              Load Book
            </button>
          </form>

          <form onSubmit={handlePublish} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Fulfillment</label>
                <div className="flex rounded-xl border border-slate-200 dark:border-[#2A3044] dark:bg-[#11141D] p-0.5">
                  {(['FBA', 'FBM'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => setChannel(ch)}
                      className={`flex-1 py-1.5 rounded-lg font-bold ${
                        channel === ch
                          ? 'bg-brand-600 dark:bg-indigo-500 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Condition</label>
                <select
                  value={condition}
                  onChange={(e) => {
                    const c = e.target.value as ItemCondition;
                    setCondition(c);
                    setConditionNote(CONDITION_NOTES[c]);
                  }}
                  className="w-full bp-select px-3 py-2 font-semibold"
                >
                  <option value="NEW">New</option>
                  <option value="USED_LIKE_NEW">Used - Like New</option>
                  <option value="USED_VERY_GOOD">Used - Very Good</option>
                  <option value="USED_GOOD">Used - Good</option>
                  <option value="USED_ACCEPTABLE">Used - Acceptable</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Quantity</label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-full bp-input px-3 py-2 font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1 whitespace-nowrap">
                  List Price ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={listPriceDollars}
                  onChange={(e) => setListPriceDollars(e.target.value)}
                  className="w-full bp-input px-3 py-2 font-bold"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1 whitespace-nowrap">
                  Buy Cost ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={buyCostDollars}
                  onChange={(e) => setBuyCostDollars(e.target.value)}
                  className="w-full bp-input px-3 py-2 font-semibold"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1 whitespace-nowrap">
                  Repricer Rule
                </label>
                <select
                  value={repricerRuleId}
                  onChange={(e) => setRepricerRuleId(e.target.value)}
                  className="w-full bp-select px-3 py-2"
                >
                  {snapshot.repricerRules.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Custom SKU Prefix</label>
                <input
                  type="text"
                  value={skuPrefix}
                  onChange={(e) => setSkuPrefix(e.target.value.toUpperCase())}
                  className="w-full bp-input px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {channel === 'FBM' ? 'Shelf / Bin Ticket (Auto-increments)' : 'FBA Batch Target'}
                </label>
                <input
                  type="text"
                  value={channel === 'FBM' ? shelfLocation : activeBatch?.destinationFc ?? 'IND4'}
                  onChange={(e) => setShelfLocation(e.target.value)}
                  disabled={channel === 'FBA'}
                  className="w-full bp-input px-3 py-2 font-mono disabled:bg-slate-50 dark:disabled:bg-[#191D2B] dark:disabled:text-slate-400"
                />
              </div>
            </div>

            {channel === 'FBM' && (
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  Multi-Channel FBM Sync
                </label>
                <div className="flex flex-wrap gap-2">
                  {(['Amazon', 'eBay', 'Walmart', 'AbeBooks', 'Alibris'] as const).map((mp) => (
                    <button
                      key={mp}
                      type="button"
                      onClick={() => toggleMarketplace(mp)}
                      className={`px-3 py-1 rounded-full font-semibold border ${
                        marketplaces.includes(mp)
                          ? 'bg-brand-600 dark:bg-indigo-500 text-white border-brand-600 dark:border-indigo-500'
                          : 'bp-btn-ghost'
                      }`}
                    >
                      {mp}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">Condition Note</label>
              <textarea
                rows={2}
                value={conditionNote}
                onChange={(e) => setConditionNote(e.target.value)}
                className="w-full bp-input px-3 py-2"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-[#232838]">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Net Payout: <strong>{fmtMoney(feePreview.netPayoutCents)}</strong> · Net Profit:{' '}
                <strong
                  className={
                    feePreview.netProfitCents >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }
                >
                  {fmtMoney(feePreview.netProfitCents)} ({feePreview.roiPct}% ROI)
                </strong>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-brand-600 dark:bg-indigo-500 text-white font-bold hover:bg-brand-700 dark:hover:bg-indigo-400 disabled:opacity-60"
              >
                {submitting ? 'Publishing...' : `List ${qty} Unit(s) to ${channel}`}
              </button>
            </div>
          </form>
        </div>

        {/* Right: Instant Market Insights + FBA Batch Boxing */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bp-card p-5 space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Instant Market Insights
            </div>
            <div className="font-bold text-sm text-slate-900 dark:text-slate-100">{selectedProduct.title}</div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="bp-tile p-2.5">
                <div className="text-slate-400 dark:text-slate-500">6mo ASR</div>
                <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                  {fmtCompactRank(selectedProduct.asr6m)}
                </div>
              </div>
              <div className="bp-tile p-2.5">
                <div className="text-slate-400 dark:text-slate-500">Sold Days</div>
                <div className="font-bold text-brand-700 dark:text-indigo-300 text-sm">
                  {selectedProduct.soldDays6m}d
                </div>
              </div>
              <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 p-2.5 border border-amber-200 dark:border-amber-500/25">
                <div className="text-amber-700 dark:text-amber-300">Amz / Buy Box</div>
                <div className="font-bold text-amber-900 dark:text-amber-200 text-sm">
                  {fmtMoney(selectedProduct.avgBuyBoxNew6mCents)}
                </div>
              </div>
            </div>
            <div className="space-y-1 text-xs pt-2 border-t border-slate-100 dark:border-[#232838]">
              {selectedProduct.offers.slice(0, 5).map((o) => (
                <div key={o.id} className="flex justify-between">
                  <span className="text-slate-700 dark:text-slate-300">
                    {o.channel} · {o.condition.replace('USED_', '')} {o.isBuyBoxWinner && '🏆'}
                    {o.isAmazon && ' (Amazon)'}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {fmtMoney(o.priceCents + o.shippingCents)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {activeBatch && (
            <div className="bp-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
                  <Package className="h-4 w-4 text-brand-600 dark:text-indigo-400" />
                  {activeBatch.name}
                </div>
                <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300 text-[10px] font-bold">
                  {activeBatch.items.length} SKUs
                </span>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Destination: {activeBatch.destinationFc}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-[#202536] text-xs max-h-56 overflow-y-auto">
                {activeBatch.items.map((item, idx) => (
                  <div key={`${item.sku}-${idx}`} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">{item.sku}</div>
                      <div className="text-slate-500 dark:text-slate-400 truncate">
                        {item.qty}x · {item.title}
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        onPrintLabel({
                          sku: item.sku,
                          asin: item.asin,
                          title: item.title,
                          condition: item.condition,
                          channel: 'FBA',
                          priceCents: item.listPriceCents,
                          shelfLocation: activeBatch.destinationFc.split(' ')[0],
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bp-btn-ghost font-semibold shrink-0"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Label
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
