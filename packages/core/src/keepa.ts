import type {
  BookProduct,
  KeepaCsvStreams,
  ProductFinderQuery,
  TimeSeriesPoint,
} from './types.js';

export const KEEPA_EPOCH_OFFSET_MINUTES = 21_564_000;

export function keepaMinutesToUnixMs(keepaMinutes: number): number {
  return (keepaMinutes + KEEPA_EPOCH_OFFSET_MINUTES) * 60_000;
}

export function unixMsToKeepaMinutes(unixMs: number): number {
  return Math.round(unixMs / 60_000) - KEEPA_EPOCH_OFFSET_MINUTES;
}

/**
 * Converts TimeSeriesPoint[] into authentic Keepa API csv[0..35] sparse integer arrays.
 * Missing/OOS entries are encoded as -1, prices in cents, rating in 0..50 tenths.
 */
export function buildKeepaCsvFromSeries(series: TimeSeriesPoint[]): KeepaCsvStreams {
  const csv: KeepaCsvStreams = {};
  for (let idx = 0; idx <= 35; idx++) {
    csv[idx] = null;
  }

  const pushPair = (idx: number, ts: number, val: number | null) => {
    const arr = (csv[idx] ??= []);
    const kMin = unixMsToKeepaMinutes(ts);
    const v = val === null ? -1 : Math.round(val);
    // Compress runs: skip duplicate value if intermediate except first/last
    if (arr.length >= 2 && arr[arr.length - 1] === v) {
      return;
    }
    arr.push(kMin, v);
  };

  for (const pt of series) {
    pushPair(0, pt.ts, pt.amazonCents);
    pushPair(1, pt.ts, pt.newCents);
    pushPair(2, pt.ts, pt.usedCents);
    pushPair(3, pt.ts, pt.salesRank);
    pushPair(4, pt.ts, pt.listPriceCents);
    pushPair(7, pt.ts, pt.newFbmCents);
    pushPair(8, pt.ts, pt.lightningDealCents);
    pushPair(9, pt.ts, pt.warehouseCents);
    pushPair(10, pt.ts, pt.newFbaCents);
    pushPair(11, pt.ts, pt.countNew);
    pushPair(12, pt.ts, pt.countUsed);
    pushPair(16, pt.ts, pt.rating !== null ? Math.round(pt.rating * 10) : null);
    pushPair(17, pt.ts, pt.reviewCount);
    pushPair(18, pt.ts, pt.buyBoxCents);
    pushPair(19, pt.ts, pt.usedLikeNewCents);
    pushPair(20, pt.ts, pt.usedVeryGoodCents);
    pushPair(21, pt.ts, pt.usedGoodCents);
    pushPair(22, pt.ts, pt.usedAcceptableCents);
    pushPair(32, pt.ts, pt.buyBoxUsedCents);
    pushPair(34, pt.ts, pt.countNewFba);
    pushPair(35, pt.ts, pt.countNewFbm);
  }

  return csv;
}

/**
 * Decodes Keepa API csv[0..35] step-function streams into sorted timestamped samples.
 */
export function decodeKeepaCsvStream(stream: number[] | null | undefined): Array<{ ts: number; value: number | null }> {
  if (!stream || stream.length < 2) return [];
  const out: Array<{ ts: number; value: number | null }> = [];
  for (let i = 0; i + 1 < stream.length; i += 2) {
    const ts = keepaMinutesToUnixMs(stream[i]);
    const raw = stream[i + 1];
    out.push({ ts, value: raw < 0 ? null : raw });
  }
  return out;
}

export interface SeriesSummaryStats {
  current: number | null;
  min: number | null;
  max: number | null;
  avg30: number | null;
  avg90: number | null;
  avg180: number | null;
  avg365: number | null;
}

export function computeSeriesStat(
  series: TimeSeriesPoint[],
  accessor: (pt: TimeSeriesPoint) => number | null
): SeriesSummaryStats {
  if (series.length === 0) {
    return { current: null, min: null, max: null, avg30: null, avg90: null, avg180: null, avg365: null };
  }
  const latestTs = series[series.length - 1].ts;
  const dayMs = 86_400_000;

  let min: number | null = null;
  let max: number | null = null;
  let current: number | null = null;

  const sums = { 30: 0, 90: 0, 180: 0, 365: 0 };
  const counts = { 30: 0, 90: 0, 180: 0, 365: 0 };

  for (const pt of series) {
    const val = accessor(pt);
    current = val;
    if (val === null) continue;
    if (min === null || val < min) min = val;
    if (max === null || val > max) max = val;

    const ageDays = (latestTs - pt.ts) / dayMs;
    if (ageDays <= 30) {
      sums[30] += val;
      counts[30]++;
    }
    if (ageDays <= 90) {
      sums[90] += val;
      counts[90]++;
    }
    if (ageDays <= 180) {
      sums[180] += val;
      counts[180]++;
    }
    if (ageDays <= 365) {
      sums[365] += val;
      counts[365]++;
    }
  }

  return {
    current,
    min,
    max,
    avg30: counts[30] > 0 ? Math.round(sums[30] / counts[30]) : null,
    avg90: counts[90] > 0 ? Math.round(sums[90] / counts[90]) : null,
    avg180: counts[180] > 0 ? Math.round(sums[180] / counts[180]) : null,
    avg365: counts[365] > 0 ? Math.round(sums[365] / counts[365]) : null,
  };
}

/**
 * Counts distinct calendar days in the trailing window where sales rank improved (dropped)
 * relative to the preceding point — Bookzy's core "Sold Days" methodology.
 */
export function computeSoldDaysFromSeries(series: TimeSeriesPoint[], windowDays = 180): number {
  if (series.length < 2) return 0;
  const latestTs = series[series.length - 1].ts;
  const cutoff = latestTs - windowDays * 86_400_000;
  const soldDates = new Set<string>();
  let prevRank: number | null = null;

  for (const pt of series) {
    if (pt.salesRank === null) continue;
    if (pt.ts >= cutoff && prevRank !== null && pt.salesRank < prevRank) {
      const dayKey = new Date(pt.ts).toISOString().slice(0, 10);
      soldDates.add(dayKey);
    }
    prevRank = pt.salesRank;
  }
  return soldDates.size;
}

export function normalizeCleanCode(raw: string): string {
  return raw.replace(/[\s-]/g, '').toUpperCase();
}

export function isbn13ToIsbn10(isbn13: string): string | null {
  const clean = normalizeCleanCode(isbn13);
  if (!/^978\d{10}$/.test(clean)) return null;
  const body = clean.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(body[i]) * (10 - i);
  }
  const rem = 11 - (sum % 11);
  const check = rem === 10 ? 'X' : rem === 11 ? '0' : String(rem);
  return body + check;
}

export function isbn10ToIsbn13(isbn10: string): string | null {
  const clean = normalizeCleanCode(isbn10);
  if (!/^\d{9}[\dX]$/.test(clean)) return null;
  const body = '978' + clean.slice(0, 9);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(body[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return body + String(check);
}

export function resolveProductByQuery(products: BookProduct[], rawQuery: string): BookProduct | null {
  const clean = normalizeCleanCode(rawQuery);
  if (!clean) return null;
  const alt10 = clean.length === 13 ? isbn13ToIsbn10(clean) : null;
  const alt13 = clean.length === 10 ? isbn10ToIsbn13(clean) : null;

  const exact = products.find(
    (p) =>
      p.asin.toUpperCase() === clean ||
      p.isbn10.toUpperCase() === clean ||
      p.isbn13.toUpperCase() === clean ||
      (p.upc && p.upc.toUpperCase() === clean) ||
      (alt10 && p.isbn10.toUpperCase() === alt10) ||
      (alt13 && p.isbn13.toUpperCase() === alt13)
  );
  if (exact) return exact;

  const lower = rawQuery.trim().toLowerCase();
  return (
    products.find(
      (p) =>
        p.title.toLowerCase().includes(lower) ||
        p.authors.some((a) => a.toLowerCase().includes(lower))
    ) ?? null
  );
}

export function queryProductFinder(
  products: BookProduct[],
  query: ProductFinderQuery
): BookProduct[] {
  const filtered = products.filter((p) => {
    const latest = p.series[p.series.length - 1];
    const buyBox = latest?.buyBoxCents ?? p.avgBuyBoxNew6mCents;
    const used = latest?.usedCents ?? p.avgBuyBoxUsed6mCents;
    const totalOffers = p.offers.length;
    const fbaOffers = p.offers.filter((o) => o.channel === 'FBA').length;
    const amazonOwnsBuyBox = p.offers.some((o) => o.isBuyBoxWinner && o.isAmazon);

    if (query.search) {
      const q = query.search.trim().toLowerCase();
      const qClean = normalizeCleanCode(query.search);
      const match =
        p.title.toLowerCase().includes(q) ||
        p.asin.toUpperCase().includes(qClean) ||
        p.isbn13.includes(qClean) ||
        p.isbn10.toUpperCase().includes(qClean) ||
        p.authors.some((a) => a.toLowerCase().includes(q));
      if (!match) return false;
    }
    if (query.categoryId && p.categoryId !== query.categoryId) return false;
    if (query.binding && p.binding !== query.binding) return false;
    if (query.minRank !== undefined && p.currentRank < query.minRank) return false;
    if (query.maxRank !== undefined && p.currentRank > query.maxRank) return false;
    if (query.minAsr !== undefined && p.asr6m < query.minAsr) return false;
    if (query.maxAsr !== undefined && p.asr6m > query.maxAsr) return false;
    if (query.minSoldDays !== undefined && p.soldDays6m < query.minSoldDays) return false;
    if (query.minBuyBoxCents !== undefined && buyBox < query.minBuyBoxCents) return false;
    if (query.maxBuyBoxCents !== undefined && buyBox > query.maxBuyBoxCents) return false;
    if (query.minUsedCents !== undefined && used < query.minUsedCents) return false;
    if (query.maxUsedCents !== undefined && used > query.maxUsedCents) return false;
    if (query.minDropPct7d !== undefined && p.dropPct7d < query.minDropPct7d) return false;
    if (query.minDropPct30d !== undefined && p.dropPct30d < query.minDropPct30d) return false;
    if (query.minAmazonOosPct !== undefined && p.amazonOosPct90d < query.minAmazonOosPct)
      return false;
    if (query.excludeAmazonBuyBox && amazonOwnsBuyBox) return false;
    if (query.minOffers !== undefined && totalOffers < query.minOffers) return false;
    if (query.maxOffers !== undefined && totalOffers > query.maxOffers) return false;
    if (query.maxFbaOffers !== undefined && fbaOffers > query.maxFbaOffers) return false;
    if (query.minRating !== undefined && p.rating < query.minRating) return false;
    if (query.minReviews !== undefined && p.reviewCount < query.minReviews) return false;
    if (query.maxWeightOz !== undefined && p.weightOz > query.maxWeightOz) return false;
    return true;
  });

  const dir = query.sortDir === 'desc' ? -1 : 1;
  const sortBy = query.sortBy ?? 'rank';
  return [...filtered].sort((a, b) => {
    const aLatest = a.series[a.series.length - 1];
    const bLatest = b.series[b.series.length - 1];
    switch (sortBy) {
      case 'asr':
        return (a.asr6m - b.asr6m) * dir;
      case 'soldDays':
        return (a.soldDays6m - b.soldDays6m) * dir;
      case 'buyBox':
        return (
          ((aLatest?.buyBoxCents ?? a.avgBuyBoxNew6mCents) -
            (bLatest?.buyBoxCents ?? b.avgBuyBoxNew6mCents)) *
          dir
        );
      case 'drop30d':
        return (a.dropPct30d - b.dropPct30d) * dir;
      case 'offers':
        return (a.offers.length - b.offers.length) * dir;
      case 'rank':
      default:
        return (a.currentRank - b.currentRank) * dir;
    }
  });
}

export interface DealsQuery {
  minDropPct?: number;
  interval?: '7d' | '30d';
  categoryId?: string;
  maxRank?: number;
  condition?: 'ALL' | 'NEW' | 'USED' | 'WAREHOUSE';
}

export function queryDeals(products: BookProduct[], query: DealsQuery = {}): BookProduct[] {
  const minDrop = query.minDropPct ?? 15;
  const interval = query.interval ?? '7d';
  return products
    .filter((p) => {
      const drop = interval === '7d' ? p.dropPct7d : p.dropPct30d;
      if (drop < minDrop) return false;
      if (query.categoryId && p.categoryId !== query.categoryId) return false;
      if (query.maxRank !== undefined && p.currentRank > query.maxRank) return false;
      const latest = p.series[p.series.length - 1];
      if (query.condition === 'WAREHOUSE' && !latest?.warehouseCents) return false;
      if (query.condition === 'NEW' && !latest?.newCents) return false;
      if (query.condition === 'USED' && !latest?.usedCents) return false;
      return true;
    })
    .sort((a, b) => {
      const dA = interval === '7d' ? a.dropPct7d : a.dropPct30d;
      const dB = interval === '7d' ? b.dropPct7d : b.dropPct30d;
      return dB - dA;
    });
}
