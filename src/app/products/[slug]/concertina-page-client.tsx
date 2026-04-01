'use client';

import { useState, useRef, useCallback, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ConcertinaForm } from '@/components/concertina-form';
import { ConcertinaPreview } from '@/components/concertina-preview';
import { AccentSwatchPicker } from '@/components/accent-swatch-picker';
import { QuantitySelector } from '@/components/quantity-selector';
import { resolveConcertinaLayout } from '@/lib/engine/resolve-concertina-layout';
import { PANELS } from '@/lib/engine/concertina-config';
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

// ─── Panel validation types ──────────────────────────────────────────────────

export interface PanelWarning {
  panel: number;
  message: string;
  fieldKeys: string[];
}

/** Proximity threshold for clamp detection (mm) */
const CLAMP_EPSILON_MM = 0.5;

/** Panel boundaries — matches engine logic exactly */
function panelForY(yMm: number): number {
  if (yMm < 105) return 1;
  if (yMm < 210) return 2;
  if (yMm < 315) return 3;
  return 4;
}

/** Is the field code-computed (placed by resolver, not DB)? */
function isCodeComputedField(fieldKey: string): boolean {
  return (
    fieldKey.startsWith('timeline_') ||
    fieldKey.startsWith('panel_4_rsvp_')
  );
}

/**
 * Detect code-computed fields near a panel safe zone boundary.
 * A field within CLAMP_EPSILON_MM of a boundary was likely clamped.
 * DB-defined fields (panel 1+2) are never flagged.
 */
function detectClampedFields(layout: ResolvedLayout): PanelWarning[] {
  const panelIssues = new Map<number, string[]>();

  for (const field of layout.front.fields) {
    if (!isCodeComputedField(field.field_key)) continue;

    const panelNum = panelForY(field.resolved_y_mm);
    if (panelNum < 3) continue;

    const panel = PANELS[panelNum - 1];

    const nearTop = Math.abs(field.resolved_y_mm - panel.safe_top_mm) < CLAMP_EPSILON_MM;
    const nearBottom = Math.abs(field.resolved_y_mm - panel.safe_bottom_mm) < CLAMP_EPSILON_MM;

    if (nearTop || nearBottom) {
      const existing = panelIssues.get(panelNum) || [];
      existing.push(field.field_key);
      panelIssues.set(panelNum, existing);
    }
  }

  const warnings: PanelWarning[] = [];
  for (const [panel, fieldKeys] of panelIssues) {
    const msg =
      panel === 3
        ? 'Some timeline items were adjusted to fit the panel'
        : 'Some RSVP elements were repositioned to avoid fold areas';
    warnings.push({ panel, message: msg, fieldKeys });
  }
  return warnings;
}

/** Shallow-compare two CustomerFieldValues objects */
function valuesEqual(a: CustomerFieldValues, b: CustomerFieldValues): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    const va = a[key];
    const vb = b[key];
    if (va === vb) continue;
    if (
      typeof va === 'object' && va !== null &&
      typeof vb === 'object' && vb !== null
    ) {
      if (va.name1 !== vb.name1 || va.name2 !== vb.name2 || va.connector !== vb.connector) {
        return false;
      }
      continue;
    }
    return false;
  }
  return true;
}

function formatPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}

interface ConcertinaPageClientProps {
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

export function ConcertinaPageClient({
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
}: ConcertinaPageClientProps) {
  const router = useRouter();
  const { addItem } = useCart();

  // ── Core state ──────────────────────────────────────────────────────
  const [designing, setDesigning] = useState(false);
  const [values, setValues] = useState<CustomerFieldValues>(initialValues);
  const [resolved, setResolved] = useState<ResolvedLayout>(initialResolved);
  const [accentSwatchId, setAccentSwatchId] = useState(initialAccentSwatchId);
  const [accentHex, setAccentHex] = useState(initialAccentHex);
  const [quantity, setQuantity] = useState(25);
  const [isResolving, setIsResolving] = useState(false);
  const [activePanel, setActivePanel] = useState(1);
  const [desktopZoomed, setDesktopZoomed] = useState(true);
  const [disabledFields, setDisabledFields] = useState<Set<string>>(new Set());

  const toggleField = useCallback((fieldKey: string) => {
    setDisabledFields((prev) => {
      const next = new Set(prev);
      if (next.has(fieldKey)) next.delete(fieldKey);
      else next.add(fieldKey);
      return next;
    });
  }, []);

  const requestIdRef = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastResolvedValuesRef = useRef<CustomerFieldValues>(initialValues);
  const lastResolvedAccentRef = useRef(initialAccentHex);

  // Derive warnings from resolved layout
  const panelWarnings = useMemo(() => detectClampedFields(resolved), [resolved]);
  const clampedFieldKeys = useMemo(
    () => new Set(panelWarnings.flatMap((w) => w.fieldKeys)),
    [panelWarnings],
  );

  const triggerResolve = useCallback(
    (nextValues: CustomerFieldValues, nextAccent: string) => {
      if (
        valuesEqual(nextValues, lastResolvedValuesRef.current) &&
        nextAccent === lastResolvedAccentRef.current
      ) return;

      clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        const id = ++requestIdRef.current;
        setIsResolving(true);

        resolveConcertinaLayout(effectiveState, nextValues, nextAccent)
          .then((layout) => {
            if (requestIdRef.current === id) {
              setResolved(layout);
              lastResolvedValuesRef.current = nextValues;
              lastResolvedAccentRef.current = nextAccent;
              setIsResolving(false);
            }
          })
          .catch((err) => {
            console.error('[ConcertinaPageClient] resolve failed:', err);
            if (requestIdRef.current === id) {
              setIsResolving(false);
            }
          });
      }, DEBOUNCE_MS);
    },
    [effectiveState],
  );

  // Re-resolve after all custom fonts load for accurate text measurement
  useEffect(() => {
    import('@/components/custom-font-loader')
      .then(({ customFontsReady }) => customFontsReady)
      .then(() => document.fonts.ready)
      .then(() => triggerResolve(values, accentHex));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChange = useCallback(
    (next: CustomerFieldValues) => {
      setValues(next);
      triggerResolve(next, accentHex);
    },
    [accentHex, triggerResolve],
  );

  const handleAccentSelect = useCallback(
    (swatchId: string, hex: string) => {
      setAccentSwatchId(swatchId);
      setAccentHex(hex);
      triggerResolve(values, hex);
    },
    [values, triggerResolve],
  );

  const unitPricePence = getPriceForQuantity(quantity, pricingTiers);
  const startingPrice = getPriceForQuantity(1, pricingTiers);

  const handleAddToCart = () => {
    addItem({
      id: crypto.randomUUID(),
      dpiId,
      dpiName,
      dpiSlug,
      quantity,
      unitPricePence,
      accentSwatchId,
      accentHex,
      personalisationData: values,
      previewImageUrl: null,
      reverseEnabled: false,
    });
    router.push('/cart');
  };

  // In info mode, show the preview with sample data; in design mode, live values
  const previewAccent = designing ? accentHex : initialAccentHex;

  return (
    <div className="min-h-screen">
      <main className="max-w-6xl mx-auto px-4 py-4 sm:py-6">
        {/* Product title — hidden in design mode */}
        {!designing && (
          <div className="mb-4">
            <h1 className="text-xl font-medium tracking-tight">{dpiName}</h1>
            <p className="text-sm text-brand-900/50 mt-0.5">
              Concertina Invitation — {productTemplate.width_mm}×{productTemplate.height_mm}mm
            </p>
          </div>
        )}

        <div className="lg:grid lg:grid-cols-5 lg:gap-10">
          {/* Left: Preview — 3/5 on desktop */}
          <div className="lg:col-span-3 lg:sticky lg:top-4 lg:self-start">
            {/* Info mode: compact artboard */}
            {!designing && (
              <div
                className="mx-auto rounded-lg max-w-[220px] sm:max-w-[260px] lg:max-w-xs cursor-pointer"
                onClick={() => setDesigning(true)}
              >
                <ConcertinaPreview
                  productTemplate={effectiveState.product_template}
                  resolvedLayout={resolved}
                  showPanelOverlays={true}
                  showPanelLabels={true}
                  showSafeZones={false}
                  showFoldLines={true}
                />
              </div>
            )}

            {/* Design mode — Mobile: single panel crop */}
            {designing && (
              <div
                className="lg:hidden overflow-hidden rounded-lg"
                style={{ aspectRatio: `${productTemplate.width_mm} / ${productTemplate.height_mm / 4}` }}
              >
                <div
                  style={{
                    transform: `translateY(-${(activePanel - 1) * 25}%)`,
                    transition: 'transform 0.4s ease',
                  }}
                >
                  <ConcertinaPreview
                    productTemplate={effectiveState.product_template}
                    resolvedLayout={resolved}
                    showPanelOverlays={false}
                    showPanelLabels={false}
                    showSafeZones={false}
                    showFoldLines={false}
                    highlightFieldKeys={clampedFieldKeys}
                  />
                </div>
              </div>
            )}

            {/* Design mode — Desktop: zoomed in (panel focus) or zoomed out (full artboard) */}
            {designing && (
              <div className="hidden lg:block">
                <div
                  className="rounded-lg cursor-pointer"
                  style={{
                    overflow: desktopZoomed ? 'hidden' : 'visible',
                    maxHeight: desktopZoomed ? '75vh' : 'none',
                    transition: 'max-height 0.4s ease',
                  }}
                  onClick={() => {
                    if (desktopZoomed) setDesktopZoomed(false);
                  }}
                >
                  <div
                    style={{
                      transform: desktopZoomed ? `translateY(-${(activePanel - 1) * 25}%)` : 'translateY(0%)',
                      transition: 'transform 0.4s ease',
                    }}
                  >
                    <ConcertinaPreview
                      productTemplate={effectiveState.product_template}
                      resolvedLayout={resolved}
                      showPanelOverlays={false}
                      showPanelLabels={false}
                      showSafeZones={false}
                      showFoldLines={true}
                      highlightFieldKeys={clampedFieldKeys}
                      focusPanel={desktopZoomed ? `panel_${activePanel}` : undefined}
                      onPanelClick={!desktopZoomed ? (panelNum) => {
                        setActivePanel(panelNum);
                        setDesktopZoomed(true);
                      } : undefined}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Resolving indicator */}
            {designing && isResolving && (
              <p className="text-center text-xs text-brand-900/30 mt-2 animate-pulse">
                Updating…
              </p>
            )}
          </div>

          {/* Right: Info or Design Controls — 2/5 on desktop */}
          <div className="lg:col-span-2 mt-5 lg:mt-0">
            {!designing ? (
              /* ── Info panel ── */
              <div className="space-y-6">
                <div>
                  <span className="text-lg font-medium">
                    From {formatPence(startingPrice)} each
                  </span>
                </div>

                <div className="space-y-2">
                  <h2 className="text-xs font-medium text-brand-900/50 uppercase tracking-wider">
                    Details
                  </h2>
                  <ul className="space-y-1.5 text-sm text-brand-900/70">
                    <li className="flex justify-between">
                      <span>Size</span>
                      <span>{productTemplate.width_mm} × {productTemplate.height_mm}mm</span>
                    </li>
                    <li className="flex justify-between">
                      <span>Format</span>
                      <span>4 panels, 3 folds</span>
                    </li>
                    <li className="flex justify-between">
                      <span>Print quality</span>
                      <span>{productTemplate.dpi} DPI</span>
                    </li>
                    <li className="flex justify-between">
                      <span>Bleed</span>
                      <span>{productTemplate.bleed_mm}mm</span>
                    </li>
                  </ul>
                </div>

                <div className="space-y-2">
                  <h2 className="text-xs font-medium text-brand-900/50 uppercase tracking-wider">
                    What&apos;s included
                  </h2>
                  <ul className="space-y-1.5 text-sm text-brand-900/70">
                    <li>Cover with names, date &amp; venue</li>
                    <li>Full invitation wording panel</li>
                    <li>Customisable timeline of events</li>
                    <li>RSVP panel (online or postcard)</li>
                    <li>Choice of accent colours</li>
                    <li>Print-ready professional output</li>
                    <li>Edit until print deadline</li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => setDesigning(true)}
                  className="w-full py-3.5 rounded-lg text-sm font-medium bg-brand-900 text-white hover:opacity-90 active:scale-[0.99] transition-all"
                >
                  Create Your Design
                </button>

                <p className="text-xs text-brand-900/30 text-center">
                  Personalise this invitation with your wedding details
                </p>
              </div>
            ) : (
              /* ── Design panel ── */
              <div className="space-y-5">
                {/* Accent Colour */}
                <AccentSwatchPicker
                  swatches={swatches}
                  selectedId={accentSwatchId}
                  onSelect={handleAccentSelect}
                />

                {/* Form */}
                <div className="border-t border-brand-200/60 pt-4">
                  <ConcertinaForm
                    fields={effectiveState.fields}
                    values={values}
                    onChange={handleChange}
                    panelWarnings={panelWarnings}
                    activePanel={activePanel}
                    onPanelChange={setActivePanel}
                    disabledFields={disabledFields}
                    onToggleField={toggleField}
                  />
                </div>

                {/* Clamp warning */}
                {panelWarnings.some((w) => w.panel === 3 || w.panel === 4) && (
                  <div className="px-3 py-2 rounded bg-amber-50 border border-amber-200 text-xs text-amber-700">
                    Some content has been automatically adjusted to avoid fold areas
                  </div>
                )}

                {/* Quantity + Pricing */}
                <div className="border-t border-brand-200/60 pt-4">
                  <QuantitySelector
                    tiers={pricingTiers}
                    quantity={quantity}
                    onChange={setQuantity}
                  />
                  <div className="mt-2 flex items-center justify-between text-sm">
                    <span className="text-brand-900/50">Total</span>
                    <span className="font-medium">
                      {formatPence(unitPricePence * quantity)}
                    </span>
                  </div>
                </div>

                {/* Add to Cart */}
                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="w-full py-3.5 rounded-lg text-sm font-medium bg-brand-900 text-white hover:opacity-90 active:scale-[0.99] transition-all"
                >
                  Continue to Basket
                </button>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
