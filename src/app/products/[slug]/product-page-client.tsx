'use client';

import { useState, useMemo } from 'react';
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
  GlobalColourSwatch,
  PricingTier,
  CustomerFieldValues,
} from '@/lib/types/schema';
import { buildEffectiveTemplateState } from '@/lib/engine/merge-overrides';
import { getPriceForQuantity } from '@/lib/utils/pricing';
import { LivePreview } from '@/components/live-preview';
import { PersonalisationForm } from '@/components/personalisation-form';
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
}: ProductPageClientProps) {
  const { addItem, items } = useCart();

  const defaultSwatch = swatches.find(
    (s) => s.id === dpi.default_accent_swatch_id
  ) ?? swatches[0];

  // Page modes: 'info' (product page) or 'designing' (personalisation panel open)
  const [designing, setDesigning] = useState(false);
  const [values, setValues] = useState<CustomerFieldValues>({});
  const [disabledFields, setDisabledFields] = useState<Set<string>>(new Set());
  const [accentSwatchId, setAccentSwatchId] = useState(defaultSwatch.id);
  const [accentHex, setAccentHex] = useState(defaultSwatch.hex_value);
  const [quantity, setQuantity] = useState(25);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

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
      }),
    [
      productTemplate,
      baseFields,
      baseZones,
      baseAssetSlots,
      baseAccentRules,
      fieldOverrides,
      zoneOverrides,
      placedAssets,
      typographyPresets,
      defaultSwatch,
    ]
  );

  const handleAccentSelect = (swatchId: string, hex: string) => {
    setAccentSwatchId(swatchId);
    setAccentHex(hex);
  };

  const router = useRouter();

  const handleContinue = () => {
    // Validate required fields (skip disabled fields — customer toggled them off)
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
      return;
    }

    const unitPricePence = getPriceForQuantity(quantity, pricingTiers);
    addItem({
      id: crypto.randomUUID(),
      dpiId: dpi.id,
      dpiName: dpi.name,
      dpiSlug: dpi.slug,
      quantity,
      unitPricePence,
      accentSwatchId,
      accentHex,
      personalisationData: values,
      previewImageUrl: dpi.preview_image_url,
    });
    router.push('/cart');
  };

  const cartCount = items.length;
  const startingPrice = getPriceForQuantity(1, pricingTiers);

  // In info mode, show the preview without customer text (empty values).
  // In designing mode, show the preview with customer text.
  const previewValues = designing ? values : {};
  const previewAccent = designing ? accentHex : defaultSwatch.hex_value;

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-brand-50/95 backdrop-blur-sm border-b border-brand-200/40">
        <div className="max-w-6xl mx-auto px-4 h-12 flex items-center justify-between">
          <Link href="/invitations" className="text-sm font-medium text-brand-900/70">
            TC3
          </Link>
          <Link
            href="/cart"
            className="text-sm font-medium text-brand-900/70 hover:text-brand-900 transition-colors"
          >
            Cart{cartCount > 0 && ` (${cartCount})`}
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-4 sm:py-6">
        {/* Product title — always at top */}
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
            </div>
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
            ) : (
              <DesignPanel
                effectiveState={effectiveState}
                swatches={swatches}
                pricingTiers={pricingTiers}
                values={values}
                disabledFields={disabledFields}
                accentSwatchId={accentSwatchId}
                quantity={quantity}
                validationErrors={validationErrors}
                onValuesChange={(v) => {
                  setValues(v);
                  setValidationErrors([]);
                }}
                onToggleField={toggleField}
                onAccentSelect={handleAccentSelect}
                onQuantityChange={(q) => {
                  setQuantity(q);
                }}
                onContinue={handleContinue}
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
// DESIGN PANEL — shown after "Create Design"
// =============================================================================

function DesignPanel({
  effectiveState,
  swatches,
  pricingTiers,
  values,
  disabledFields,
  accentSwatchId,
  quantity,
  validationErrors,
  onValuesChange,
  onToggleField,
  onAccentSelect,
  onQuantityChange,
  onContinue,
}: {
  effectiveState: ReturnType<typeof buildEffectiveTemplateState>;
  swatches: GlobalColourSwatch[];
  pricingTiers: PricingTier[];
  values: CustomerFieldValues;
  disabledFields: Set<string>;
  accentSwatchId: string;
  quantity: number;
  validationErrors: string[];
  onValuesChange: (v: CustomerFieldValues) => void;
  onToggleField: (fieldKey: string) => void;
  onAccentSelect: (id: string, hex: string) => void;
  onQuantityChange: (q: number) => void;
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
      </div>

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
        Continue
      </button>
    </div>
  );
}

function formatPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}
