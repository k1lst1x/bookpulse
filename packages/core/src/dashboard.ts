import { calculateBookFees } from './fees.js';
import type {
  AppSettings,
  DailySalesPoint,
  DashboardSummary,
  DashboardTask,
  InventoryItem,
  RefundClaim,
  RepriceAuditEntry,
  SoldTodayRecord,
} from './types.js';

export interface ComputeDashboardInput {
  inventory: InventoryItem[];
  soldToday: SoldTodayRecord[];
  dailySalesHistory: DailySalesPoint[];
  repriceAudit: RepriceAuditEntry[];
  settings: AppSettings;
  refundClaims: RefundClaim[];
  tasks: DashboardTask[];
}

export function computeDashboardSummary(input: ComputeDashboardInput): DashboardSummary {
  const { inventory, soldToday, dailySalesHistory, repriceAudit, settings, refundClaims, tasks } =
    input;

  const active = inventory.filter((i) => i.status === 'ACTIVE');
  const reserved = inventory.reduce((s, i) => s + i.qtyReserved, 0);
  const inbound = inventory.reduce((s, i) => s + i.qtyInbound, 0);
  const availableUnits = inventory.reduce((s, i) => s + i.qtyAvailable, 0);
  const totalUnits = Math.max(1, availableUnits + reserved + inbound);

  let totalPriceCents = 0;
  let totalPayoutCents = 0;
  let buyBoxWins = 0;
  let belowPayoutCount = 0;
  let highPriceErrors = 0;
  let suppressedCount = 0;
  let manualLocks = 0;

  let minSetCount = 0;
  let atMinCount = 0;
  let maxSetCount = 0;
  let atMaxCount = 0;

  let fbaUnits = 0;
  let fbmUnits = 0;
  let newUnits = 0;
  let usedUnits = 0;

  let weightedAgeUnits = 0;
  let sumAgeSkus = 0;
  let weightedAsrUnits = 0;
  let sumAsrSkus = 0;
  let totalActiveUnits = 0;

  const ageBuckets: Record<string, number> = {
    '0-30d': 0,
    '31-90d': 0,
    '91-180d': 0,
    '181-365d': 0,
    '365d+': 0,
  };
  const asrBuckets: Record<string, number> = {
    '<50k': 0,
    '50k-200k': 0,
    '200k-600k': 0,
    '600k-1.5M': 0,
    '>1.5M': 0,
  };

  const ageByUnits = { '0-6m': 0, '6-12m': 0, '12m+': 0 };
  const ageBySkus = { '0-6m': 0, '6-12m': 0, '12m+': 0 };
  const asrByUnits = { '0-500k': 0, '500k-1m': 0, '1m-2m': 0, '2m+': 0 };
  const asrBySkus = { '0-500k': 0, '500k-1m': 0, '1m-2m': 0, '2m+': 0 };

  for (const item of active) {
    const qty = Math.max(1, item.qtyAvailable + item.qtyReserved);
    const fees = calculateBookFees({
      salePriceCents: item.currentPriceCents,
      buyCostCents: item.buyCostCents,
      weightOz: item.weightOz,
      channel: item.channel,
      settings,
    });
    totalPriceCents += item.currentPriceCents * qty;
    totalPayoutCents += fees.netPayoutCents * qty;
    totalActiveUnits += qty;

    if (item.holdsBuyBox) buyBoxWins++;
    if (fees.netPayoutCents < settings.globalPayoutLimitCents) belowPayoutCount++;
    if (item.maxPriceCents > 0 && item.currentPriceCents > item.maxPriceCents) highPriceErrors++;
    if (item.tags.includes('SUPPRESSED_BUY_BOX')) suppressedCount++;
    if (item.manualPriceLock) manualLocks++;

    if (item.minPriceCents > 0) {
      minSetCount++;
      if (item.currentPriceCents <= item.minPriceCents + 50) atMinCount++;
    }
    if (item.maxPriceCents > 0) {
      maxSetCount++;
      if (item.currentPriceCents >= item.maxPriceCents - 50) atMaxCount++;
    }

    if (item.channel === 'FBA') fbaUnits += qty;
    else fbmUnits += qty;

    if (item.condition === 'NEW') newUnits += qty;
    else usedUnits += qty;

    weightedAgeUnits += item.ageDays * qty;
    sumAgeSkus += item.ageDays;
    weightedAsrUnits += item.asr6m * qty;
    sumAsrSkus += item.asr6m;

    if (item.ageDays <= 30) ageBuckets['0-30d'] += qty;
    else if (item.ageDays <= 90) ageBuckets['31-90d'] += qty;
    else if (item.ageDays <= 180) ageBuckets['91-180d'] += qty;
    else if (item.ageDays <= 365) ageBuckets['181-365d'] += qty;
    else ageBuckets['365d+'] += qty;

    if (item.ageDays <= 180) {
      ageByUnits['0-6m'] += qty;
      ageBySkus['0-6m'] += 1;
    } else if (item.ageDays <= 365) {
      ageByUnits['6-12m'] += qty;
      ageBySkus['6-12m'] += 1;
    } else {
      ageByUnits['12m+'] += qty;
      ageBySkus['12m+'] += 1;
    }

    if (item.asr6m < 50_000) asrBuckets['<50k'] += qty;
    else if (item.asr6m < 200_000) asrBuckets['50k-200k'] += qty;
    else if (item.asr6m < 600_000) asrBuckets['200k-600k'] += qty;
    else if (item.asr6m < 1_500_000) asrBuckets['600k-1.5M'] += qty;
    else asrBuckets['>1.5M'] += qty;

    if (item.asr6m <= 500_000) {
      asrByUnits['0-500k'] += qty;
      asrBySkus['0-500k'] += 1;
    } else if (item.asr6m <= 1_000_000) {
      asrByUnits['500k-1m'] += qty;
      asrBySkus['500k-1m'] += 1;
    } else if (item.asr6m <= 2_000_000) {
      asrByUnits['1m-2m'] += qty;
      asrBySkus['1m-2m'] += 1;
    } else {
      asrByUnits['2m+'] += qty;
      asrBySkus['2m+'] += 1;
    }
  }

  const totalSkus = Math.max(1, active.length);
  const activeUnitCount = availableUnits + reserved;
  const distDenom = Math.max(1, totalActiveUnits);
  const fbaPct = Math.round((fbaUnits / distDenom) * 100);
  const newPct = Math.round((newUnits / distDenom) * 100);

  const winCount = buyBoxWins;
  const noBuyBoxCount = suppressedCount;
  const lostCount = Math.max(0, active.length - winCount - noBuyBoxCount);
  const winPct = active.length > 0 ? Math.round((winCount / active.length) * 100) : 0;
  const noBuyBoxPct = active.length > 0 ? Math.round((noBuyBoxCount / active.length) * 100) : 0;
  const lostPct = active.length > 0 ? Math.max(0, 100 - winPct - noBuyBoxPct) : 0;

  const todayRevenueCents = soldToday.reduce((s, r) => s + r.soldPriceCents, 0);
  const todayProfitCents = soldToday.reduce((s, r) => s + r.netProfitCents, 0);
  const todayUnits = soldToday.length;
  const recoverableCents = refundClaims
    .filter((c) => c.status !== 'RECOVERED')
    .reduce((s, c) => s + c.estimatedRecoveryCents, 0);

  // Synchronize the final daily sales bar with live soldToday totals
  const dailySales = dailySalesHistory.map((pt, idx) =>
    idx === dailySalesHistory.length - 1
      ? {
          ...pt,
          revenueCents: todayRevenueCents,
          profitCents: todayProfitCents,
          units: todayUnits,
        }
      : pt
  );

  const todayDayKey = new Date().toISOString().slice(0, 10);
  const latestAuditAt = repriceAudit[0]?.timestamp ?? null;
  const repricesToday = repriceAudit.filter((a) => a.timestamp.slice(0, 10) === todayDayKey).length;

  return {
    inventoryUnits: {
      active: availableUnits,
      reserved,
      inbound,
      total: availableUnits + reserved + inbound,
      activePct: Math.round((availableUnits / totalUnits) * 100),
      reservedPct: Math.round((reserved / totalUnits) * 100),
      inboundPct: Math.round((inbound / totalUnits) * 100),
    },
    financials: {
      totalPriceCents,
      totalPayoutCents,
      avgPriceCents: activeUnitCount > 0 ? Math.round(totalPriceCents / activeUnitCount) : 0,
      avgPayoutCents: activeUnitCount > 0 ? Math.round(totalPayoutCents / activeUnitCount) : 0,
      todayRevenueCents,
      todayProfitCents,
      todayUnits,
      avgSoldPriceCents: todayUnits > 0 ? Math.round(todayRevenueCents / todayUnits) : 0,
      recoverableCents,
    },
    health: {
      buyBoxWinPct: Math.round((buyBoxWins / totalSkus) * 100),
      buyBoxWins,
      buyBoxLosses: Math.max(0, active.length - buyBoxWins),
      suppressedCount,
      belowPayoutCount,
      highPriceErrors,
      manualLocks,
      openTasks: tasks.filter((t) => !t.done).length,
    },
    minMaxReport: {
      activeSkus: active.length,
      minSetCount,
      atMinCount,
      maxSetCount,
      atMaxCount,
    },
    buyBoxReport: {
      winCount,
      lostCount,
      noBuyBoxCount,
      winPct,
      lostPct,
      noBuyBoxPct,
    },
    distribution: {
      bookPct: active.length > 0 ? 100 : 0,
      otherPct: 0,
      fbaPct,
      fbmPct: active.length > 0 ? 100 - fbaPct : 0,
      newPct,
      usedPct: active.length > 0 ? 100 - newPct : 0,
    },
    ageReport: {
      avgAgeDaysUnits: totalActiveUnits > 0 ? Math.round(weightedAgeUnits / totalActiveUnits) : 0,
      avgAgeDaysSkus: active.length > 0 ? Math.round(sumAgeSkus / active.length) : 0,
      byUnits: ageByUnits,
      bySkus: ageBySkus,
    },
    asrReport: {
      avgAsrUnits: totalActiveUnits > 0 ? Math.round(weightedAsrUnits / totalActiveUnits) : 0,
      avgAsrSkus: active.length > 0 ? Math.round(sumAsrSkus / active.length) : 0,
      byUnits: asrByUnits,
      bySkus: asrBySkus,
    },
    repricingReport: {
      lastRepriceAt: latestAuditAt,
      repricesToday,
    },
    dailySales,
    ageBuckets,
    asrBuckets,
  };
}
