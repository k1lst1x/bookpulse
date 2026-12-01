import { calculateBookFees } from './fees.js';
import type {
  AppSettings,
  BookProduct,
  FulfillmentChannel,
  TriggerCondition,
  TriggerEvaluation,
} from './types.js';

export interface EvaluateTriggerOverrides {
  buyCostCents?: number;
  channel?: FulfillmentChannel;
  condition?: 'NEW' | 'USED';
  customListPriceCents?: number;
}

/**
 * Evaluates a scanned book against Top-Tier Triggers (Bookzy methodology).
 * Compares 6mo ASR, Sold Days, 6mo Avg Buy Box, Amazon presence, Restrictions, and Net Profit/ROI.
 */
export function evaluateTriggers(
  product: BookProduct,
  triggers: TriggerCondition[],
  settings: AppSettings,
  overrides: EvaluateTriggerOverrides = {}
): TriggerEvaluation {
  const buyCostCents = overrides.buyCostCents ?? settings.defaultBuyCostCents;
  const channel: FulfillmentChannel = overrides.channel ?? 'FBA';
  const condition = overrides.condition ?? 'USED';

  const latest = product.series[product.series.length - 1];
  const liveUsed =
    product.offers
      .filter((o) => o.condition !== 'NEW' && o.channel === channel)
      .sort((a, b) => a.priceCents + a.shippingCents - (b.priceCents + b.shippingCents))[0]
      ?.priceCents ??
    latest?.usedCents ??
    product.avgBuyBoxUsed6mCents;
  const liveNew =
    product.offers
      .filter((o) => o.condition === 'NEW' && o.channel === channel)
      .sort((a, b) => a.priceCents + a.shippingCents - (b.priceCents + b.shippingCents))[0]
      ?.priceCents ??
    latest?.newCents ??
    product.avgBuyBoxNew6mCents;

  // Bookzy blends live channel price with 6-month average Buy Box to avoid outlier price traps
  const benchmarkPriceCents =
    overrides.customListPriceCents ??
    (condition === 'NEW'
      ? Math.round((liveNew + product.avgBuyBoxNew6mCents) / 2)
      : Math.round((liveUsed + product.avgBuyBoxUsed6mCents) / 2));

  const fees = calculateBookFees({
    salePriceCents: benchmarkPriceCents,
    buyCostCents,
    weightOz: product.weightOz,
    dimensionsIn: product.dimensionsIn,
    channel,
    settings,
  });

  const isRestricted =
    condition === 'NEW' ? product.restrictions.newRestricted : product.restrictions.usedRestricted;
  const amazonIsOnListing = product.offers.some((o) => o.isAmazon);

  if (isRestricted) {
    return {
      verdict: 'REJECT',
      matchedRuleName: 'Account Restriction Guard',
      reasons: [
        `ASIN restricted for ${condition} condition (${product.restrictions.reasonCode ?? 'APPROVAL_REQUIRED'})`,
      ],
      recommendedListPriceCents: benchmarkPriceCents,
      fees,
    };
  }

  const activeTriggers = triggers.filter(
    (t) => t.enabled && t.targetChannel === channel && t.targetCondition === condition
  );

  for (const rule of activeTriggers) {
    const reasons: string[] = [];
    const rankPass = product.asr6m >= rule.minRank && product.asr6m <= rule.maxRank;
    const soldDaysPass = product.soldDays6m >= rule.minSoldDays6m;
    const profitPass = fees.netProfitCents >= rule.minProfitCents;
    const roiPass = fees.roiPct >= rule.minRoiPct;
    const costPass = buyCostCents <= rule.maxBuyCostCents;
    const amazonPass = rule.allowAmazonOnListing || !amazonIsOnListing;

    if (rankPass && soldDaysPass && profitPass && roiPass && costPass && amazonPass) {
      reasons.push(`Matched rule "${rule.name}"`);
      reasons.push(`6mo ASR ${product.asr6m.toLocaleString()} within limit (${rule.maxRank.toLocaleString()})`);
      reasons.push(`Sold Days: ${product.soldDays6m}d >= ${rule.minSoldDays6m}d`);
      reasons.push(
        `Net Profit $${(fees.netProfitCents / 100).toFixed(2)} (${fees.roiPct}% ROI) at $${(benchmarkPriceCents / 100).toFixed(2)}`
      );
      return {
        verdict: rule.verdictOnMatch,
        matchedRuleName: rule.name,
        reasons,
        recommendedListPriceCents: benchmarkPriceCents,
        fees,
      };
    }
  }

  // Fallback diagnostic explanation when no buy trigger matched
  const failReasons: string[] = [];
  if (fees.netProfitCents <= 0) {
    failReasons.push(`Negative profit ($${(fees.netProfitCents / 100).toFixed(2)}) after $1.80 closing + FBA fees`);
  } else if (fees.netProfitCents < 300) {
    failReasons.push(`Thin margin ($${(fees.netProfitCents / 100).toFixed(2)}) below target profit threshold`);
  }
  if (product.soldDays6m < 5) {
    failReasons.push(`Low velocity: only ${product.soldDays6m} Sold Days in last 6 months`);
  }
  if (product.asr6m > 1_200_000) {
    failReasons.push(`High 6mo ASR (${product.asr6m.toLocaleString()}) indicates slow turnover`);
  }
  if (amazonIsOnListing) {
    failReasons.push('Amazon is directly competing on this listing');
  }

  return {
    verdict: fees.netProfitCents >= 150 && product.soldDays6m >= 4 ? 'HOLD' : 'REJECT',
    matchedRuleName: 'No Trigger Matched',
    reasons: failReasons.length > 0 ? failReasons : ['Did not satisfy any active trigger criteria'],
    recommendedListPriceCents: benchmarkPriceCents,
    fees,
  };
}
