import {
  BOOK_CATEGORIES,
  calculateBookFees,
  computeSeriesStat,
  evaluateTriggers,
  queryDeals,
  queryProductFinder,
  repriceInventoryItem,
  resolveProductByQuery,
  solveFloorPriceForMinPayout,
  type AppSettings,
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
  type TriggerCondition,
} from '@bookpulse/core';
import { KeepaClient } from './adapters/keepaClient.js';
import { SpApiClient } from './adapters/spApiClient.js';
import type { BookPulseStore, SecretCredentials } from './db.js';

export interface ServiceOptions {
  fetchFn?: typeof fetch;
}

export class BookPulseService {
  private store: BookPulseStore;
  private fetchFn?: typeof fetch;

  constructor(store: BookPulseStore, options: ServiceOptions = {}) {
    this.store = store;
    this.fetchFn = options.fetchFn;
  }

  private makeSpClient(settings: AppSettings, secrets: SecretCredentials): SpApiClient {
    return new SpApiClient(
      {
        environment: settings.spApi.environment,
        region: settings.spApi.region,
        marketplaceId: settings.spApi.marketplaceId,
        sellerId: settings.spApi.sellerId,
        clientId: settings.spApi.clientId,
        clientSecret: secrets.spApiClientSecret,
        refreshToken: secrets.spApiRefreshToken,
      },
      { fetchFn: this.fetchFn }
    );
  }

  private makeKeepaClient(settings: AppSettings, secrets: SecretCredentials): KeepaClient {
    return new KeepaClient({
      apiKey: secrets.keepaApiKey,
      domainId: settings.keepa.domainId,
      fetchFn: this.fetchFn,
    });
  }

  getBootstrap() {
    const state = this.store.getState();
    return {
      ...state,
      categories: BOOK_CATEGORIES,
      dashboard: this.getDashboardSummary(),
    };
  }

  getDashboardSummary() {
    const { inventory, soldToday, settings, refundClaims, tasks } = this.store.getState();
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

    const ageBuckets = { '0-30d': 0, '31-90d': 0, '91-180d': 0, '181-365d': 0, '365d+': 0 };
    const asrBuckets = { '<50k': 0, '50k-200k': 0, '200k-600k': 0, '600k-1.5M': 0, '>1.5M': 0 };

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
        avgSoldPriceCents:
          soldToday.length > 0 ? Math.round(todayRevenueCents / soldToday.length) : 0,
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

  async lookupAndScan(input: {
    query: string;
    buyCostCents?: number;
    channel?: FulfillmentChannel;
    condition?: 'NEW' | 'USED';
    customListPriceCents?: number;
    recordHistory?: boolean;
  }) {
    const state = this.store.getState();
    const secrets = this.store.getSecrets();
    let product = resolveProductByQuery(state.catalog, input.query);
    let source: 'LOCAL_CATALOG' | 'OFFLINE_DB' | 'LIVE_SP_API' = state.settings.offlineDbMode
      ? 'OFFLINE_DB'
      : 'LOCAL_CATALOG';

    if (
      state.settings.dataMode === 'live' &&
      !state.settings.offlineDbMode &&
      state.settings.spApi.clientId &&
      secrets.spApiClientSecret &&
      secrets.spApiRefreshToken &&
      product
    ) {
      try {
        const sp = this.makeSpClient(state.settings, secrets);
        await sp.getCatalogItem(product.asin);
        source = 'LIVE_SP_API';
      } catch {
        // Fallback gracefully to cached catalog when sandbox/live rejects a test ASIN
      }
    }

    if (!product) {
      return null;
    }

    const evaluation = evaluateTriggers(product, state.triggers, state.settings, {
      buyCostCents: input.buyCostCents,
      channel: input.channel,
      condition: input.condition,
      customListPriceCents: input.customListPriceCents,
    });

    const activeMatchingSkus = state.inventory.filter((i) => i.asin === product!.asin);
    const previousOrders = state.soldToday.filter((s) => s.asin === product!.asin);

    if (input.recordHistory !== false) {
      const scanItem = {
        id: `SCN-${Date.now()}`,
        asin: product.asin,
        isbn13: product.isbn13,
        title: product.title,
        buyCostCents: evaluation.fees.buyCostCents,
        targetPriceCents: evaluation.recommendedListPriceCents,
        netProfitCents: evaluation.fees.netProfitCents,
        verdict: evaluation.verdict,
        mode: state.settings.offlineDbMode ? ('OFFLINE_DB' as const) : ('LIVE' as const),
        scannedAt: new Date().toISOString(),
      };
      const nextHistory = [scanItem, ...state.scanHistory].slice(0, 50);
      this.store.saveBucket('scanHistory', nextHistory);
    }

    return {
      product,
      evaluation,
      source,
      activeMatchingSkus,
      previousOrders,
    };
  }

  getProductAnalytics(asin: string) {
    const state = this.store.getState();
    const product = state.catalog.find((p) => p.asin === asin);
    if (!product) return null;

    return {
      product,
      stats: {
        amazon: computeSeriesStat(product.series, (pt) => pt.amazonCents),
        newPrice: computeSeriesStat(product.series, (pt) => pt.newCents),
        usedPrice: computeSeriesStat(product.series, (pt) => pt.usedCents),
        buyBox: computeSeriesStat(product.series, (pt) => pt.buyBoxCents),
        salesRank: computeSeriesStat(product.series, (pt) => pt.salesRank),
      },
    };
  }

  runFinder(query: ProductFinderQuery) {
    const { catalog } = this.store.getState();
    return queryProductFinder(catalog, query);
  }

  runDeals(query: DealsQuery) {
    const { catalog } = this.store.getState();
    return queryDeals(catalog, query);
  }

  async runRepriceCycle(skus?: string[]) {
    const state = this.store.getState();
    const secrets = this.store.getSecrets();
    const targetSet = skus && skus.length > 0 ? new Set(skus) : null;
    const byAsin = new Map(state.catalog.map((p) => [p.asin, p]));
    const nowIso = new Date().toISOString();

    const newAudits: RepriceAuditEntry[] = [];
    const nextInventory: InventoryItem[] = [];
    let spSyncedCount = 0;

    for (const item of state.inventory) {
      if (targetSet && !targetSet.has(item.sku)) {
        nextInventory.push(item);
        continue;
      }
      const product = byAsin.get(item.asin);
      const res = repriceInventoryItem(item, product, state.repricerRules, state.settings, nowIso);
      nextInventory.push(res.updatedItem);
      if (res.auditEntry) {
        newAudits.push(res.auditEntry);
        if (
          state.settings.dataMode === 'live' &&
          state.settings.spApi.clientId &&
          secrets.spApiClientSecret &&
          secrets.spApiRefreshToken
        ) {
          try {
            const sp = this.makeSpClient(state.settings, secrets);
            await sp.patchListingPrice(item.sku, res.updatedItem.currentPriceCents / 100);
            spSyncedCount++;
          } catch {
            // Keep local audit intact if SP-API patch fails for sandbox test SKU
          }
        }
      }
    }

    const mergedAudit = [...newAudits, ...state.repriceAudit].slice(0, 200);
    this.store.saveBucket('inventory', nextInventory);
    this.store.saveBucket('repriceAudit', mergedAudit);

    return {
      repricedCount: newAudits.length,
      spSyncedCount,
      audits: newAudits,
      inventory: nextInventory,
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
    shipmentId?: string;
    marketplaces?: InventoryItem['marketplaces'];
  }) {
    const state = this.store.getState();
    const product = state.catalog.find((p) => p.asin === input.asin);
    if (!product) {
      throw new Error(`Product ${input.asin} not found in catalog`);
    }

    const payoutFloor = solveFloorPriceForMinPayout(state.settings.globalPayoutLimitCents, {
      weightOz: product.weightOz,
      dimensionsIn: product.dimensionsIn,
      channel: input.channel,
      settings: state.settings,
    });
    const sku =
      input.sku?.trim() ||
      `BP-${product.asin.slice(-4)}-${Math.floor(100 + Math.random() * 900)}`;

    const minPriceCents = input.minPriceCents ?? Math.max(payoutFloor, Math.round(input.buyCostCents * 1.4));
    const maxPriceCents = input.maxPriceCents ?? Math.max(minPriceCents + 1500, Math.round(input.listPriceCents * 1.8));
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
      repricerRuleId: input.repricerRuleId ?? state.repricerRules[0]?.id ?? 'rule-fast-movers',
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

    const nextInventory = [newItem, ...state.inventory];
    this.store.saveBucket('inventory', nextInventory);

    let updatedBatch: FbaShipmentBatch | null = null;
    if (input.channel === 'FBA') {
      const batches = [...state.shipments];
      const targetIdx = input.shipmentId
        ? batches.findIndex((b) => b.id === input.shipmentId)
        : batches.findIndex((b) => b.status === 'WORKING');
      if (targetIdx >= 0) {
        batches[targetIdx] = {
          ...batches[targetIdx],
          items: [
            ...batches[targetIdx].items,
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
        updatedBatch = batches[targetIdx];
      } else {
        updatedBatch = {
          id: `FBA-${Math.floor(1000 + Math.random() * 9000)}A`,
          name: `Auto Shipment Batch (${new Date().toISOString().slice(0, 10)})`,
          status: 'WORKING',
          destinationFc: 'IND4 (Indianapolis, IN)',
          createdAt: nowIso,
          items: [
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
        batches.unshift(updatedBatch);
      }
      this.store.saveBucket('shipments', batches);
    }

    return { item: newItem, shipment: updatedBatch };
  }

  updateInventoryItem(sku: string, patch: Partial<InventoryItem>) {
    const state = this.store.getState();
    const idx = state.inventory.findIndex((i) => i.sku === sku);
    if (idx < 0) return null;
    const updated = { ...state.inventory[idx], ...patch };
    const next = [...state.inventory];
    next[idx] = updated;
    this.store.saveBucket('inventory', next);
    return updated;
  }

  bulkInventoryAction(input: {
    skus: string[];
    action: 'ASSIGN_RULE' | 'APPLY_MIN_MAX_PCT' | 'LOCK_PRICE' | 'UNLOCK_PRICE' | 'CREATE_REMOVAL';
    repricerRuleId?: string;
    minPct?: number;
    maxPct?: number;
    removalType?: 'RETURN' | 'DISPOSE';
  }) {
    const state = this.store.getState();
    const skuSet = new Set(input.skus);
    let updatedCount = 0;

    if (input.action === 'CREATE_REMOVAL') {
      const selected = state.inventory.filter((i) => skuSet.has(i.sku) && i.channel === 'FBA');
      if (selected.length === 0) {
        throw new Error('Select at least one FBA SKU to create a removal order.');
      }
      const order: RemovalOrder = {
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
      };
      const nextInventory = state.inventory.map((i) =>
        skuSet.has(i.sku) && i.channel === 'FBA'
          ? { ...i, status: 'REMOVAL_PENDING' as const }
          : i
      );
      this.store.saveBucket('inventory', nextInventory);
      const nextRemovals = [order, ...state.removalOrders];
      this.store.saveBucket('removalOrders', nextRemovals);
      return { updatedCount: selected.length, removalOrder: order };
    }

    const nextInventory = state.inventory.map((item) => {
      if (!skuSet.has(item.sku)) return item;
      updatedCount++;
      if (input.action === 'ASSIGN_RULE' && input.repricerRuleId) {
        return { ...item, repricerRuleId: input.repricerRuleId };
      }
      if (input.action === 'APPLY_MIN_MAX_PCT') {
        const minPct = input.minPct ?? 125;
        const maxPct = input.maxPct ?? 300;
        const base = Math.max(300, item.buyCostCents);
        return {
          ...item,
          minPriceCents: Math.round((base * minPct) / 100),
          maxPriceCents: Math.round((base * maxPct) / 100),
        };
      }
      if (input.action === 'LOCK_PRICE') return { ...item, manualPriceLock: true };
      if (input.action === 'UNLOCK_PRICE') return { ...item, manualPriceLock: false };
      return item;
    });

    this.store.saveBucket('inventory', nextInventory);
    return { updatedCount };
  }

  submitRefundClaim(id: string) {
    const state = this.store.getState();
    const idx = state.refundClaims.findIndex((c) => c.id === id);
    if (idx < 0) return null;
    const claim: RefundClaim = {
      ...state.refundClaims[idx],
      status: 'SUBMITTED',
      caseId: state.refundClaims[idx].caseId ?? `AMZ-CASE-${Math.floor(10000000 + Math.random() * 89999999)}`,
    };
    const next = [...state.refundClaims];
    next[idx] = claim;
    this.store.saveBucket('refundClaims', next);
    return claim;
  }

  saveTrigger(trigger: TriggerCondition) {
    const state = this.store.getState();
    const idx = state.triggers.findIndex((t) => t.id === trigger.id);
    const next = [...state.triggers];
    if (idx >= 0) next[idx] = trigger;
    else next.push(trigger);
    this.store.saveBucket('triggers', next);
    return next;
  }

  deleteTrigger(id: string) {
    const state = this.store.getState();
    const next = state.triggers.filter((t) => t.id !== id);
    this.store.saveBucket('triggers', next);
    return next;
  }

  saveRepricerRule(rule: RepricerRule) {
    const state = this.store.getState();
    const idx = state.repricerRules.findIndex((r) => r.id === rule.id);
    const next = [...state.repricerRules];
    if (idx >= 0) next[idx] = rule;
    else next.push(rule);
    this.store.saveBucket('repricerRules', next);
    return next;
  }

  createAlert(alert: Omit<PriceAlertRule, 'id' | 'triggered' | 'createdAt'>) {
    const state = this.store.getState();
    const nextAlert: PriceAlertRule = {
      ...alert,
      id: `ALT-${Math.floor(1000 + Math.random() * 9000)}`,
      triggered: false,
      createdAt: new Date().toISOString(),
    };
    const next = [nextAlert, ...state.alerts];
    this.store.saveBucket('alerts', next);
    return nextAlert;
  }

  deleteAlert(id: string) {
    const state = this.store.getState();
    const next = state.alerts.filter((a) => a.id !== id);
    this.store.saveBucket('alerts', next);
    return next;
  }

  addTask(input: { title: string; category: DashboardTask['category']; priority: DashboardTask['priority'] }) {
    const state = this.store.getState();
    const task: DashboardTask = {
      id: `TSK-${Date.now()}`,
      title: input.title,
      category: input.category,
      priority: input.priority,
      done: false,
      createdAt: new Date().toISOString(),
    };
    const next = [task, ...state.tasks];
    this.store.saveBucket('tasks', next);
    return task;
  }

  toggleTask(id: string) {
    const state = this.store.getState();
    const next = state.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    this.store.saveBucket('tasks', next);
    return next;
  }

  updateSettings(patch: Partial<AppSettings> & { secrets?: Partial<SecretCredentials> }) {
    const state = this.store.getState();
    const { secrets: secretPatch, spApi, keepa, ...restPatch } = patch;
    const nextSettings: AppSettings = {
      ...state.settings,
      ...restPatch,
      spApi: {
        ...state.settings.spApi,
        ...(spApi ?? {}),
      },
      keepa: {
        ...state.settings.keepa,
        ...(keepa ?? {}),
      },
    };
    this.store.saveBucket('settings', nextSettings);
    if (secretPatch) {
      return this.store.updateSecrets(secretPatch);
    }
    return nextSettings;
  }

  async testSpApiConnection(override?: {
    clientId?: string;
    clientSecret?: string;
    refreshToken?: string;
    environment?: 'sandbox' | 'production';
    region?: 'NA' | 'EU' | 'FE';
    marketplaceId?: string;
    sellerId?: string;
  }) {
    const state = this.store.getState();
    const secrets = this.store.getSecrets();
    const effectiveSettings: AppSettings = {
      ...state.settings,
      spApi: {
        ...state.settings.spApi,
        environment: override?.environment ?? state.settings.spApi.environment,
        region: override?.region ?? state.settings.spApi.region,
        marketplaceId: override?.marketplaceId ?? state.settings.spApi.marketplaceId,
        sellerId: override?.sellerId ?? state.settings.spApi.sellerId,
        clientId: override?.clientId ?? state.settings.spApi.clientId,
      },
    };
    const effectiveSecrets: SecretCredentials = {
      spApiClientSecret: override?.clientSecret ?? secrets.spApiClientSecret,
      spApiRefreshToken: override?.refreshToken ?? secrets.spApiRefreshToken,
      keepaApiKey: secrets.keepaApiKey,
    };

    const client = this.makeSpClient(effectiveSettings, effectiveSecrets);
    const hasRefresh = Boolean(effectiveSecrets.spApiRefreshToken);
    const tokenRes = await client.getAccessToken(
      hasRefresh ? undefined : 'sellingpartnerapi::notifications'
    );

    const status = hasRefresh
      ? `LWA refresh_token OK (${effectiveSettings.spApi.environment} · ${effectiveSettings.spApi.region})`
      : `LWA client_credentials OK (grantless only — add Refresh Token for Catalog/Pricing)`;

    state.settings.spApi.lastTestedAt = new Date().toISOString();
    state.settings.spApi.lastTestStatus = status;
    this.store.saveBucket('settings', state.settings);

    return {
      ok: true,
      mode: hasRefresh ? 'seller_refresh_token' : 'grantless_client_credentials',
      expiresInSec: tokenRes.expires_in,
      endpoint: client.getBaseUrl(),
      status,
    };
  }

  async testKeepaConnection(overrideApiKey?: string) {
    const state = this.store.getState();
    const secrets = this.store.getSecrets();
    const apiKey = overrideApiKey ?? secrets.keepaApiKey;
    const client = this.makeKeepaClient(state.settings, { ...secrets, keepaApiKey: apiKey });
    const status = await client.checkTokens();

    state.settings.keepa.tokensLeft = status.tokensLeft;
    state.settings.keepa.refillRatePerMin = status.refillRate;
    state.settings.keepa.lastTestedAt = new Date().toISOString();
    this.store.saveBucket('settings', state.settings);

    return { ok: true, ...status };
  }

  syncOfflineDb() {
    const state = this.store.getState();
    state.settings.offlineDbSyncedAt = new Date().toISOString();
    this.store.saveBucket('settings', state.settings);
    return {
      syncedAt: state.settings.offlineDbSyncedAt,
      bookCount: state.catalog.length,
    };
  }

  resetDemo() {
    return this.store.resetToSeed();
  }
}
