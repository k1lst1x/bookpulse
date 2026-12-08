import { calculateBookFees, solveFloorPriceForMinPayout } from './fees.js';
import type {
  AppSettings,
  BookProduct,
  InventoryItem,
  ProductOffer,
  RepriceAuditEntry,
  RepricerRule,
  SkuHealthTag,
} from './types.js';

export interface RepriceResult {
  updatedItem: InventoryItem;
  auditEntry: RepriceAuditEntry | null;
  changed: boolean;
}

function selectTargetRule(item: InventoryItem, rules: RepricerRule[]): RepricerRule | null {
  const byId = rules.find((r) => r.id === item.repricerRuleId && r.enabled);
  if (byId) return byId;
  return (
    rules.find((r) => r.enabled && item.asr6m >= r.asrMin && item.asr6m <= r.asrMax) ??
    rules.find((r) => r.enabled) ??
    null
  );
}

function filterValidCompetitors(offers: ProductOffer[], rule: RepricerRule): ProductOffer[] {
  return offers.filter((offer) => {
    if (offer.isAmazon && rule.whenAmazonOnListing === 'IGNORE') return false;
    if (!offer.isAmazon) {
      if (rule.ignoreJustLaunched && offer.isJustLaunched) return false;
      if (offer.feedbackRating < rule.ignoreFeedbackBelowPct) return false;
      if (offer.feedbackCount < rule.ignoreFeedbackCountBelow) return false;
    }
    return true;
  });
}

export function computeHealthTags(
  item: InventoryItem,
  payoutFloorCents: number,
  product: BookProduct | undefined
): SkuHealthTag[] {
  const tags: SkuHealthTag[] = [];
  if (item.holdsBuyBox) tags.push('WINNING_BUY_BOX');
  if (item.currentPriceCents < payoutFloorCents) tags.push('BELOW_PAYOUT_LIMIT');
  if (item.maxPriceCents > 0 && item.currentPriceCents > item.maxPriceCents) {
    tags.push('HIGH_PRICE_ALERT');
  }
  if (item.ageDays >= 180) tags.push('AGING_180_PLUS');
  if (item.manualPriceLock) tags.push('MANUAL_LOCK');
  if (
    product &&
    ((item.condition === 'NEW' && product.restrictions.newRestricted) ||
      (item.condition !== 'NEW' && product.restrictions.usedRestricted))
  ) {
    tags.push('RESTRICTED');
  }
  const hasBuyBox = product?.offers.some((o) => o.isBuyBoxWinner) ?? item.holdsBuyBox;
  if (!hasBuyBox) tags.push('SUPPRESSED_BUY_BOX');
  return tags;
}

/**
 * Recomputes SKU health badges consistently with computeDashboardSummary after manual edits,
 * bulk actions, new listings, or Global Payout Limit updates.
 */
export function syncInventoryHealthTags(
  item: InventoryItem,
  product: BookProduct | undefined,
  settings: AppSettings
): InventoryItem {
  const fees = calculateBookFees({
    salePriceCents: item.currentPriceCents,
    buyCostCents: item.buyCostCents,
    weightOz: item.weightOz,
    dimensionsIn: product?.dimensionsIn,
    channel: item.channel,
    settings,
  });
  const payoutSentinel =
    fees.netPayoutCents < settings.globalPayoutLimitCents ? item.currentPriceCents + 1 : 0;
  const tags = computeHealthTags(item, payoutSentinel, product);
  if (
    item.tags.includes('SUPPRESSED_BUY_BOX') &&
    !item.holdsBuyBox &&
    !tags.includes('SUPPRESSED_BUY_BOX')
  ) {
    tags.push('SUPPRESSED_BUY_BOX');
  }
  return { ...item, tags };
}

/**
 * Runs Bookz Pro clean-room repricing logic for a single inventory SKU.
 * Supports Global Payout Limit, ASR velocity tiers, competitor quality filtering,
 * Amazon-present rules, and Buy Box upward optimization.
 */
export function repriceInventoryItem(
  item: InventoryItem,
  product: BookProduct | undefined,
  rules: RepricerRule[],
  settings: AppSettings,
  nowIso = new Date().toISOString()
): RepriceResult {
  const payoutFloorCents = solveFloorPriceForMinPayout(settings.globalPayoutLimitCents, {
    weightOz: item.weightOz,
    dimensionsIn: product?.dimensionsIn,
    channel: item.channel,
    settings,
  });

  if (item.manualPriceLock || item.status === 'REMOVAL_PENDING' || !product) {
    const tags = computeHealthTags(item, payoutFloorCents, product);
    return {
      updatedItem: { ...item, tags },
      auditEntry: null,
      changed: false,
    };
  }

  const rule = selectTargetRule(item, rules);
  if (!rule) {
    const tags = computeHealthTags(item, payoutFloorCents, product);
    return {
      updatedItem: { ...item, tags },
      auditEntry: null,
      changed: false,
    };
  }

  const effectiveFloorCents = rule.respectGlobalPayoutLimit
    ? Math.max(item.minPriceCents, payoutFloorCents)
    : item.minPriceCents;
  const effectiveCeilingCents = Math.max(effectiveFloorCents, item.maxPriceCents);

  const competitors = filterValidCompetitors(product.offers, rule);
  const sameConditionGroup = item.condition === 'NEW' ? 'NEW' : 'USED';
  const matchingOffers = competitors
    .filter((o) => (sameConditionGroup === 'NEW' ? o.condition === 'NEW' : o.condition !== 'NEW'))
    .sort((a, b) => a.priceCents + a.shippingCents - (b.priceCents + b.shippingCents));

  const buyBoxOffer = competitors.find((o) => o.isBuyBoxWinner);
  const lowestFba = matchingOffers.find((o) => o.channel === 'FBA');
  const lowestFbm = matchingOffers.find((o) => o.channel === 'FBM');
  const lowestSameChannel = matchingOffers.find((o) => o.channel === item.channel);

  const totalPrice = (o: ProductOffer) => o.priceCents + o.shippingCents;
  const amazonOffer = competitors.find((o) => o.isAmazon);

  let targetPriceCents = item.currentPriceCents;
  let reason = `Maintained current price under "${rule.name}"`;

  if (amazonOffer && rule.whenAmazonOnListing !== 'IGNORE') {
    const amzPrice = totalPrice(amazonOffer);
    if (rule.whenAmazonOnListing === 'MATCH') {
      targetPriceCents = amzPrice;
      reason = `Matched Amazon direct price ($${(amzPrice / 100).toFixed(2)})`;
    } else if (rule.whenAmazonOnListing === 'UNDERCUT') {
      targetPriceCents = amzPrice - rule.beatByCents;
      reason = `Undercut Amazon direct by $${(rule.beatByCents / 100).toFixed(2)}`;
    } else if (rule.whenAmazonOnListing === 'GO_ABOVE') {
      targetPriceCents = amzPrice + Math.max(100, rule.pushUpCents);
      reason = `Priced above Amazon direct ($${(amzPrice / 100).toFixed(2)}) to preserve margin`;
    }
  } else {
    switch (rule.strategy) {
      case 'PUSH_BUY_BOX_UP': {
        if (item.holdsBuyBox && matchingOffers.length > 1) {
          const nextCompetitor = matchingOffers.find((o) => totalPrice(o) > item.currentPriceCents);
          if (nextCompetitor) {
            targetPriceCents = Math.min(
              totalPrice(nextCompetitor) - 1,
              item.currentPriceCents + rule.pushUpCents
            );
            reason = `Buy Box held — pushed price up toward next offer ($${(totalPrice(nextCompetitor) / 100).toFixed(2)})`;
          }
        } else if (buyBoxOffer) {
          targetPriceCents = totalPrice(buyBoxOffer);
          reason = `Targeted Buy Box at $${(targetPriceCents / 100).toFixed(2)}`;
        }
        break;
      }
      case 'BEAT_BUY_BOX': {
        if (buyBoxOffer) {
          targetPriceCents = totalPrice(buyBoxOffer) - rule.beatByCents;
          reason = `Beat Buy Box ($${(totalPrice(buyBoxOffer) / 100).toFixed(2)}) by $${(rule.beatByCents / 100).toFixed(2)}`;
        } else if (lowestSameChannel) {
          targetPriceCents = totalPrice(lowestSameChannel) - rule.beatByCents;
          reason = `No Buy Box — beat lowest ${item.channel} offer by $${(rule.beatByCents / 100).toFixed(2)}`;
        }
        break;
      }
      case 'MATCH_BUY_BOX': {
        if (buyBoxOffer) {
          targetPriceCents = totalPrice(buyBoxOffer);
          reason = `Matched Buy Box ($${(targetPriceCents / 100).toFixed(2)})`;
        } else if (lowestSameChannel) {
          targetPriceCents = totalPrice(lowestSameChannel);
          reason = `Matched lowest ${item.channel} offer`;
        }
        break;
      }
      case 'BEAT_LOWEST_FBA': {
        if (lowestFba) {
          targetPriceCents = totalPrice(lowestFba) - rule.beatByCents;
          reason = `Beat lowest FBA ($${(totalPrice(lowestFba) / 100).toFixed(2)}) by $${(rule.beatByCents / 100).toFixed(2)}`;
        }
        break;
      }
      case 'BEAT_LOWEST_FBM': {
        if (lowestFbm) {
          targetPriceCents = totalPrice(lowestFbm) - rule.beatByCents;
          reason = `Beat lowest FBM ($${(totalPrice(lowestFbm) / 100).toFixed(2)}) by $${(rule.beatByCents / 100).toFixed(2)}`;
        }
        break;
      }
      case 'MATCH_LOWEST_SAME_CHANNEL':
      default: {
        if (lowestSameChannel) {
          targetPriceCents = totalPrice(lowestSameChannel);
          reason = `Matched lowest ${item.channel} offer ($${(targetPriceCents / 100).toFixed(2)})`;
        }
        break;
      }
    }
  }

  let payoutProtected = false;
  if (targetPriceCents < effectiveFloorCents) {
    targetPriceCents = effectiveFloorCents;
    if (rule.respectGlobalPayoutLimit && effectiveFloorCents === payoutFloorCents) {
      payoutProtected = true;
      reason += ` · Clamped to Global Payout Limit floor ($${(effectiveFloorCents / 100).toFixed(2)})`;
    } else {
      reason += ` · Clamped to Min Floor ($${(effectiveFloorCents / 100).toFixed(2)})`;
    }
  } else if (targetPriceCents > effectiveCeilingCents) {
    targetPriceCents = effectiveCeilingCents;
    reason += ` · Clamped to Max Ceiling ($${(effectiveCeilingCents / 100).toFixed(2)})`;
  }

  // Simulate Buy Box win outcome after repricing
  const fbaWinnerCeiling = lowestFba ? totalPrice(lowestFba) + 50 : targetPriceCents;
  const nextHoldsBuyBox = buyBoxOffer
    ? targetPriceCents <= totalPrice(buyBoxOffer) + (item.channel === 'FBA' ? 75 : 0)
    : targetPriceCents <= fbaWinnerCeiling;

  const changed = targetPriceCents !== item.currentPriceCents;
  const updatedItem: InventoryItem = {
    ...item,
    currentPriceCents: targetPriceCents,
    holdsBuyBox: nextHoldsBuyBox,
    lastRepricedAt: nowIso,
    tags: [],
  };
  updatedItem.tags = computeHealthTags(updatedItem, payoutFloorCents, product);

  const auditEntry: RepriceAuditEntry | null = changed
    ? {
        id: `rp-${item.sku}-${Date.now()}`,
        sku: item.sku,
        asin: item.asin,
        title: item.title,
        oldPriceCents: item.currentPriceCents,
        newPriceCents: targetPriceCents,
        floorPriceCents: effectiveFloorCents,
        ruleName: rule.name,
        reason,
        payoutProtected,
        timestamp: nowIso,
      }
    : null;

  return { updatedItem, auditEntry, changed };
}
