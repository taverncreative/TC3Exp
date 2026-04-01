'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArtboardPreview, type ArtboardSide } from '@/components/artboard-preview';
import { AccentSwatchPicker } from '@/components/accent-swatch-picker';
import { QuantitySelector } from '@/components/quantity-selector';
import { resolveCustomLayout } from '@/lib/engine/resolve-custom-layout';
import { derivePanels } from '@/lib/engine/derive-panels';
import { useCart } from '@/lib/cart-context';
import { getPriceForQuantity } from '@/lib/utils/pricing';
import type {
  CustomerFieldValues,
  EffectiveTemplateState,
  ResolvedLayout,
  PricingTier,
  GlobalColourSwatch,
  ProductTemplateSpec,
  FoldLineSpec,
} from '@/lib/types/schema';

// =============================================================================
// PROPS
// =============================================================================

interface CustomArtboardPageClientProps {
  effectiveState: EffectiveTemplateState;
  initialValues: CustomerFieldValues;
  initialResolved: ResolvedLayout;
  accentHex: string;
  dpiId: string;
  dpiName: string;
  dpiSlug: string;
  accentSwatchId: string;
  pricingTiers: PricingTier[];
  swatches: GlobalColourSwatch[];
  productTemplate: ProductTemplateSpec;
}

// =============================================================================
// COMPONENT
// =============================================================================

export function CustomArtboardPageClient({
  effectiveState,
  initialValues,
  initialResolved,
  accentHex: initialAccentHex,
  dpiId,
  dpiName,
  dpiSlug,
  accentSwatchId: initialAccentSwatchId,
  pricingTiers,
  swatches,
  productTemplate,
}: CustomArtboardPageClientProps) {
  const router = useRouter();
  const { addItem } = useCart();

  const [values, setValues] = useState<CustomerFieldValues>(initialValues);
  const [resolved, setResolved] = useState<ResolvedLayout>(initialResolved);
  const [accentHex, setAccentHex] = useState(initialAccentHex);
  const [accentSwatchId, setAccentSwatchId] = useState(initialAccentSwatchId);
  const [quantity, setQuantity] = useState(pricingTiers[0]?.min_quantity ?? 25);
  const [activeSide, setActiveSide] = useState<ArtboardSide>('front');

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const foldLines: FoldLineSpec[] = productTemplate.fold_lines ?? [];
  const panels = derivePanels(productTemplate.width_mm, productTemplate.height_mm, foldLines);
  const twoSided = productTemplate.two_sided ?? false;

  const unitPrice = getPriceForQuantity(quantity, pricingTiers);

  // Debounced resolve
  const triggerResolve = useCallback(
    (newValues: CustomerFieldValues, hex: string) => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(async () => {
        const result = await resolveCustomLayout(
          effectiveState, newValues, hex, foldLines,
        );
        setResolved(result);
      }, 200);
    },
    [effectiveState, foldLines],
  );

  // Clean up debounce on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handleValueChange = useCallback(
    (key: string, value: string) => {
      setValues((prev) => {
        const next = { ...prev, [key]: value };
        triggerResolve(next, accentHex);
        return next;
      });
    },
    [accentHex, triggerResolve],
  );

  const handleAccentChange = useCallback(
    (swatchId: string, hex: string) => {
      setAccentSwatchId(swatchId);
      setAccentHex(hex);
      triggerResolve(values, hex);
    },
    [values, triggerResolve],
  );

  const handleAddToCart = useCallback(() => {
    if (!unitPrice) return;
    addItem({
      id: crypto.randomUUID(),
      dpiId,
      dpiSlug,
      dpiName,
      quantity,
      unitPricePence: unitPrice,
      accentSwatchId,
      accentHex,
      personalisationData: values,
      previewImageUrl: null,
    });
    router.push('/cart');
  }, [dpiId, dpiSlug, dpiName, quantity, unitPrice, accentSwatchId, accentHex, values, addItem, router]);

  // Get visible fields for the form
  const visibleFields = effectiveState.fields.filter(
    (f) => !f.is_hidden && !f.is_removed && f.field_type !== 'static_copy',
  );

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-lg font-semibold text-neutral-800 mb-6">{dpiName}</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Left: Form */}
        <div className="space-y-6">
          {/* Field inputs */}
          <div className="space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Details</h2>
            {visibleFields.map((field) => {
              if (field.field_type === 'paired_names') {
                const pnv = values[field.field_key];
                const name1 = typeof pnv === 'object' && pnv && 'name1' in pnv ? (pnv as { name1: string }).name1 : '';
                const name2 = typeof pnv === 'object' && pnv && 'name2' in pnv ? (pnv as { name2: string }).name2 : '';
                return (
                  <div key={field.field_key} className="space-y-2">
                    <label className="text-xs text-neutral-600 font-medium">{field.label}</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={name1}
                        onChange={(e) => {
                          const prev = values[field.field_key];
                          const current = typeof prev === 'object' && prev ? prev as unknown as Record<string, string> : { name1: '', name2: '', connector: '&' };
                          handleValueChange(field.field_key, JSON.stringify({ ...current, name1: e.target.value }));
                        }}
                        placeholder="Name 1"
                        className="flex-1 rounded border border-neutral-300 px-3 py-2 text-sm"
                      />
                      <input
                        type="text"
                        value={name2}
                        onChange={(e) => {
                          const prev = values[field.field_key];
                          const current = typeof prev === 'object' && prev ? prev as unknown as Record<string, string> : { name1: '', name2: '', connector: '&' };
                          handleValueChange(field.field_key, JSON.stringify({ ...current, name2: e.target.value }));
                        }}
                        placeholder="Name 2"
                        className="flex-1 rounded border border-neutral-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                );
              }

              if (field.field_type === 'textarea') {
                return (
                  <div key={field.field_key}>
                    <label className="text-xs text-neutral-600 font-medium block mb-1">{field.label}</label>
                    <textarea
                      value={(values[field.field_key] as string) ?? ''}
                      onChange={(e) => handleValueChange(field.field_key, e.target.value)}
                      placeholder={field.placeholder ?? ''}
                      rows={3}
                      className="w-full rounded border border-neutral-300 px-3 py-2 text-sm resize-none"
                    />
                  </div>
                );
              }

              return (
                <div key={field.field_key}>
                  <label className="text-xs text-neutral-600 font-medium block mb-1">{field.label}</label>
                  <input
                    type={field.field_type === 'date' ? 'date' : 'text'}
                    value={(values[field.field_key] as string) ?? ''}
                    onChange={(e) => handleValueChange(field.field_key, e.target.value)}
                    placeholder={field.placeholder ?? ''}
                    className="w-full rounded border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>
              );
            })}
          </div>

          {/* Accent colour */}
          {swatches.length > 0 && (
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">Accent Colour</h2>
              <AccentSwatchPicker
                swatches={swatches}
                selectedId={accentSwatchId}
                onSelect={handleAccentChange}
              />
            </div>
          )}

          {/* Quantity + price */}
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">Quantity</h2>
            <QuantitySelector
              tiers={pricingTiers}
              quantity={quantity}
              onChange={setQuantity}
            />
            {unitPrice && (
              <p className="text-sm text-neutral-700 mt-2">
                {quantity} x {(unitPrice / 100).toFixed(2)} = <strong>{((unitPrice * quantity) / 100).toFixed(2)}</strong>
              </p>
            )}
          </div>

          {/* Add to cart */}
          <button
            onClick={handleAddToCart}
            disabled={!unitPrice}
            className="w-full rounded bg-neutral-900 px-4 py-3 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            Add to Cart
          </button>
        </div>

        {/* Right: Preview */}
        <div className="space-y-3">
          {twoSided && (
            <div className="flex gap-2">
              <button
                onClick={() => setActiveSide('front')}
                className={`px-3 py-1.5 text-xs font-medium rounded ${
                  activeSide === 'front' ? 'bg-neutral-900 text-white' : 'bg-neutral-200 text-neutral-600'
                }`}
              >
                Front
              </button>
              <button
                onClick={() => setActiveSide('back')}
                className={`px-3 py-1.5 text-xs font-medium rounded ${
                  activeSide === 'back' ? 'bg-neutral-900 text-white' : 'bg-neutral-200 text-neutral-600'
                }`}
              >
                Back
              </button>
            </div>
          )}

          <ArtboardPreview
            widthMm={productTemplate.width_mm}
            heightMm={productTemplate.height_mm}
            foldLines={foldLines}
            panels={panels}
            resolvedLayout={resolved}
            activeSide={activeSide}
            showPanelLabels={false}
          />
        </div>
      </div>
    </div>
  );
}
