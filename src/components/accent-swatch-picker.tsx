'use client';

import type { GlobalColourSwatch } from '@/lib/types/schema';

interface AccentSwatchPickerProps {
  swatches: GlobalColourSwatch[];
  selectedId: string;
  onSelect: (swatchId: string, hex: string) => void;
}

export function AccentSwatchPicker({
  swatches,
  selectedId,
  onSelect,
}: AccentSwatchPickerProps) {
  return (
    <div>
      <span className="block text-xs font-medium text-brand-900/60 mb-2">
        Accent Colour
      </span>
      <div className="flex flex-wrap gap-2">
        {swatches.map((swatch) => (
          <button
            key={swatch.id}
            type="button"
            title={swatch.name}
            className={`h-8 w-8 rounded-full transition-all ${
              selectedId === swatch.id
                ? 'ring-2 ring-brand-900 ring-offset-2'
                : 'ring-1 ring-brand-200 hover:ring-brand-900/30'
            }`}
            style={{ backgroundColor: swatch.hex_value }}
            onClick={() => onSelect(swatch.id, swatch.hex_value)}
          />
        ))}
      </div>
    </div>
  );
}
