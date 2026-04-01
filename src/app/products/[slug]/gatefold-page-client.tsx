'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { GatefoldPreview, type GatefoldSide } from '@/components/gatefold-preview';
import { AccentSwatchPicker } from '@/components/accent-swatch-picker';
import { QuantitySelector } from '@/components/quantity-selector';
import { resolveGatefoldLayout } from '@/lib/engine/resolve-gatefold-layout';
import { TimelineEditor } from '@/components/timeline-editor';
import { useCart } from '@/lib/cart-context';
import { getPriceForQuantity } from '@/lib/utils/pricing';
import type {
  CustomerFieldValues,
  EffectiveTemplateState,
  ResolvedLayout,
  PricingTier,
  GlobalColourSwatch,
  ProductTemplateSpec,
} from '@/lib/types/schema';

const DEBOUNCE_MS = 200;

function formatPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}

interface GatefoldPageClientProps {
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

export function GatefoldPageClient({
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
}: GatefoldPageClientProps) {
  const router = useRouter();
  const { addItem } = useCart();

  const [values, setValues] = useState<CustomerFieldValues>(initialValues);
  const [resolved, setResolved] = useState<ResolvedLayout>(initialResolved);
  const [accentSwatchId, setAccentSwatchId] = useState(initialAccentSwatchId);
  const [accentHex, setAccentHex] = useState(initialAccentHex);
  const [quantity, setQuantity] = useState(25);
  const [isResolving, setIsResolving] = useState(false);
  const [previewSide, setPreviewSide] = useState<GatefoldSide>('inside');
  const [activeSection, setActiveSection] = useState<'details' | 'guest' | 'timeline'>('details');

  const requestIdRef = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastResolvedValuesRef = useRef<CustomerFieldValues>(initialValues);
  const lastResolvedAccentRef = useRef(initialAccentHex);

  const triggerResolve = useCallback(
    (nextValues: CustomerFieldValues, nextAccent: string) => {
      clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        const id = ++requestIdRef.current;
        setIsResolving(true);

        resolveGatefoldLayout(effectiveState, nextValues, nextAccent)
          .then((layout) => {
            if (requestIdRef.current === id) {
              setResolved(layout);
              lastResolvedValuesRef.current = nextValues;
              lastResolvedAccentRef.current = nextAccent;
              setIsResolving(false);
            }
          })
          .catch((err) => {
            console.error('[GatefoldPageClient] resolve failed:', err);
            if (requestIdRef.current === id) setIsResolving(false);
          });
      }, DEBOUNCE_MS);
    },
    [effectiveState],
  );

  // Re-resolve after fonts load
  useEffect(() => {
    import('@/components/custom-font-loader')
      .then(({ customFontsReady }) => customFontsReady)
      .then(() => document.fonts.ready)
      .then(() => triggerResolve(values, accentHex));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleValuesChange = useCallback(
    (newValues: CustomerFieldValues) => {
      const merged = { ...values, ...newValues };
      setValues(merged);
      triggerResolve(merged, accentHex);
    },
    [values, accentHex, triggerResolve],
  );

  const handleAccentChange = useCallback(
    (swatchId: string, hex: string) => {
      setAccentSwatchId(swatchId);
      setAccentHex(hex);
      triggerResolve(values, hex);
    },
    [values, triggerResolve],
  );

  const unitPrice = getPriceForQuantity(quantity, pricingTiers);
  const totalPrice = unitPrice ? unitPrice * quantity : null;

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

  return (
    <main className="min-h-screen bg-white">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left: Preview */}
          <div className="lg:sticky lg:top-8 lg:self-start">
            <GatefoldPreview
              productTemplate={productTemplate}
              resolvedLayout={resolved}
              activeSide={previewSide}
              onSideChange={setPreviewSide}
              showFoldLines={previewSide === 'inside'}
              showPanelLabels={previewSide === 'inside'}
            />
            {isResolving && (
              <div className="mt-2 text-xs text-neutral-400 text-center">Updating preview...</div>
            )}
          </div>

          {/* Right: Form */}
          <div className="space-y-6">
            <div>
              <h1 className="text-xl font-semibold text-neutral-900">{dpiName}</h1>
              <p className="text-sm text-neutral-500 mt-1">Gatefold invitation — personalise your design</p>
            </div>

            {/* Section tabs */}
            <div className="flex gap-1 rounded-lg bg-neutral-100 p-0.5">
              {(['details', 'guest', 'timeline'] as const).map((section) => (
                <button
                  key={section}
                  className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    activeSection === section
                      ? 'bg-white text-neutral-900 shadow-sm'
                      : 'text-neutral-500 hover:text-neutral-700'
                  }`}
                  onClick={() => setActiveSection(section)}
                >
                  {section === 'details' ? 'Details' : section === 'guest' ? 'Guest Info' : 'Timeline'}
                </button>
              ))}
            </div>

            {/* Details section */}
            {activeSection === 'details' && (
              <div className="space-y-4">
                {/* Names */}
                <div>
                  <label className="text-xs font-medium text-neutral-600">Names</label>
                  <div className="grid grid-cols-2 gap-2 mt-1">
                    <input
                      type="text"
                      className="rounded border border-neutral-200 px-3 py-2 text-sm"
                      placeholder="First name"
                      value={(values.couple_names as { name1: string })?.name1 ?? ''}
                      onChange={(e) => handleValuesChange({
                        couple_names: { ...(values.couple_names as { name1: string; name2: string; connector: string }), name1: e.target.value },
                        wording_names: { ...(values.wording_names as { name1: string; name2: string; connector: string }), name1: e.target.value },
                      })}
                    />
                    <input
                      type="text"
                      className="rounded border border-neutral-200 px-3 py-2 text-sm"
                      placeholder="Second name"
                      value={(values.couple_names as { name2: string })?.name2 ?? ''}
                      onChange={(e) => handleValuesChange({
                        couple_names: { ...(values.couple_names as { name1: string; name2: string; connector: string }), name2: e.target.value },
                        wording_names: { ...(values.wording_names as { name1: string; name2: string; connector: string }), name2: e.target.value },
                      })}
                    />
                  </div>
                </div>

                {/* Date */}
                <div>
                  <label className="text-xs font-medium text-neutral-600">Wedding Date</label>
                  <input
                    type="date"
                    className="w-full mt-1 rounded border border-neutral-200 px-3 py-2 text-sm"
                    value={(values.event_date as string) ?? ''}
                    onChange={(e) => handleValuesChange({ event_date: e.target.value })}
                  />
                </div>

                {/* Venue */}
                <div>
                  <label className="text-xs font-medium text-neutral-600">Venue</label>
                  <input
                    type="text"
                    className="w-full mt-1 rounded border border-neutral-200 px-3 py-2 text-sm"
                    placeholder="Venue name"
                    value={(values.venue_name as string) ?? ''}
                    onChange={(e) => handleValuesChange({ venue_name: e.target.value })}
                  />
                </div>

                {/* Invitation wording */}
                <div>
                  <label className="text-xs font-medium text-neutral-600">Invitation Heading</label>
                  <input
                    type="text"
                    className="w-full mt-1 rounded border border-neutral-200 px-3 py-2 text-sm"
                    placeholder="Together with their families"
                    value={(values.wording_heading as string) ?? ''}
                    onChange={(e) => handleValuesChange({ wording_heading: e.target.value })}
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-neutral-600">Invitation Wording</label>
                  <textarea
                    className="w-full mt-1 rounded border border-neutral-200 px-3 py-2 text-sm"
                    rows={5}
                    placeholder="Request the pleasure of your company..."
                    value={(values.wording_body as string) ?? ''}
                    onChange={(e) => handleValuesChange({ wording_body: e.target.value })}
                  />
                </div>
              </div>
            )}

            {/* Guest info section */}
            {activeSection === 'guest' && (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-neutral-600">Section Heading</label>
                  <input
                    type="text"
                    className="w-full mt-1 rounded border border-neutral-200 px-3 py-2 text-sm"
                    placeholder="Guest Information"
                    value={(values.guest_section_heading as string) ?? ''}
                    onChange={(e) => handleValuesChange({ guest_section_heading: e.target.value })}
                  />
                </div>

                <GuestInfoCustomerEditor
                  values={values}
                  onChange={handleValuesChange}
                />
              </div>
            )}

            {/* Timeline section */}
            {activeSection === 'timeline' && (
              <TimelineEditor
                values={values}
                onChange={handleValuesChange}
              />
            )}

            {/* Accent colour */}
            <div>
              <label className="text-xs font-medium text-neutral-600">Accent Colour</label>
              <div className="mt-2">
                <AccentSwatchPicker
                  swatches={swatches}
                  selectedId={accentSwatchId}
                  onSelect={handleAccentChange}
                />
              </div>
            </div>

            {/* Quantity + price */}
            <div className="border-t border-neutral-100 pt-4 space-y-4">
              <QuantitySelector
                quantity={quantity}
                onChange={setQuantity}
                tiers={pricingTiers}
              />

              {totalPrice && (
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-neutral-500">Total</span>
                  <span className="text-lg font-semibold text-neutral-900">{formatPence(totalPrice)}</span>
                </div>
              )}

              <button
                onClick={handleAddToCart}
                className="w-full py-3 rounded-lg bg-neutral-900 text-white text-sm font-medium hover:bg-neutral-800 transition-colors"
              >
                Add to Cart
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

// =============================================================================
// GUEST INFO CUSTOMER EDITOR
// =============================================================================

function GuestInfoCustomerEditor({
  values,
  onChange,
}: {
  values: CustomerFieldValues;
  onChange: (newValues: CustomerFieldValues) => void;
}) {
  let itemCount = 0;
  for (let i = 0; i < 8; i++) {
    if (typeof values[`guest_info_header_${i}`] === 'string' || typeof values[`guest_info_body_${i}`] === 'string') {
      itemCount = i + 1;
    }
  }

  return (
    <div className="space-y-3">
      {Array.from({ length: itemCount }, (_, i) => (
        <div key={i} className="space-y-1">
          <input
            type="text"
            className="w-full rounded border border-neutral-200 px-3 py-2 text-sm"
            placeholder="Heading"
            value={(values[`guest_info_header_${i}`] as string) ?? ''}
            onChange={(e) => onChange({ [`guest_info_header_${i}`]: e.target.value })}
          />
          <textarea
            className="w-full rounded border border-neutral-200 px-3 py-2 text-sm"
            rows={2}
            placeholder="Details"
            value={(values[`guest_info_body_${i}`] as string) ?? ''}
            onChange={(e) => onChange({ [`guest_info_body_${i}`]: e.target.value })}
          />
        </div>
      ))}

      {itemCount < 8 && (
        <button
          className="w-full py-1.5 text-xs text-neutral-500 border border-dashed border-neutral-200 rounded hover:bg-neutral-50"
          onClick={() => onChange({
            [`guest_info_header_${itemCount}`]: '',
            [`guest_info_body_${itemCount}`]: '',
          })}
        >
          + Add item
        </button>
      )}
    </div>
  );
}
