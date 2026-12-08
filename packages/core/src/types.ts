export type FulfillmentChannel = 'FBA' | 'FBM';

export type ItemCondition =
  | 'NEW'
  | 'USED_LIKE_NEW'
  | 'USED_VERY_GOOD'
  | 'USED_GOOD'
  | 'USED_ACCEPTABLE'
  | 'COLLECTIBLE';

export type BindingType = 'Hardcover' | 'Paperback' | 'Mass Market' | 'Spiral-bound' | 'Board book';

export type TriggerVerdict = 'STRONG_BUY' | 'BUY' | 'HOLD' | 'REJECT';

export type MarketplaceChannel = 'Amazon' | 'eBay' | 'Walmart' | 'AbeBooks' | 'Alibris';

export interface BookCategory {
  id: string;
  name: string;
  parentId: string | null;
  itemCount: number;
  avgAsr: number;
}

export interface ProductOffer {
  id: string;
  sellerId: string;
  sellerName: string;
  condition: ItemCondition;
  channel: FulfillmentChannel;
  priceCents: number;
  shippingCents: number;
  stockQty: number;
  feedbackRating: number; // 0..100
  feedbackCount: number;
  isAmazon: boolean;
  isBuyBoxWinner: boolean;
  isJustLaunched: boolean;
  conditionNote?: string;
}

export interface BuyBoxSellerStat {
  sellerId: string;
  sellerName: string;
  channel: FulfillmentChannel;
  isAmazon: boolean;
  share30d: number;
  share90d: number;
  share180d: number;
  avgPriceCents: number;
  lastWonMinutesAgo: number;
}

/**
 * Keepa-compatible CSV time-series streams.
 * Indices mirror Keepa API csv[0..35]:
 * 0: AMAZON, 1: NEW, 2: USED, 3: SALES (BSR), 4: LISTPRICE,
 * 7: NEW_FBM_SHIPPING, 8: LIGHTNING_DEAL, 9: WAREHOUSE, 10: NEW_FBA,
 * 11: COUNT_NEW, 12: COUNT_USED, 16: RATING (0-50), 17: COUNT_REVIEWS,
 * 18: BUY_BOX_SHIPPING, 19: USED_LIKE_NEW, 20: USED_VERY_GOOD,
 * 21: USED_GOOD, 22: USED_ACCEPTABLE, 32: BUY_BOX_USED_SHIPPING,
 * 34: COUNT_NEW_FBA, 35: COUNT_NEW_FBM
 */
export type KeepaCsvStreams = Record<number, number[] | null>;

export interface TimeSeriesPoint {
  ts: number; // Unix ms
  amazonCents: number | null;
  newCents: number | null;
  newFbaCents: number | null;
  newFbmCents: number | null;
  usedCents: number | null;
  usedLikeNewCents: number | null;
  usedVeryGoodCents: number | null;
  usedGoodCents: number | null;
  usedAcceptableCents: number | null;
  buyBoxCents: number | null;
  buyBoxUsedCents: number | null;
  listPriceCents: number | null;
  warehouseCents: number | null;
  lightningDealCents: number | null;
  salesRank: number | null;
  countNew: number | null;
  countUsed: number | null;
  countNewFba: number | null;
  countNewFbm: number | null;
  rating: number | null; // 0..5.0
  reviewCount: number | null;
}

export interface RestrictionStatus {
  newRestricted: boolean;
  usedRestricted: boolean;
  reasonCode?: string;
  reasonMessage?: string;
  ungateRequested?: boolean;
}

export interface BookProduct {
  asin: string;
  isbn10: string;
  isbn13: string;
  upc?: string;
  title: string;
  authors: string[];
  publisher: string;
  publicationYear: number;
  binding: BindingType;
  edition?: string;
  categoryId: string;
  categoryPath: string[];
  coverColor: string;
  weightOz: number;
  dimensionsIn: { length: number; width: number; height: number };
  listPriceCents: number;
  tradeInCents: number | null;
  rating: number;
  reviewCount: number;
  // Current snapshot metrics
  currentRank: number;
  asr6m: number; // 6-month Average Sales Rank
  soldDays6m: number; // Distinct days with sales rank drops in 180d
  eScore: number; // 0..100 velocity composite
  avgBuyBoxNew6mCents: number;
  avgBuyBoxUsed6mCents: number;
  amazonOosPct90d: number; // % of time Amazon was out of stock in last 90d
  dropPct7d: number; // Drop % on Buy Box / New over 7d
  dropPct30d: number;
  restrictions: RestrictionStatus;
  offers: ProductOffer[];
  buyBoxStats: BuyBoxSellerStat[];
  series: TimeSeriesPoint[];
  keepaCsv: KeepaCsvStreams;
}

export interface FeeBreakdown {
  salePriceCents: number;
  shippingCreditCents: number;
  referralFeeCents: number;
  closingFeeCents: number; // $1.80 for BMVD media
  fulfillmentFeeCents: number; // FBA size/weight tier or 0 for FBM
  fbmShippingCostCents: number;
  storageEstCents: number;
  inboundCostCents: number;
  prepFeeCents: number;
  buyCostCents: number;
  totalAmazonFeesCents: number;
  netPayoutCents: number; // salePrice + shippingCredit - Amazon fees
  netProfitCents: number; // netPayout - buyCost - inbound - prep - fbmShipping
  roiPct: number;
  marginPct: number;
  breakevenPriceCents: number;
}

export interface TriggerCondition {
  id: string;
  name: string;
  enabled: boolean;
  minRank: number;
  maxRank: number;
  minSoldDays6m: number;
  minProfitCents: number;
  minRoiPct: number;
  maxBuyCostCents: number;
  allowAmazonOnListing: boolean;
  targetChannel: FulfillmentChannel;
  targetCondition: 'NEW' | 'USED';
  verdictOnMatch: TriggerVerdict;
}

export interface TriggerEvaluation {
  verdict: TriggerVerdict;
  matchedRuleName: string;
  reasons: string[];
  recommendedListPriceCents: number;
  fees: FeeBreakdown;
}

export type RepricerStrategy =
  | 'MATCH_BUY_BOX'
  | 'BEAT_BUY_BOX'
  | 'MATCH_LOWEST_SAME_CHANNEL'
  | 'BEAT_LOWEST_FBA'
  | 'BEAT_LOWEST_FBM'
  | 'PUSH_BUY_BOX_UP';

export interface RepricerRule {
  id: string;
  name: string;
  enabled: boolean;
  asrMin: number;
  asrMax: number;
  strategy: RepricerStrategy;
  beatByCents: number;
  pushUpCents: number;
  ignoreFeedbackBelowPct: number;
  ignoreFeedbackCountBelow: number;
  ignoreJustLaunched: boolean;
  whenAmazonOnListing: 'MATCH' | 'UNDERCUT' | 'IGNORE' | 'GO_ABOVE';
  respectGlobalPayoutLimit: boolean;
  defaultMarkupFloorPct: number;
  defaultMarkupCeilingPct: number;
}

export type SkuHealthTag =
  | 'WINNING_BUY_BOX'
  | 'BELOW_PAYOUT_LIMIT'
  | 'SUPPRESSED_BUY_BOX'
  | 'HIGH_PRICE_ALERT'
  | 'AGING_180_PLUS'
  | 'RESTRICTED'
  | 'MANUAL_LOCK';

export interface InventoryItem {
  sku: string;
  asin: string;
  isbn13: string;
  title: string;
  condition: ItemCondition;
  conditionNote: string;
  channel: FulfillmentChannel;
  marketplaces: MarketplaceChannel[];
  status: 'ACTIVE' | 'RESERVED' | 'INBOUND' | 'REMOVAL_PENDING';
  qtyAvailable: number;
  qtyReserved: number;
  qtyInbound: number;
  buyCostCents: number;
  currentPriceCents: number;
  minPriceCents: number;
  maxPriceCents: number;
  manualPriceLock: boolean;
  repricerRuleId: string;
  shelfLocation: string;
  ageDays: number;
  asr6m: number;
  soldDays6m: number;
  weightOz: number;
  holdsBuyBox: boolean;
  tags: SkuHealthTag[];
  lastRepricedAt: string;
  listedAt: string;
}

export interface RepriceAuditEntry {
  id: string;
  sku: string;
  asin: string;
  title: string;
  oldPriceCents: number;
  newPriceCents: number;
  floorPriceCents: number;
  ruleName: string;
  reason: string;
  payoutProtected: boolean;
  timestamp: string;
}

export interface RemovalOrder {
  id: string;
  createdAt: string;
  type: 'RETURN' | 'DISPOSE';
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED';
  items: Array<{ sku: string; asin: string; title: string; qty: number; ageDays: number }>;
  estimatedFeeCents: number;
}

export interface RefundClaim {
  id: string;
  sku: string;
  asin: string;
  title: string;
  claimType: 'LOST_WAREHOUSE' | 'DAMAGED_INBOUND' | 'CUSTOMER_RETURN_MISSING' | 'FEE_OVERCHARGE';
  status: 'ELIGIBLE' | 'SUBMITTED' | 'UNDER_REVIEW' | 'RECOVERED';
  units: number;
  estimatedRecoveryCents: number;
  contingencyFeePct: number;
  caseId?: string;
  detectedAt: string;
  resolvedAt?: string;
}

export interface PriceAlertRule {
  id: string;
  asin: string;
  title: string;
  metric: 'AMAZON' | 'NEW' | 'USED' | 'BUY_BOX' | 'SALES_RANK';
  targetValue: number; // cents for prices, integer for rank
  notifyEmail: boolean;
  notifyTelegram: boolean;
  notifyWebhook: boolean;
  triggered: boolean;
  createdAt: string;
  triggeredAt?: string;
}

export interface FbaShipmentBatch {
  id: string;
  name: string;
  status: 'WORKING' | 'READY_TO_SHIP' | 'IN_TRANSIT';
  destinationFc: string;
  createdAt: string;
  items: Array<{
    sku: string;
    asin: string;
    isbn13: string;
    title: string;
    condition: ItemCondition;
    qty: number;
    listPriceCents: number;
  }>;
}

export interface DashboardTask {
  id: string;
  title: string;
  category: 'REPRICING' | 'SOURCING' | 'INVENTORY' | 'REFUNDS';
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  done: boolean;
  createdAt: string;
}

export interface ScanHistoryItem {
  id: string;
  asin: string;
  isbn13: string;
  title: string;
  buyCostCents: number;
  targetPriceCents: number;
  netProfitCents: number;
  verdict: TriggerVerdict;
  mode: 'LIVE' | 'OFFLINE_DB';
  scannedAt: string;
}

export interface SoldTodayRecord {
  id: string;
  orderId: string;
  sku: string;
  asin: string;
  title: string;
  condition: ItemCondition;
  channel: FulfillmentChannel;
  soldPriceCents: number;
  buyCostCents: number;
  netProfitCents: number;
  soldAt: string;
}

export interface DailySalesPoint {
  date: string;
  label: string;
  revenueCents: number;
  profitCents: number;
  units: number;
}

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
  minMaxReport: {
    activeSkus: number;
    minSetCount: number;
    atMinCount: number;
    maxSetCount: number;
    atMaxCount: number;
  };
  buyBoxReport: {
    winCount: number;
    lostCount: number;
    noBuyBoxCount: number;
    winPct: number;
    lostPct: number;
    noBuyBoxPct: number;
  };
  distribution: {
    bookPct: number;
    otherPct: number;
    fbaPct: number;
    fbmPct: number;
    newPct: number;
    usedPct: number;
  };
  ageReport: {
    avgAgeDaysUnits: number;
    avgAgeDaysSkus: number;
    byUnits: { '0-6m': number; '6-12m': number; '12m+': number };
    bySkus: { '0-6m': number; '6-12m': number; '12m+': number };
  };
  asrReport: {
    avgAsrUnits: number;
    avgAsrSkus: number;
    byUnits: { '0-500k': number; '500k-1m': number; '1m-2m': number; '2m+': number };
    bySkus: { '0-500k': number; '500k-1m': number; '1m-2m': number; '2m+': number };
  };
  repricingReport: {
    lastRepriceAt: string | null;
    repricesToday: number;
  };
  dailySales: DailySalesPoint[];
  ageBuckets: Record<string, number>;
  asrBuckets: Record<string, number>;
}

export interface AppSettings {
  storeName?: string;
  dataMode: 'demo' | 'hybrid' | 'live';
  offlineDbMode: boolean;
  offlineDbSyncedAt: string;
  globalPayoutLimitCents: number;
  defaultBuyCostCents: number;
  inboundPerLbCents: number;
  prepFeeCents: number;
  fbmShippingChargeCents: number;
  fbmShippingCostCents: number;
  peakStorageSeason: boolean;
  spApi: {
    environment: 'sandbox' | 'production';
    region: 'NA' | 'EU' | 'FE';
    marketplaceId: string;
    sellerId: string;
    clientId: string;
    hasClientSecret: boolean;
    hasRefreshToken: boolean;
    lastTestedAt?: string;
    lastTestStatus?: string;
  };
  keepa: {
    domainId: number;
    hasApiKey: boolean;
    tokensLeft: number;
    refillRatePerMin: number;
    lastTestedAt?: string;
  };
}

export interface ProductFinderQuery {
  search?: string;
  categoryId?: string;
  binding?: BindingType | '';
  minRank?: number;
  maxRank?: number;
  minAsr?: number;
  maxAsr?: number;
  minSoldDays?: number;
  minBuyBoxCents?: number;
  maxBuyBoxCents?: number;
  minUsedCents?: number;
  maxUsedCents?: number;
  minDropPct7d?: number;
  minDropPct30d?: number;
  minAmazonOosPct?: number;
  excludeAmazonBuyBox?: boolean;
  minOffers?: number;
  maxOffers?: number;
  maxFbaOffers?: number;
  minRating?: number;
  minReviews?: number;
  maxWeightOz?: number;
  sortBy?: 'rank' | 'asr' | 'soldDays' | 'buyBox' | 'drop30d' | 'offers';
  sortDir?: 'asc' | 'desc';
}
