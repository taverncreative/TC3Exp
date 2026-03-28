import type { PricingTier } from '../types/schema';

/**
 * Returns the unit price in pence for a given quantity based on pricing tiers.
 * Finds the highest-min_quantity tier where quantity >= min_quantity.
 */
export function getPriceForQuantity(
  quantity: number,
  tiers: PricingTier[]
): number {
  const sorted = [...tiers].sort((a, b) => a.min_quantity - b.min_quantity);
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (quantity >= sorted[i].min_quantity) {
      return sorted[i].unit_price_pence;
    }
  }
  return sorted[0].unit_price_pence;
}
