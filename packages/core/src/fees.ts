import type { FeeBreakdown, FulfillmentChannel, AppSettings } from './types.js';

export const BOOK_REFERRAL_FEE_RATE = 0.15;
export const BMVD_CLOSING_FEE_CENTS = 180; // $1.80 flat closing fee per media item

/**
 * Computes Amazon FBA fulfillment fee in cents based on standard US media size & weight tiers.
 * Accounts for packaging tare weight (~2 oz for small/standard books).
 */
export function calculateFbaFulfillmentFeeCents(
  weightOz: number,
  dimensionsIn: { length: number; width: number; height: number }
): number {
  const shippingWeightOz = Math.max(1, weightOz + 2);
  const sortedDims = [dimensionsIn.length, dimensionsIn.width, dimensionsIn.height].sort((a, b) => b - a);
  const isSmallStandard =
    shippingWeightOz <= 16 &&
    sortedDims[0] <= 15 &&
    sortedDims[1] <= 12 &&
    sortedDims[2] <= 0.75;

  if (isSmallStandard) {
    if (shippingWeightOz <= 4) return 306;
    if (shippingWeightOz <= 8) return 322;
    if (shippingWeightOz <= 12) return 338;
    return 358;
  }

  // Large Standard-Size brackets
  if (shippingWeightOz <= 4) return 368;
  if (shippingWeightOz <= 8) return 390;
  if (shippingWeightOz <= 12) return 415;
  if (shippingWeightOz <= 16) return 455;
  if (shippingWeightOz <= 20) return 499;
  if (shippingWeightOz <= 24) return 537;
  if (shippingWeightOz <= 28) return 552;
  if (shippingWeightOz <= 32) return 577;
  if (shippingWeightOz <= 36) return 587;
  if (shippingWeightOz <= 40) return 605;
  if (shippingWeightOz <= 44) return 621;
  if (shippingWeightOz <= 48) return 662;

  const extraQuarterPounds = Math.ceil((shippingWeightOz - 48) / 4);
  return 692 + extraQuarterPounds * 8;
}

export function calculateMonthlyStorageCents(
  dimensionsIn: { length: number; width: number; height: number },
  peakSeason: boolean
): number {
  const cubicFeet = Math.max(
    0.02,
    (dimensionsIn.length * dimensionsIn.width * dimensionsIn.height) / 1728
  );
  const rateCentsPerCuFt = peakSeason ? 240 : 78; // $2.40 peak Oct-Dec vs $0.78 Jan-Sep
  return Math.max(2, Math.round(cubicFeet * rateCentsPerCuFt));
}

export interface FeeCalcInput {
  salePriceCents: number;
  buyCostCents: number;
  weightOz: number;
  dimensionsIn?: { length: number; width: number; height: number };
  channel: FulfillmentChannel;
  settings: Pick<
    AppSettings,
    | 'inboundPerLbCents'
    | 'prepFeeCents'
    | 'fbmShippingChargeCents'
    | 'fbmShippingCostCents'
    | 'peakStorageSeason'
  >;
}

export function calculateBookFees(input: FeeCalcInput): FeeBreakdown {
  const dims = input.dimensionsIn ?? { length: 9, width: 6, height: 1 };
  const salePriceCents = Math.max(0, Math.round(input.salePriceCents));
  const shippingCreditCents =
    input.channel === 'FBM' ? Math.max(0, input.settings.fbmShippingChargeCents) : 0;
  const totalBuyerPaymentCents = salePriceCents + shippingCreditCents;

  const referralFeeCents = Math.round(totalBuyerPaymentCents * BOOK_REFERRAL_FEE_RATE);
  const closingFeeCents = BMVD_CLOSING_FEE_CENTS;
  const fulfillmentFeeCents =
    input.channel === 'FBA' ? calculateFbaFulfillmentFeeCents(input.weightOz, dims) : 0;
  const storageEstCents =
    input.channel === 'FBA'
      ? calculateMonthlyStorageCents(dims, input.settings.peakStorageSeason)
      : 0;

  const totalAmazonFeesCents =
    referralFeeCents + closingFeeCents + fulfillmentFeeCents + storageEstCents;

  const inboundCostCents =
    input.channel === 'FBA'
      ? Math.round((Math.max(1, input.weightOz) / 16) * input.settings.inboundPerLbCents)
      : 0;
  const prepFeeCents = input.channel === 'FBA' ? input.settings.prepFeeCents : 0;
  const fbmShippingCostCents =
    input.channel === 'FBM' ? input.settings.fbmShippingCostCents : 0;

  const netPayoutCents = totalBuyerPaymentCents - totalAmazonFeesCents;
  const netProfitCents =
    netPayoutCents - input.buyCostCents - inboundCostCents - prepFeeCents - fbmShippingCostCents;

  const totalCapitalAtRisk =
    input.buyCostCents + inboundCostCents + prepFeeCents + fbmShippingCostCents;
  const roiPct =
    totalCapitalAtRisk > 0
      ? Math.round((netProfitCents / totalCapitalAtRisk) * 1000) / 10
      : netProfitCents > 0
        ? 100
        : 0;
  const marginPct =
    totalBuyerPaymentCents > 0
      ? Math.round((netProfitCents / totalBuyerPaymentCents) * 1000) / 10
      : 0;

  const fixedAmazonCosts = closingFeeCents + fulfillmentFeeCents + storageEstCents;
  const fixedSellerCosts =
    input.buyCostCents + inboundCostCents + prepFeeCents + fbmShippingCostCents;
  const breakevenPriceCents = Math.max(
    100,
    Math.ceil(
      (fixedAmazonCosts + fixedSellerCosts - (1 - BOOK_REFERRAL_FEE_RATE) * shippingCreditCents) /
        (1 - BOOK_REFERRAL_FEE_RATE)
    )
  );

  return {
    salePriceCents,
    shippingCreditCents,
    referralFeeCents,
    closingFeeCents,
    fulfillmentFeeCents,
    fbmShippingCostCents,
    storageEstCents,
    inboundCostCents,
    prepFeeCents,
    buyCostCents: input.buyCostCents,
    totalAmazonFeesCents,
    netPayoutCents,
    netProfitCents,
    roiPct,
    marginPct,
    breakevenPriceCents,
  };
}

/**
 * Solves for the minimum list price required so that:
 *   netPayoutCents >= targetMinPayoutCents
 * Used by Bookz Pro's Global Payout Limit safeguard.
 */
export function solveFloorPriceForMinPayout(
  targetMinPayoutCents: number,
  params: Omit<FeeCalcInput, 'salePriceCents' | 'buyCostCents'>
): number {
  const dims = params.dimensionsIn ?? { length: 9, width: 6, height: 1 };
  const shippingCredit = params.channel === 'FBM' ? params.settings.fbmShippingChargeCents : 0;
  const fbaFee =
    params.channel === 'FBA' ? calculateFbaFulfillmentFeeCents(params.weightOz, dims) : 0;
  const storage =
    params.channel === 'FBA'
      ? calculateMonthlyStorageCents(dims, params.settings.peakStorageSeason)
      : 0;
  const fixedAmazonFees = BMVD_CLOSING_FEE_CENTS + fbaFee + storage;
  const denom = 1 - BOOK_REFERRAL_FEE_RATE;
  const rawPrice = Math.ceil((targetMinPayoutCents + fixedAmazonFees - denom * shippingCredit) / denom);
  return Math.max(199, rawPrice);
}
