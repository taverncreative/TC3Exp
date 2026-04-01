'use client';

import { useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type {
  DesignProductInstance,
  ProductTemplate,
  TypographyPreset,
  LayoutTemplateField,
  LayoutTemplateZone,
  LayoutTemplateAccentRule,
  LayoutTemplateAssetSlot,
  DPIPlacedAsset,
  DPIFieldOverride,
  DPIZoneOverride,
  DPICustomField,
  GlobalColourSwatch,
  PricingTier,
  CustomerFieldValues,
  RepeaterItem,
} from '@/lib/types/schema';
import { buildEffectiveTemplateState } from '@/lib/engine/merge-overrides';
import { getPriceForQuantity } from '@/lib/utils/pricing';
import { repeaterItemsToValues, getOffsetRange, clampOffset, getEffectiveSafeZoneBottomPct, isValidQrUrl, DEFAULT_REVERSE_CONFIG } from '@/lib/engine/reverse-config';
import { LivePreview } from '@/components/live-preview';
import { ReversePreview } from '@/components/reverse-preview';
import { PersonalisationForm } from '@/components/personalisation-form';
import { ReverseRepeaterForm } from '@/components/reverse-form';
import { AccentSwatchPicker } from '@/components/accent-swatch-picker';
import { QuantitySelector } from '@/components/quantity-selector';
import { useCart } from '@/lib/cart-context';

interface ProductPageClientProps {
  dpi: DesignProductInstance;
  productTemplate: ProductTemplate;
  typographyPresets: TypographyPreset[];
  baseFields: LayoutTemplateField[];
  baseZones: LayoutTemplateZone[];
  baseAccentRules: LayoutTemplateAccentRule[];
  baseAssetSlots: LayoutTemplateAssetSlot[];
  placedAssets: DPIPlacedAsset[];
  fieldOverrides: DPIFieldOverride[];
  zoneOverrides: DPIZoneOverride[];
  swatches: GlobalColourSwatch[];
  pricingTiers: PricingTier[];
  customFields?: DPICustomField[];
}

export function ProductPageClient({
  dpi,
  productTemplate,
  typographyPresets,
  baseFields,
  baseZones,
  baseAccentRules,
  baseAssetSlots,
  placedAssets,
  fieldOverrides,
  zoneOverrides,
  swatches,
  pricingTiers,
  customFields,
}: ProductPageClientProps) {
  const { addItem, items } = useCart();
  const router = useRouter();

  const defaultSwatch = swatches.find(
    (s) => s.id === dpi.default_accent_swatch_id
  ) ?? swatches[0];

  // ── Core state ──────────────────────────────────────────────────────
  const [designing, setDesigning] = useState(false);
  const [values, setValues] = useState<CustomerFieldValues>({});
  const [disabledFields, setDisabledFields] = useState<Set<string>>(new Set());
  const [accentSwatchId, setAccentSwatchId] = useState(defaultSwatch.id);
  const [accentHex, setAccentHex] = useState(defaultSwatch.hex_value);
  const [quantity, setQuantity] = useState(25);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  // ── Reverse-side state (preserved even when toggle is off) ──────────
  const [reverseEnabled, setReverseEnabled] = useState(false);
  const [reverseItems, setReverseItems] = useState<RepeaterItem[]>([{ header: '', body: '' }]);
  const [reverseOffsetMm, setReverseOffsetMm] = useState(0);
  const [reverseBlockHeightPct, setReverseBlockHeightPct] = useState(0);
  const [reverseTooMuchText, setReverseTooMuchText] = useState(false);
  const [reverseValidationErrors, setReverseValidationErrors] = useState<string[]>([]);
  const [reverseBackgroundEnabled, setReverseBackgroundEnabled] = useState(true);
  const [reverseQrEnabled, setReverseQrEnabled] = useState(false);
  const [reverseQrUrl, setReverseQrUrl] = useState('');

  // ── Design step: 'front' | 'reverse' ───────────────────────────────
  const [designStep, setDesignStep] = useState<'front' | 'reverse'>('front');

  const toggleField = (fieldKey: string) => {
    setDisabledFields((prev) => {
      const next = new Set(prev);
      if (next.has(fieldKey)) next.delete(fieldKey);
      else next.add(fieldKey);
      return next;
    });
  };

  const effectiveState = useMemo(
    () =>
      buildEffectiveTemplateState({
        productTemplate,
        baseFields,
        baseZones,
        baseAssetSlots,
        baseAccentRules,
        fieldOverrides,
        zoneOverrides,
        placedAssets,
        typographyPresets,
        defaultAccentSwatch: defaultSwatch,
        customFields,
      }),
    [
      productTemplate, baseFields, baseZones, baseAssetSlots, baseAccentRules,
      fieldOverrides, zoneOverrides, placedAssets, typographyPresets, defaultSwatch,
      customFields,
    ]
  );

  const handleAccentSelect = (swatchId: string, hex: string) => {
    setAccentSwatchId(swatchId);
    setAccentHex(hex);
  };

  // ── Pricing ─────────────────────────────────────────────────────────
  const basePricePence = getPriceForQuantity(quantity, pricingTiers);
  const reverseSurcharge = reverseEnabled ? dpi.reverse_price_pence : 0;
  const unitPricePence = basePricePence + reverseSurcharge;

  // ── Reverse offset range (dynamic based on block height) ────────────
  const offsetRange = getOffsetRange(
    reverseBlockHeightPct,
    productTemplate.height_mm,
    DEFAULT_REVERSE_CONFIG,
  );

  const handleReverseOffsetChange = useCallback((mm: number) => {
    const clamped = clampOffset(mm, reverseBlockHeightPct, productTemplate.height_mm);
    setReverseOffsetMm(clamped);
  }, [reverseBlockHeightPct, productTemplate.height_mm]);

  const handleBlockHeightChange = useCallback((heightPct: number) => {
    setReverseBlockHeightPct(heightPct);
    // Check if block exceeds effective safe zone (accounts for QR space)
    const effectiveBottom = getEffectiveSafeZoneBottomPct(reverseQrEnabled, productTemplate.height_mm);
    const safeHeightPct = effectiveBottom - DEFAULT_REVERSE_CONFIG.safeZoneTopPct;
    setReverseTooMuchText(heightPct > safeHeightPct);
  }, [reverseQrEnabled, productTemplate.height_mm]);

  // ── Toggle reverse on/off ───────────────────────────────────────────
  const handleReverseToggle = () => {
    const next = !reverseEnabled;
    setReverseEnabled(next);
    // Ensure at least one item when enabling
    if (next && reverseItems.length === 0) {
      setReverseItems([{ header: '', body: '' }]);
    }
    // If turning off while on reverse step, go back to front
    if (!next && designStep === 'reverse') {
      setDesignStep('front');
    }
  };

  // ── Front validation ────────────────────────────────────────────────
  const validateFront = (): boolean => {
    const requiredFields = effectiveState.fields.filter(
      (f) => f.side === 'front' && f.is_required && f.field_type !== 'static_copy' && !disabledFields.has(f.field_key)
    );
    const missing = requiredFields.filter((f) => {
      const val = values[f.field_key];
      if (f.field_type === 'paired_names') {
        const pv = val as import('@/lib/types/schema').PairedNamesValue | undefined;
        return !pv?.name1 || !pv?.name2;
      }
      return !val;
    });
    if (missing.length > 0) {
      setValidationErrors(missing.map((f) => f.field_key));
      return false;
    }
    setValidationErrors([]);
    return true;
  };

  // ── Reverse validation ──────────────────────────────────────────────
  const validateReverse = (): boolean => {
    // Reverse off = no validation (QR state preserved but not validated)
    if (!reverseEnabled) return true;

    const errors: string[] = [];

    // Validate repeater items (only items that have any content started)
    reverseItems.forEach((item, idx) => {
      if (!item.header.trim()) errors.push(`header_${idx}`);
      if (!item.body.trim()) errors.push(`body_${idx}`);
    });

    // Validate QR URL when QR is enabled
    if (reverseQrEnabled && !isValidQrUrl(reverseQrUrl)) {
      errors.push('qr_url');
    }

    if (errors.length > 0) {
      setReverseValidationErrors(errors);
      return false;
    }
    setReverseValidationErrors([]);
    return true;
  };

  // ── Front step CTA ──────────────────────────────────────────────────
  const handleFrontContinue = () => {
    if (!validateFront()) return;

    if (reverseEnabled) {
      // Go to reverse step
      setDesignStep('reverse');
    } else {
      // Go straight to cart — no reverse data included
      addToCart(false);
    }
  };

  // ── Reverse step CTA ───────────────────────────────────────────────
  const handleReverseContinue = () => {
    if (!validateReverse()) return;
    addToCart(true);
  };

  // ── Add to cart ────────────────────────────────────────────────────
  const addToCart = (includeReverse: boolean) => {
    let personalisationData = { ...values };

    // Only include reverse data when reverse is enabled
    if (includeReverse && reverseEnabled) {
      const reverseValues = repeaterItemsToValues(
        reverseItems, reverseOffsetMm, reverseBackgroundEnabled,
        reverseQrEnabled, reverseQrUrl,
      );
      personalisationData = { ...personalisationData, ...reverseValues };
    }

    addItem({
      id: crypto.randomUUID(),
      dpiId: dpi.id,
      dpiName: dpi.name,
      dpiSlug: dpi.slug,
      quantity,
      unitPricePence,
      accentSwatchId,
      accentHex,
      personalisationData,
      previewImageUrl: dpi.preview_image_url,
      reverseEnabled: includeReverse && reverseEnabled,
    });
    router.push('/cart');
  };

  const cartCount = items.length;
  const startingPrice = getPriceForQuantity(1, pricingTiers);

  // In info mode, show the preview without customer text
  const previewValues = designing ? values : {};
  const previewAccent = designing ? accentHex : defaultSwatch.hex_value;

  return (
    <div className="min-h-screen">
      <main className="max-w-6xl mx-auto px-4 py-4 sm:py-6">
        {/* Product title */}
        <div className="mb-4">
          <h1 className="text-xl font-medium tracking-tight">
            {dpi.name}
          </h1>
          <p className="text-sm text-brand-900/50 mt-0.5">
            {productTemplate.name} — {productTemplate.width_mm}×
            {productTemplate.height_mm}mm
          </p>
        </div>

        <div className="lg:grid lg:grid-cols-5 lg:gap-10">
          {/* Left: Preview — 3/5 on desktop */}
          <div className="lg:col-span-3 lg:sticky lg:top-16 lg:self-start">
            <div
              className={`max-w-[260px] mx-auto sm:max-w-xs lg:max-w-md ${!designing ? 'cursor-pointer' : ''}`}
              onClick={!designing ? () => setDesigning(true) : undefined}
            >
              {designStep === 'front' ? (
                <LivePreview
                  productTemplate={effectiveState.product_template}
                  fields={effectiveState.fields}
                  assets={effectiveState.assets}
                  accentRules={effectiveState.accent_rules}
                  zones={effectiveState.zones}
                  customerValues={previewValues}
                  accentHex={previewAccent}
                  maxContentHeightPct={dpi.max_content_height_pct}
                  maxContentWidthPct={dpi.max_content_width_pct}
                  contentGapMm={dpi.content_gap_mm}
                  disabledFields={designing ? disabledFields : undefined}
                />
              ) : (
                <ReversePreview
                  productTemplate={effectiveState.product_template}
                  assets={effectiveState.assets}
                  accentHex={accentHex}
                  items={reverseItems}
                  verticalOffsetMm={reverseOffsetMm}
                  onBlockHeightChange={handleBlockHeightChange}
                  showBackground={reverseBackgroundEnabled}
                  qrEnabled={reverseQrEnabled}
                  qrUrl={reverseQrUrl}
                />
              )}
            </div>

            {/* Side indicator when designing */}
            {designing && dpi.has_reverse_side && reverseEnabled && (
              <div className="flex justify-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => setDesignStep('front')}
                  className={`text-xs px-3 py-1 rounded-full transition-colors ${
                    designStep === 'front'
                      ? 'bg-brand-900 text-white'
                      : 'bg-brand-100 text-brand-900/50 hover:text-brand-900/70'
                  }`}
                >
                  Front
                </button>
                <button
                  type="button"
                  onClick={() => setDesignStep('reverse')}
                  className={`text-xs px-3 py-1 rounded-full transition-colors ${
                    designStep === 'reverse'
                      ? 'bg-brand-900 text-white'
                      : 'bg-brand-100 text-brand-900/50 hover:text-brand-900/70'
                  }`}
                >
                  Back
                </button>
              </div>
            )}
          </div>

          {/* Right: Info or Design Controls — 2/5 on desktop */}
          <div className="lg:col-span-2 mt-5 lg:mt-0">
            {!designing ? (
              <ProductInfoPanel
                dpi={dpi}
                productTemplate={productTemplate}
                startingPrice={startingPrice}
                onCreateDesign={() => setDesigning(true)}
              />
            ) : designStep === 'front' ? (
              <FrontDesignPanel
                effectiveState={effectiveState}
                dpi={dpi}
                swatches={swatches}
                pricingTiers={pricingTiers}
                values={values}
                disabledFields={disabledFields}
                accentSwatchId={accentSwatchId}
                quantity={quantity}
                unitPricePence={unitPricePence}
                validationErrors={validationErrors}
                reverseEnabled={reverseEnabled}
                onValuesChange={(v) => {
                  setValues(v);
                  setValidationErrors([]);
                }}
                onToggleField={toggleField}
                onAccentSelect={handleAccentSelect}
                onQuantityChange={setQuantity}
                onReverseToggle={handleReverseToggle}
                onContinue={handleFrontContinue}
              />
            ) : (
              <ReverseDesignPanel
                reverseItems={reverseItems}
                reverseOffsetMm={reverseOffsetMm}
                offsetRange={offsetRange}
                tooMuchText={reverseTooMuchText}
                validationErrors={reverseValidationErrors}
                backgroundEnabled={reverseBackgroundEnabled}
                qrEnabled={reverseQrEnabled}
                qrUrl={reverseQrUrl}
                onItemsChange={(items) => {
                  setReverseItems(items);
                  setReverseValidationErrors([]);
                }}
                onOffsetChange={handleReverseOffsetChange}
                onBackgroundToggle={() => setReverseBackgroundEnabled((v) => !v)}
                onQrEnabledChange={(v) => {
                  setReverseQrEnabled(v);
                  setReverseValidationErrors((prev) => prev.filter((e) => e !== 'qr_url'));
                }}
                onQrUrlChange={(url) => {
                  setReverseQrUrl(url);
                  setReverseValidationErrors((prev) => prev.filter((e) => e !== 'qr_url'));
                }}
                onBack={() => setDesignStep('front')}
                onContinue={handleReverseContinue}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

// =============================================================================
// PRODUCT INFO PANEL — shown before "Create Design"
// =============================================================================

function ProductInfoPanel({
  dpi,
  productTemplate,
  startingPrice,
  onCreateDesign,
}: {
  dpi: DesignProductInstance;
  productTemplate: ProductTemplate;
  startingPrice: number;
  onCreateDesign: () => void;
}) {
  return (
    <div className="space-y-6">
      {/* Price */}
      <div>
        <span className="text-lg font-medium">
          From {formatPence(startingPrice)} each
        </span>
      </div>

      {/* Specs */}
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
            <span>Orientation</span>
            <span className="capitalize">{productTemplate.orientation}</span>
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

      {/* Features */}
      <div className="space-y-2">
        <h2 className="text-xs font-medium text-brand-900/50 uppercase tracking-wider">
          What&apos;s included
        </h2>
        <ul className="space-y-1.5 text-sm text-brand-900/70">
          <li>Personalised with your names, date &amp; venue</li>
          <li>Choice of accent colours</li>
          {dpi.has_reverse_side && (
            <li>Optional reverse side (+{formatPence(dpi.reverse_price_pence)}/card)</li>
          )}
          <li>Print-ready professional output</li>
          <li>Edit until print deadline</li>
        </ul>
      </div>

      {/* CTA */}
      <button
        type="button"
        onClick={onCreateDesign}
        className="w-full py-3.5 rounded-lg text-sm font-medium bg-brand-900 text-white hover:opacity-90 active:scale-[0.99] transition-all"
      >
        Create Your Design
      </button>

      <p className="text-xs text-brand-900/30 text-center">
        Personalise this invitation with your wedding details
      </p>
    </div>
  );
}

// =============================================================================
// FRONT DESIGN PANEL
// =============================================================================

function FrontDesignPanel({
  effectiveState,
  dpi,
  swatches,
  pricingTiers,
  values,
  disabledFields,
  accentSwatchId,
  quantity,
  unitPricePence,
  validationErrors,
  reverseEnabled,
  onValuesChange,
  onToggleField,
  onAccentSelect,
  onQuantityChange,
  onReverseToggle,
  onContinue,
}: {
  effectiveState: ReturnType<typeof buildEffectiveTemplateState>;
  dpi: DesignProductInstance;
  swatches: GlobalColourSwatch[];
  pricingTiers: PricingTier[];
  values: CustomerFieldValues;
  disabledFields: Set<string>;
  accentSwatchId: string;
  quantity: number;
  unitPricePence: number;
  validationErrors: string[];
  reverseEnabled: boolean;
  onValuesChange: (v: CustomerFieldValues) => void;
  onToggleField: (fieldKey: string) => void;
  onAccentSelect: (id: string, hex: string) => void;
  onQuantityChange: (q: number) => void;
  onReverseToggle: () => void;
  onContinue: () => void;
}) {
  return (
    <div className="space-y-5">
      {/* Accent Colour */}
      <AccentSwatchPicker
        swatches={swatches}
        selectedId={accentSwatchId}
        onSelect={onAccentSelect}
      />

      {/* Personalisation Form */}
      <div className="border-t border-brand-200/60 pt-4">
        <PersonalisationForm
          fields={effectiveState.fields}
          values={values}
          disabledFields={disabledFields}
          onChange={onValuesChange}
          onToggleField={onToggleField}
          validationErrors={validationErrors}
        />
      </div>

      {/* Quantity + Pricing */}
      <div className="border-t border-brand-200/60 pt-4">
        <QuantitySelector
          tiers={pricingTiers}
          quantity={quantity}
          onChange={onQuantityChange}
        />
        {/* Show total with surcharge */}
        <div className="mt-2 flex items-center justify-between text-sm">
          <span className="text-brand-900/50">Total</span>
          <span className="font-medium">
            {formatPence(unitPricePence * quantity)}
          </span>
        </div>
      </div>

      {/* Reverse side toggle */}
      {dpi.has_reverse_side && (
        <div className="border-t border-brand-200/60 pt-4">
          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <span className="text-sm font-medium text-brand-900">Add reverse side</span>
              <span className="text-xs text-brand-900/50 ml-2">
                +{formatPence(dpi.reverse_price_pence)}/card
              </span>
            </div>
            <div
              className={`relative w-10 h-5 rounded-full transition-colors ${
                reverseEnabled ? 'bg-brand-900' : 'bg-brand-200'
              }`}
              onClick={(e) => {
                e.preventDefault();
                onReverseToggle();
              }}
            >
              <div
                className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  reverseEnabled ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </div>
          </label>
        </div>
      )}

      {/* Validation message */}
      {validationErrors.length > 0 && (
        <p className="text-xs text-red-500 text-center">
          Please fill in all required fields before continuing.
        </p>
      )}

      {/* Continue */}
      <button
        type="button"
        onClick={onContinue}
        className="w-full py-3.5 rounded-lg text-sm font-medium bg-brand-900 text-white hover:opacity-90 active:scale-[0.99] transition-all"
      >
        {reverseEnabled ? 'Design Reverse Side \u2192' : 'Continue to Basket'}
      </button>
    </div>
  );
}

// =============================================================================
// REVERSE DESIGN PANEL
// =============================================================================

function ReverseDesignPanel({
  reverseItems,
  reverseOffsetMm,
  offsetRange,
  tooMuchText,
  validationErrors,
  backgroundEnabled,
  qrEnabled,
  qrUrl,
  onItemsChange,
  onOffsetChange,
  onBackgroundToggle,
  onQrEnabledChange,
  onQrUrlChange,
  onBack,
  onContinue,
}: {
  reverseItems: RepeaterItem[];
  reverseOffsetMm: number;
  offsetRange: { min: number; max: number };
  tooMuchText: boolean;
  validationErrors: string[];
  backgroundEnabled: boolean;
  qrEnabled: boolean;
  qrUrl: string;
  onItemsChange: (items: RepeaterItem[]) => void;
  onOffsetChange: (mm: number) => void;
  onBackgroundToggle: () => void;
  onQrEnabledChange: (enabled: boolean) => void;
  onQrUrlChange: (url: string) => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  return (
    <div className="space-y-5">
      {/* Back button */}
      <button
        type="button"
        onClick={onBack}
        className="text-sm font-medium text-brand-900/70 hover:text-brand-900 transition-colors"
      >
        &larr; Back to Front
      </button>

      {/* Background artwork toggle */}
      <label className="flex items-center justify-between cursor-pointer">
        <div>
          <span className="text-sm font-medium text-brand-900">Background artwork</span>
          <p className="text-xs text-brand-900/40 mt-0.5">
            Reuse front artwork on the reverse side
          </p>
        </div>
        <div
          className={`relative w-10 h-5 rounded-full transition-colors ${
            backgroundEnabled ? 'bg-brand-900' : 'bg-brand-200'
          }`}
          onClick={(e) => {
            e.preventDefault();
            onBackgroundToggle();
          }}
        >
          <div
            className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
              backgroundEnabled ? 'translate-x-5' : 'translate-x-0.5'
            }`}
          />
        </div>
      </label>

      {/* Reverse form */}
      <ReverseRepeaterForm
        items={reverseItems}
        onChange={onItemsChange}
        verticalOffsetMm={reverseOffsetMm}
        onOffsetChange={onOffsetChange}
        offsetRange={offsetRange}
        tooMuchText={tooMuchText}
        validationErrors={validationErrors}
        qrEnabled={qrEnabled}
        qrUrl={qrUrl}
        onQrEnabledChange={onQrEnabledChange}
        onQrUrlChange={onQrUrlChange}
      />

      {/* Validation message */}
      {validationErrors.length > 0 && (
        <p className="text-xs text-red-500 text-center">
          Please fill in all fields before continuing.
        </p>
      )}

      {/* Continue to basket */}
      <button
        type="button"
        onClick={onContinue}
        className="w-full py-3.5 rounded-lg text-sm font-medium bg-brand-900 text-white hover:opacity-90 active:scale-[0.99] transition-all"
      >
        Continue to Basket
      </button>
    </div>
  );
}

function formatPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}
