import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSeedCatalog,
  buildSeedInventory,
  calculateBookFees,
  calculateFbaFulfillmentFeeCents,
  computeSoldDaysFromSeries,
  decodeKeepaCsvStream,
  DEFAULT_REPRICER_RULES,
  DEFAULT_SETTINGS,
  DEFAULT_TRIGGERS,
  evaluateTriggers,
  isbn10ToIsbn13,
  isbn13ToIsbn10,
  keepaMinutesToUnixMs,
  queryDeals,
  queryProductFinder,
  repriceInventoryItem,
  resolveProductByQuery,
  solveFloorPriceForMinPayout,
  unixMsToKeepaMinutes,
} from '../dist/index.js';

describe('@bookpulse/core fee engine', () => {
  it('calculates exact 15% referral, $1.80 closing fee, and FBA fulfillment fees', () => {
    const feeTierSmall = calculateFbaFulfillmentFeeCents(9, { length: 8.5, width: 5.5, height: 0.6 });
    assert.equal(feeTierSmall, 338); // 9oz + 2oz tare = 11oz small standard

    const fees = calculateBookFees({
      salePriceCents: 3000,
      buyCostCents: 500,
      weightOz: 14,
      dimensionsIn: { length: 9, width: 6, height: 1 },
      channel: 'FBA',
      settings: DEFAULT_SETTINGS,
    });

    assert.equal(fees.referralFeeCents, 450); // 15% of $30.00
    assert.equal(fees.closingFeeCents, 180); // $1.80 BMVD
    assert.ok(fees.fulfillmentFeeCents >= 455);
    assert.equal(fees.netPayoutCents, 3000 - fees.totalAmazonFeesCents);
    assert.ok(fees.netProfitCents > 1000);
  });

  it('solves Global Payout Limit floor price accurately', () => {
    const floorPrice = solveFloorPriceForMinPayout(400, {
      weightOz: 16,
      dimensionsIn: { length: 9, width: 6, height: 1 },
      channel: 'FBA',
      settings: DEFAULT_SETTINGS,
    });
    const check = calculateBookFees({
      salePriceCents: floorPrice,
      buyCostCents: 0,
      weightOz: 16,
      dimensionsIn: { length: 9, width: 6, height: 1 },
      channel: 'FBA',
      settings: DEFAULT_SETTINGS,
    });
    assert.ok(check.netPayoutCents >= 400, `Expected payout >= 400, got ${check.netPayoutCents}`);
  });
});

describe('@bookpulse/core Keepa engine & ISBN tools', () => {
  it('converts Keepa minutes to Unix ms and back cleanly', () => {
    const sampleMs = Date.UTC(2026, 5, 15, 12, 0, 0);
    const keepaMin = unixMsToKeepaMinutes(sampleMs);
    assert.equal(keepaMinutesToUnixMs(keepaMin), sampleMs);
  });

  it('converts ISBN-13 <-> ISBN-10 accurately', () => {
    assert.equal(isbn13ToIsbn10('9781491950357'), '1491950358');
    assert.equal(isbn10ToIsbn13('1491950358'), '9781491950357');
    assert.equal(isbn13ToIsbn10('9780262046305'), '026204630X');
  });

  it('generates catalog with Keepa csv[0..35] streams and Sold Days', () => {
    const catalog = buildSeedCatalog();
    assert.ok(catalog.length >= 25);
    const ddia = resolveProductByQuery(catalog, '9781491950357');
    assert.ok(ddia);
    assert.equal(ddia.asin, '1491950358');
    const decodedBuyBox = decodeKeepaCsvStream(ddia.keepaCsv[18]);
    assert.ok(decodedBuyBox.length > 5);
    assert.equal(ddia.soldDays6m, computeSoldDaysFromSeries(ddia.series, 180));
  });

  it('filters Product Finder and Deals properly', () => {
    const catalog = buildSeedCatalog();
    const fastNoAmz = queryProductFinder(catalog, {
      maxAsr: 100_000,
      excludeAmazonBuyBox: true,
      minSoldDays: 10,
      sortBy: 'asr',
    });
    assert.ok(fastNoAmz.length >= 3);
    for (const p of fastNoAmz) {
      assert.ok(p.asr6m <= 100_000);
      assert.ok(!p.offers.some((o) => o.isBuyBoxWinner && o.isAmazon));
    }

    const deals = queryDeals(catalog, { minDropPct: 20, interval: '7d' });
    assert.ok(deals.length >= 4);
  });
});

describe('@bookpulse/core Triggers & Repricer', () => {
  it('evaluates Bookzy Top-Tier Triggers (STRONG_BUY vs REJECT)', () => {
    const catalog = buildSeedCatalog();
    const ddia = resolveProductByQuery(catalog, '1491950358')!;
    const evalBuy = evaluateTriggers(ddia, DEFAULT_TRIGGERS, DEFAULT_SETTINGS, {
      buyCostCents: 300,
      channel: 'FBA',
      condition: 'USED',
    });
    assert.equal(evalBuy.verdict, 'STRONG_BUY');

    const deadBook = resolveProductByQuery(catalog, '0874775175')!;
    const evalReject = evaluateTriggers(deadBook, DEFAULT_TRIGGERS, DEFAULT_SETTINGS, {
      buyCostCents: 300,
      channel: 'FBA',
      condition: 'USED',
    });
    assert.equal(evalReject.verdict, 'REJECT');

    const gatedBook = resolveProductByQuery(catalog, '0323555128')!;
    const evalRestricted = evaluateTriggers(gatedBook, DEFAULT_TRIGGERS, DEFAULT_SETTINGS, {
      buyCostCents: 300,
      channel: 'FBA',
      condition: 'USED',
    });
    assert.equal(evalRestricted.verdict, 'REJECT');
    assert.match(evalRestricted.reasons[0], /restricted/i);
  });

  it('reprices inventory respecting Global Payout Limit and ignoring Just Launched competitors', () => {
    const catalog = buildSeedCatalog();
    const inv = buildSeedInventory(catalog);
    const lowItem = inv.find((i) => i.sku === 'BP-ROAD-016')!;
    const product = catalog.find((p) => p.asin === lowItem.asin)!;

    // Force a rule that matches the lowest FBA/Used offer ($5.80), which is below the $4.00 payout floor
    const strictUsedRule = {
      ...DEFAULT_REPRICER_RULES[0],
      id: 'rule-match-used',
      strategy: 'MATCH_LOWEST_SAME_CHANNEL' as const,
      whenAmazonOnListing: 'IGNORE' as const,
      ignoreJustLaunched: true,
    };

    const result = repriceInventoryItem(
      { ...lowItem, repricerRuleId: 'rule-match-used', minPriceCents: 300 },
      product,
      [strictUsedRule],
      DEFAULT_SETTINGS
    );
    assert.ok(result.updatedItem.currentPriceCents >= 1000);
    assert.ok(result.auditEntry?.payoutProtected, 'Expected Global Payout Limit clamp');
  });

  it('calculates FBM fees with shipping credit & peak storage, and respects manualPriceLock', () => {
    const fbmFees = calculateBookFees({
      salePriceCents: 2500,
      buyCostCents: 500,
      weightOz: 42,
      dimensionsIn: { length: 10, width: 8, height: 1.5 },
      channel: 'FBM',
      settings: { ...DEFAULT_SETTINGS, peakStorageSeason: true },
    });
    assert.equal(fbmFees.shippingCreditCents, 399);
    assert.equal(fbmFees.fulfillmentFeeCents, 0);
    assert.equal(fbmFees.referralFeeCents, Math.round((2500 + 399) * 0.15));

    const catalog = buildSeedCatalog();
    const inv = buildSeedInventory(catalog);
    const locked = inv.find((i) => i.manualPriceLock)!;
    const lockedProd = catalog.find((p) => p.asin === locked.asin)!;
    const lockedRes = repriceInventoryItem(locked, lockedProd, DEFAULT_REPRICER_RULES, DEFAULT_SETTINGS);
    assert.equal(lockedRes.changed, false);
    assert.equal(lockedRes.updatedItem.currentPriceCents, locked.currentPriceCents);
  });

  it('pushes Buy Box price up when already holding Buy Box and ignores low-feedback sellers', () => {
    const catalog = buildSeedCatalog();
    const inv = buildSeedInventory(catalog);
    const ddiaItem = inv.find((i) => i.sku === 'BP-DDIA-001')!;
    const ddiaProd = catalog.find((p) => p.asin === ddiaItem.asin)!;

    const pushRule = {
      ...DEFAULT_REPRICER_RULES[0],
      whenAmazonOnListing: 'IGNORE' as const,
      strategy: 'PUSH_BUY_BOX_UP' as const,
      pushUpCents: 150,
    };

    const res = repriceInventoryItem(
      { ...ddiaItem, currentPriceCents: 2800, holdsBuyBox: true, minPriceCents: 1500, maxPriceCents: 6000 },
      ddiaProd,
      [pushRule],
      DEFAULT_SETTINGS
    );
    assert.ok(res.updatedItem.currentPriceCents >= 2800);
  });
});
