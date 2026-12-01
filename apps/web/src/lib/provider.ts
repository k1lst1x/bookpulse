import {
  BOOK_CATEGORIES,
  buildSeedCatalog,
  buildSeedInventory,
  calculateBookFees,
  computeSeriesStat,
  DEFAULT_ALERTS,
  DEFAULT_REFUND_CLAIMS,
  DEFAULT_REMOVAL_ORDERS,
  DEFAULT_REPRICER_RULES,
  DEFAULT_SCAN_HISTORY,
  DEFAULT_SETTINGS,
  DEFAULT_SHIPMENTS,
  DEFAULT_SOLD_TODAY,
  DEFAULT_TASKS,
  DEFAULT_TRIGGERS,
  evaluateTriggers,
  queryDeals,
  queryProductFinder,
  repriceInventoryItem,
  resolveProductByQuery,
  solveFloorPriceForMinPayout,
  type AppSettings,
  type BookCategory,
  type BookProduct,
  type DashboardTask,
  type DealsQuery,
  type FbaShipmentBatch,
  type FulfillmentChannel,
  type InventoryItem,
  type ItemCondition,
  type PriceAlertRule,
  type ProductFinderQuery,
  type RefundClaim,
  type RemovalOrder,
  type RepriceAuditEntry,
  type RepricerRule,
  type ScanHistoryItem,
  type SoldTodayRecord,
  type TriggerCondition,
  type TriggerEvaluation,
} from '@bookpulse/core';

export interface DashboardSummary {
  inventoryUnits: {
    active: number;
    reserved: number;
    inbound: number;
    total: number;
    activePct: number;
    reservedPct: number;
    inboundPct: number;
  };
  financials: {
    totalPriceCents: number;
    totalPayoutCents: number;
    avgPriceCents: number;
    avgPayoutCents: number;
    todayRevenueCents: number;
    todayProfitCents: number;
    todayUnits: number;
    avgSoldPriceCents: number;
    recoverableCents: number;
  };
  health: {
    buyBoxWinPct: number;
    buyBoxWins: number;
    buyBoxLosses: number;
    suppressedCount: number;
    belowPayoutCount: number;
    highPriceErrors: number;
    manualLocks: number;
    openTasks: number;
  };
  ageBuckets: Record<string, number>;
  asrBuckets: Record<string, number>;
}

export interface WorkspaceSnapshot {
  settings: AppSettings;
  catalog: BookProduct[];
  categories: BookCategory[];
  inventory: InventoryItem[];
  triggers: TriggerCondition[];
  repricerRules: RepricerRule[];
  repriceAudit: RepriceAuditEntry[];
  refundClaims: RefundClaim[];
  removalOrders: RemovalOrder[];
  alerts: PriceAlertRule[];
  shipments: FbaShipmentBatch[];
  tasks: DashboardTask[];
  scanHistory: ScanHistoryItem[];
  soldToday: SoldTodayRecord[];
  dashboard: DashboardSummary;
  engineKind: 'browser-demo' | 'backend-api';
}

export interface ScanResponse {
  product: BookProduct;
  evaluation: TriggerEvaluation;
  source: 'LOCAL_CATALOG' | 'OFFLINE_DB' | 'LIVE_SP_API';
  activeMatchingSkus: InventoryItem[];
  previousOrders: SoldTodayRecord[];
}

const STORAGE_KEY = 'bookpulse_workspace_v1';

interface PersistedBrowserState {
  settings: AppSettings;
  inventory: InventoryItem[];
  triggers: TriggerCondition[];
  repricerRules: RepricerRule[];
  repriceAudit: RepriceAuditEntry[];
  refundClaims: RefundClaim[];
  removalOrders: RemovalOrder[];
  alerts: PriceAlertRule[];
  shipments: FbaShipmentBatch[];
  tasks: DashboardTask[];
  scanHistory: ScanHistoryItem[];
  soldToday: SoldTodayRecord[];
}

function computeDashboard(
  inventory: InventoryItem[],
  soldToday: SoldTodayRecord[],
  settings: AppSettings,
  refundClaims: RefundClaim[],
  tasks: DashboardTask[]
): DashboardSummary {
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
    if (item.holdsBuyBox) buyBoxWins++;
    if (fees.netPayoutCents < settings.globalPayoutLimitCents) belowPayoutCount++;
    if (item.currentPriceCents > item.maxPriceCents) highPriceErrors++;
    if (item.tags.includes('SUPPRESSED_BUY_BOX')) suppressedCount++;
    if (item.manualPriceLock) manualLocks++;

    if (item.ageDays <= 30) ageBuckets['0-30d'] += qty;
    else if (item.ageDays <= 90) ageBuckets['31-90d'] += qty;
    else if (item.ageDays <= 180) ageBuckets['91-180d'] += qty;
    else if (item.ageDays <= 365) ageBuckets['181-365d'] += qty;
    else ageBuckets['365d+'] += qty;

    if (item.asr6m < 50_000) asrBuckets['<50k'] += qty;
    else if (item.asr6m < 200_000) asrBuckets['50k-200k'] += qty;
    else if (item.asr6m < 600_000) asrBuckets['200k-600k'] += qty;
    else if (item.asr6m < 1_500_000) asrBuckets['600k-1.5M'] += qty;
    else asrBuckets['>1.5M'] += qty;
  }

  const totalSkus = Math.max(1, active.length);
  const activeUnitCount = availableUnits + reserved;
  const todayRevenueCents = soldToday.reduce((s, r) => s + r.soldPriceCents, 0);
  const todayProfitCents = soldToday.reduce((s, r) => s + r.netProfitCents, 0);
  const recoverableCents = refundClaims
    .filter((c) => c.status !== 'RECOVERED')
    .reduce((s, c) => s + c.estimatedRecoveryCents, 0);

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
      todayUnits: soldToday.length,
      avgSoldPriceCents: soldToday.length > 0 ? Math.round(todayRevenueCents / soldToday.length) : 0,
      recoverableCents,
    },
    health: {
      buyBoxWinPct: Math.round((buyBoxWins / totalSkus) * 100),
      buyBoxWins,
      buyBoxLosses: active.length - buyBoxWins,
      suppressedCount,
      belowPayoutCount,
      highPriceErrors,
      manualLocks,
      openTasks: tasks.filter((t) => !t.done).length,
    },
    ageBuckets,
    asrBuckets,
  };
}

class LocalDemoStore {
  private catalog: BookProduct[];
  private state: PersistedBrowserState;

  constructor() {
    this.catalog = buildSeedCatalog();
    this.state = this.loadState();
  }

  private createFreshState(): PersistedBrowserState {
    return {
      settings: structuredClone(DEFAULT_SETTINGS),
      inventory: buildSeedInventory(this.catalog),
      triggers: structuredClone(DEFAULT_TRIGGERS),
      repricerRules: structuredClone(DEFAULT_REPRICER_RULES),
      repriceAudit: [],
      refundClaims: structuredClone(DEFAULT_REFUND_CLAIMS),
      removalOrders: structuredClone(DEFAULT_REMOVAL_ORDERS),
      alerts: structuredClone(DEFAULT_ALERTS),
      shipments: structuredClone(DEFAULT_SHIPMENTS),
      tasks: structuredClone(DEFAULT_TASKS),
      scanHistory: structuredClone(DEFAULT_SCAN_HISTORY),
      soldToday: structuredClone(DEFAULT_SOLD_TODAY),
    };
  }

  private loadState(): PersistedBrowserState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this.createFreshState();
      return JSON.parse(raw) as PersistedBrowserState;
    } catch {
      return this.createFreshState();
    }
  }

  private save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota errors in restricted browsing modes
    }
  }

  snapshot(): WorkspaceSnapshot {
    return {
      ...this.state,
      catalog: this.catalog,
      categories: BOOK_CATEGORIES,
      dashboard: computeDashboard(
        this.state.inventory,
        this.state.soldToday,
        this.state.settings,
        this.state.refundClaims,
        this.state.tasks
      ),
      engineKind: 'browser-demo',
    };
  }

  scan(input: {
    query: string;
    buyCostCents?: number;
    channel?: FulfillmentChannel;
    condition?: 'NEW' | 'USED';
    customListPriceCents?: number;
    recordHistory?: boolean;
  }): ScanResponse | null {
    const product = resolveProductByQuery(this.catalog, input.query);
    if (!product) return null;
    const evaluation = evaluateTriggers(product, this.state.triggers, this.state.settings, {
      buyCostCents: input.buyCostCents,
      channel: input.channel,
      condition: input.condition,
      customListPriceCents: input.customListPriceCents,
    });
    if (input.recordHistory !== false) {
      this.state.scanHistory = [
        {
          id: `SCN-${Date.now()}`,
          asin: product.asin,
          isbn13: product.isbn13,
          title: product.title,
          buyCostCents: evaluation.fees.buyCostCents,
          targetPriceCents: evaluation.recommendedListPriceCents,
          netProfitCents: evaluation.fees.netProfitCents,
          verdict: evaluation.verdict,
          mode: this.state.settings.offlineDbMode ? ('OFFLINE_DB' as const) : ('LIVE' as const),
          scannedAt: new Date().toISOString(),
        },
        ...this.state.scanHistory,
      ].slice(0, 50);
      this.save();
    }
    return {
      product,
      evaluation,
      source: this.state.settings.offlineDbMode ? 'OFFLINE_DB' : 'LOCAL_CATALOG',
      activeMatchingSkus: this.state.inventory.filter((i) => i.asin === product.asin),
      previousOrders: this.state.soldToday.filter((s) => s.asin === product.asin),
    };
  }

  publishListing(input: {
    asin: string;
    sku?: string;
    condition: ItemCondition;
    conditionNote: string;
    channel: FulfillmentChannel;
    qty: number;
    buyCostCents: number;
    listPriceCents: number;
    minPriceCents?: number;
    maxPriceCents?: number;
    shelfLocation: string;
    repricerRuleId?: string;
    marketplaces?: InventoryItem['marketplaces'];
  }) {
    const product = this.catalog.find((p) => p.asin === input.asin);
    if (!product) throw new Error('Product not found');
    const payoutFloor = solveFloorPriceForMinPayout(this.state.settings.globalPayoutLimitCents, {
      weightOz: product.weightOz,
      dimensionsIn: product.dimensionsIn,
      channel: input.channel,
      settings: this.state.settings,
    });
    const sku =
      input.sku?.trim() ||
      `BP-${product.asin.slice(-4)}-${Math.floor(100 + Math.random() * 900)}`;
    const minPriceCents = input.minPriceCents ?? Math.max(payoutFloor, Math.round(input.buyCostCents * 1.4));
    const maxPriceCents =
      input.maxPriceCents ?? Math.max(minPriceCents + 1500, Math.round(input.listPriceCents * 1.8));
    const nowIso = new Date().toISOString();

    const newItem: InventoryItem = {
      sku,
      asin: product.asin,
      isbn13: product.isbn13,
      title: product.title,
      condition: input.condition,
      conditionNote: input.conditionNote,
      channel: input.channel,
      marketplaces: input.marketplaces && input.marketplaces.length > 0 ? input.marketplaces : ['Amazon'],
      status: input.channel === 'FBA' ? 'INBOUND' : 'ACTIVE',
      qtyAvailable: input.channel === 'FBM' ? input.qty : 0,
      qtyReserved: 0,
      qtyInbound: input.channel === 'FBA' ? input.qty : 0,
      buyCostCents: input.buyCostCents,
      currentPriceCents: input.listPriceCents,
      minPriceCents,
      maxPriceCents,
      manualPriceLock: false,
      repricerRuleId: input.repricerRuleId ?? this.state.repricerRules[0]?.id ?? 'rule-fast-movers',
      shelfLocation: input.shelfLocation || (input.channel === 'FBA' ? 'FBA-NEW' : 'A-01-A1'),
      ageDays: 0,
      asr6m: product.asr6m,
      soldDays6m: product.soldDays6m,
      weightOz: product.weightOz,
      holdsBuyBox: false,
      tags: input.listPriceCents < payoutFloor ? ['BELOW_PAYOUT_LIMIT'] : [],
      lastRepricedAt: nowIso,
      listedAt: nowIso,
    };
    this.state.inventory = [newItem, ...this.state.inventory];
    if (input.channel === 'FBA') {
      const idx = this.state.shipments.findIndex((b) => b.status === 'WORKING');
      if (idx >= 0) {
        this.state.shipments[idx] = {
          ...this.state.shipments[idx],
          items: [
            ...this.state.shipments[idx].items,
            {
              sku: newItem.sku,
              asin: product.asin,
              isbn13: product.isbn13,
              title: product.title,
              condition: input.condition,
              qty: input.qty,
              listPriceCents: input.listPriceCents,
            },
          ],
        };
      }
    }
    this.save();
    return newItem;
  }

  updateInventoryItem(sku: string, patch: Partial<InventoryItem>) {
    this.state.inventory = this.state.inventory.map((i) => (i.sku === sku ? { ...i, ...patch } : i));
    this.save();
  }

  bulkInventoryAction(input: {
    skus: string[];
    action: 'ASSIGN_RULE' | 'APPLY_MIN_MAX_PCT' | 'LOCK_PRICE' | 'UNLOCK_PRICE' | 'CREATE_REMOVAL';
    repricerRuleId?: string;
    minPct?: number;
    maxPct?: number;
    removalType?: 'RETURN' | 'DISPOSE';
  }) {
    const skuSet = new Set(input.skus);
    if (input.action === 'CREATE_REMOVAL') {
      const selected = this.state.inventory.filter((i) => skuSet.has(i.sku) && i.channel === 'FBA');
      if (selected.length === 0) throw new Error('Select at least one FBA SKU');
      this.state.removalOrders = [
        {
          id: `REM-${Math.floor(1000 + Math.random() * 9000)}`,
          createdAt: new Date().toISOString(),
          type: input.removalType ?? 'RETURN',
          status: 'PENDING',
          items: selected.map((i) => ({
            sku: i.sku,
            asin: i.asin,
            title: i.title,
            qty: Math.max(1, i.qtyAvailable),
            ageDays: i.ageDays,
          })),
          estimatedFeeCents: selected.reduce((s, i) => s + Math.max(1, i.qtyAvailable) * 97, 0),
        },
        ...this.state.removalOrders,
      ];
      this.state.inventory = this.state.inventory.map((i) =>
        skuSet.has(i.sku) && i.channel === 'FBA' ? { ...i, status: 'REMOVAL_PENDING' } : i
      );
      this.save();
      return;
    }

    this.state.inventory = this.state.inventory.map((item) => {
      if (!skuSet.has(item.sku)) return item;
      if (input.action === 'ASSIGN_RULE' && input.repricerRuleId) {
        return { ...item, repricerRuleId: input.repricerRuleId };
      }
      if (input.action === 'APPLY_MIN_MAX_PCT') {
        const base = Math.max(300, item.buyCostCents);
        return {
          ...item,
          minPriceCents: Math.round((base * (input.minPct ?? 125)) / 100),
          maxPriceCents: Math.round((base * (input.maxPct ?? 300)) / 100),
        };
      }
      if (input.action === 'LOCK_PRICE') return { ...item, manualPriceLock: true };
      if (input.action === 'UNLOCK_PRICE') return { ...item, manualPriceLock: false };
      return item;
    });
    this.save();
  }

  runReprice(skus?: string[]) {
    const targetSet = skus && skus.length > 0 ? new Set(skus) : null;
    const byAsin = new Map(this.catalog.map((p) => [p.asin, p]));
    const nowIso = new Date().toISOString();
    const audits: RepriceAuditEntry[] = [];
    this.state.inventory = this.state.inventory.map((item) => {
      if (targetSet && !targetSet.has(item.sku)) return item;
      const res = repriceInventoryItem(
        item,
        byAsin.get(item.asin),
        this.state.repricerRules,
        this.state.settings,
        nowIso
      );
      if (res.auditEntry) audits.push(res.auditEntry);
      return res.updatedItem;
    });
    this.state.repriceAudit = [...audits, ...this.state.repriceAudit].slice(0, 200);
    this.save();
    return { repricedCount: audits.length, audits };
  }

  saveTrigger(trigger: TriggerCondition) {
    const idx = this.state.triggers.findIndex((t) => t.id === trigger.id);
    if (idx >= 0) this.state.triggers[idx] = trigger;
    else this.state.triggers = [...this.state.triggers, trigger];
    this.save();
  }

  deleteTrigger(id: string) {
    this.state.triggers = this.state.triggers.filter((t) => t.id !== id);
    this.save();
  }

  saveRepricerRule(rule: RepricerRule) {
    const idx = this.state.repricerRules.findIndex((r) => r.id === rule.id);
    if (idx >= 0) this.state.repricerRules[idx] = rule;
    else this.state.repricerRules = [...this.state.repricerRules, rule];
    this.save();
  }

  submitRefundClaim(id: string) {
    this.state.refundClaims = this.state.refundClaims.map((c) =>
      c.id === id
        ? {
            ...c,
            status: 'SUBMITTED',
            caseId: c.caseId ?? `AMZ-CASE-${Math.floor(10000000 + Math.random() * 89999999)}`,
          }
        : c
    );
    this.save();
  }

  createAlert(alert: Omit<PriceAlertRule, 'id' | 'triggered' | 'createdAt'>) {
    this.state.alerts = [
      {
        ...alert,
        id: `ALT-${Math.floor(1000 + Math.random() * 9000)}`,
        triggered: false,
        createdAt: new Date().toISOString(),
      },
      ...this.state.alerts,
    ];
    this.save();
  }

  deleteAlert(id: string) {
    this.state.alerts = this.state.alerts.filter((a) => a.id !== id);
    this.save();
  }

  addTask(input: { title: string; category: DashboardTask['category']; priority: DashboardTask['priority'] }) {
    this.state.tasks = [
      {
        id: `TSK-${Date.now()}`,
        ...input,
        done: false,
        createdAt: new Date().toISOString(),
      },
      ...this.state.tasks,
    ];
    this.save();
  }

  toggleTask(id: string) {
    this.state.tasks = this.state.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    this.save();
  }

  updateSettings(patch: Partial<AppSettings>) {
    this.state.settings = {
      ...this.state.settings,
      ...patch,
      spApi: { ...this.state.settings.spApi, ...(patch.spApi ?? {}) },
      keepa: { ...this.state.settings.keepa, ...(patch.keepa ?? {}) },
    };
    this.save();
  }

  syncOfflineDb() {
    this.state.settings.offlineDbSyncedAt = new Date().toISOString();
    this.save();
  }

  requestUngate(asin: string) {
    const p = this.catalog.find((x) => x.asin === asin);
    if (p) p.restrictions.ungateRequested = true;
  }

  reset() {
    this.state = this.createFreshState();
    this.save();
  }
}

export class BookPulseClient {
  private demo = new LocalDemoStore();
  private backendAvailable = false;

  async bootstrap(): Promise<WorkspaceSnapshot> {
    const isGitHubPages =
      typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io');
    if (!isGitHubPages) {
      try {
        const res = await fetch('/api/bootstrap', { signal: AbortSignal.timeout(1500) });
        if (res.ok) {
          const data = (await res.json()) as Omit<WorkspaceSnapshot, 'engineKind'>;
          this.backendAvailable = true;
          return { ...data, engineKind: 'backend-api' };
        }
      } catch {
        // Static preview or backend offline -> seamless Browser Demo Engine
      }
    }
    this.backendAvailable = false;
    return this.demo.snapshot();
  }

  isBackendMode(): boolean {
    return this.backendAvailable;
  }

  async scan(input: {
    query: string;
    buyCostCents?: number;
    channel?: FulfillmentChannel;
    condition?: 'NEW' | 'USED';
    customListPriceCents?: number;
    recordHistory?: boolean;
  }): Promise<ScanResponse | null> {
    if (this.backendAvailable) {
      const res = await fetch('/api/scout/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (res.status === 404) return null;
      if (res.ok) return (await res.json()) as ScanResponse;
    }
    return this.demo.scan(input);
  }

  async finder(catalog: BookProduct[], query: ProductFinderQuery): Promise<BookProduct[]> {
    if (this.backendAvailable) {
      try {
        const res = await fetch('/api/keepa/finder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(query),
        });
        if (res.ok) {
          const d = (await res.json()) as { items: BookProduct[] };
          return d.items;
        }
      } catch {
        // Fallback
      }
    }
    return queryProductFinder(catalog, query);
  }

  async deals(catalog: BookProduct[], query: DealsQuery): Promise<BookProduct[]> {
    return queryDeals(catalog, query);
  }

  getProductStats(product: BookProduct) {
    return {
      amazon: computeSeriesStat(product.series, (pt) => pt.amazonCents),
      newPrice: computeSeriesStat(product.series, (pt) => pt.newCents),
      usedPrice: computeSeriesStat(product.series, (pt) => pt.usedCents),
      buyBox: computeSeriesStat(product.series, (pt) => pt.buyBoxCents),
      salesRank: computeSeriesStat(product.series, (pt) => pt.salesRank),
    };
  }

  async publishListing(input: Parameters<LocalDemoStore['publishListing']>[0]) {
    if (this.backendAvailable) {
      await fetch('/api/lister/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
    } else {
      this.demo.publishListing(input);
    }
    return this.bootstrap();
  }

  async updateInventoryItem(sku: string, patch: Partial<InventoryItem>) {
    if (this.backendAvailable) {
      await fetch(`/api/inventory/${encodeURIComponent(sku)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
    } else {
      this.demo.updateInventoryItem(sku, patch);
    }
    return this.bootstrap();
  }

  async bulkInventoryAction(input: Parameters<LocalDemoStore['bulkInventoryAction']>[0]) {
    if (this.backendAvailable) {
      const res = await fetch('/api/inventory/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || 'Bulk action failed');
      }
    } else {
      this.demo.bulkInventoryAction(input);
    }
    return this.bootstrap();
  }

  async runReprice(skus?: string[]) {
    if (this.backendAvailable) {
      const res = await fetch('/api/repricer/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skus }),
      });
      const data = (await res.json()) as { repricedCount: number; audits: RepriceAuditEntry[] };
      const snap = await this.bootstrap();
      return { ...data, snapshot: snap };
    }
    const res = this.demo.runReprice(skus);
    return { ...res, snapshot: this.demo.snapshot() };
  }

  async saveTrigger(trigger: TriggerCondition) {
    if (this.backendAvailable) {
      await fetch('/api/triggers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(trigger),
      });
    } else {
      this.demo.saveTrigger(trigger);
    }
    return this.bootstrap();
  }

  async deleteTrigger(id: string) {
    if (this.backendAvailable) {
      await fetch(`/api/triggers/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } else {
      this.demo.deleteTrigger(id);
    }
    return this.bootstrap();
  }

  async saveRepricerRule(rule: RepricerRule) {
    if (this.backendAvailable) {
      await fetch('/api/repricer/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rule),
      });
    } else {
      this.demo.saveRepricerRule(rule);
    }
    return this.bootstrap();
  }

  async submitRefundClaim(id: string) {
    if (this.backendAvailable) {
      await fetch(`/api/refunds/${encodeURIComponent(id)}/submit`, { method: 'POST' });
    } else {
      this.demo.submitRefundClaim(id);
    }
    return this.bootstrap();
  }

  async createAlert(alert: Omit<PriceAlertRule, 'id' | 'triggered' | 'createdAt'>) {
    if (this.backendAvailable) {
      await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(alert),
      });
    } else {
      this.demo.createAlert(alert);
    }
    return this.bootstrap();
  }

  async deleteAlert(id: string) {
    if (this.backendAvailable) {
      await fetch(`/api/alerts/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } else {
      this.demo.deleteAlert(id);
    }
    return this.bootstrap();
  }

  async addTask(input: { title: string; category: DashboardTask['category']; priority: DashboardTask['priority'] }) {
    if (this.backendAvailable) {
      await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
    } else {
      this.demo.addTask(input);
    }
    return this.bootstrap();
  }

  async toggleTask(id: string) {
    if (this.backendAvailable) {
      await fetch(`/api/tasks/${encodeURIComponent(id)}/toggle`, { method: 'POST' });
    } else {
      this.demo.toggleTask(id);
    }
    return this.bootstrap();
  }

  async updateSettings(
    patch: Partial<AppSettings> & {
      secrets?: { spApiClientSecret?: string; spApiRefreshToken?: string; keepaApiKey?: string };
    }
  ) {
    if (this.backendAvailable) {
      await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
    } else {
      const { secrets: _ignored, ...safePatch } = patch;
      this.demo.updateSettings(safePatch);
    }
    return this.bootstrap();
  }

  async testSpApi(payload: Record<string, unknown>) {
    if (!this.backendAvailable) {
      throw new Error(
        'Static GitHub Pages mode cannot contact Amazon LWA directly due to CORS and secret safety. Start local API (`npm run dev:api`) to test live SP-API credentials.'
      );
    }
    const res = await fetch('/api/settings/test-sp-api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as { status?: string; error?: string; endpoint?: string };
    if (!res.ok) throw new Error(json.error || 'SP-API test failed');
    return json;
  }

  async testKeepa(apiKey?: string) {
    if (!this.backendAvailable) {
      throw new Error(
        'Static GitHub Pages mode uses the bundled demo engine. Start local API (`npm run dev:api`) to test live Keepa API keys.'
      );
    }
    const res = await fetch('/api/settings/test-keepa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey }),
    });
    const json = (await res.json()) as { tokensLeft?: number; refillRate?: number; error?: string };
    if (!res.ok) throw new Error(json.error || 'Keepa test failed');
    return json;
  }

  async syncOfflineDb() {
    if (this.backendAvailable) {
      await fetch('/api/settings/sync-offline-db', { method: 'POST' });
    } else {
      this.demo.syncOfflineDb();
    }
    return this.bootstrap();
  }

  async requestUngate(asin: string) {
    this.demo.requestUngate(asin);
    return this.bootstrap();
  }

  async resetDemo() {
    if (this.backendAvailable) {
      await fetch('/api/demo/reset', { method: 'POST' });
    } else {
      this.demo.reset();
    }
    return this.bootstrap();
  }
}

export const bookPulseClient = new BookPulseClient();
