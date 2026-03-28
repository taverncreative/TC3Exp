'use client';

import type { PricingTier } from '@/lib/types/schema';
import { getPriceForQuantity } from '@/lib/utils/pricing';

interface QuantitySelectorProps {
  tiers: PricingTier[];
  quantity: number;
  onChange: (quantity: number) => void;
}

export function QuantitySelector({
  tiers,
  quantity,
  onChange,
}: QuantitySelectorProps) {
  const unitPricePence = getPriceForQuantity(quantity, tiers);
  const totalPence = unitPricePence * quantity;

  return (
    <div className="space-y-3">
      <div>
        <span className="block text-xs font-medium text-brand-900/60 mb-1">
          Quantity
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="h-10 w-10 rounded-lg border border-brand-200 flex items-center justify-center text-brand-900/60 hover:border-brand-900/30 transition-colors"
            onClick={() => onChange(Math.max(1, quantity - (quantity >= 25 ? 25 : 1)))}
          >
            -
          </button>
          <input
            type="number"
            min={1}
            className="h-10 w-20 rounded-lg border border-brand-200 bg-white text-center text-sm font-medium text-brand-900 focus:outline-none focus:ring-2 focus:ring-brand-900/10"
            value={quantity}
            onChange={(e) => {
              const val = parseInt(e.target.value, 10);
              if (!isNaN(val) && val >= 1) onChange(val);
            }}
          />
          <button
            type="button"
            className="h-10 w-10 rounded-lg border border-brand-200 flex items-center justify-center text-brand-900/60 hover:border-brand-900/30 transition-colors"
            onClick={() => onChange(quantity + (quantity >= 25 ? 25 : 1))}
          >
            +
          </button>
        </div>
      </div>

      <div className="flex items-baseline justify-between">
        <span className="text-xs text-brand-900/50">
          {formatPence(unitPricePence)} each
        </span>
        <span className="text-lg font-medium text-brand-900">
          {formatPence(totalPence)}
        </span>
      </div>
    </div>
  );
}

function formatPence(pence: number): string {
  const pounds = pence / 100;
  return `£${pounds.toFixed(2)}`;
}
