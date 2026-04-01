import { notFound } from 'next/navigation';
import { ProductPageClient } from './product-page-client';
import { ConcertinaPageClient } from './concertina-page-client';
import { GatefoldPageClient } from './gatefold-page-client';
import { CustomArtboardPageClient } from './custom-artboard-page-client';
import { loadProductPageData } from '@/lib/data/load-product-page';
import { loadDesignConfigData } from '@/lib/data/load-design-config';
import { buildEffectiveTemplateState } from '@/lib/engine/merge-overrides';
import { resolveConcertinaLayout } from '@/lib/engine/resolve-concertina-layout';
import { resolveGatefoldLayout } from '@/lib/engine/resolve-gatefold-layout';
import { resolveCustomLayout } from '@/lib/engine/resolve-custom-layout';
import type { CustomerFieldValues, EffectiveFieldDefinition, PairedNamesValue } from '@/lib/types/schema';

/** Always fetch fresh data — admin changes must reflect immediately. */
export const dynamic = 'force-dynamic';

/** Fallback values when fields have no admin-configured default */
const CONCERTINA_FALLBACK_VALUES: CustomerFieldValues = {
  couple_names: { name1: 'Your Name', name2: 'Partner Name', connector: '&' },
  event_date: '',
  venue_name: '',
  venue_address: '',
  wording_heading: 'Together with their families',
  wording_body: '',
  guest_info_heading: 'Guest Information',
  guest_info_col1: '',
  guest_info_col2: '',
  rsvp_heading: 'RSVP',
  rsvp_date: '',
  show_timeline: 'true',
  timeline_title_0: 'Ceremony', timeline_time_0: '2:00 PM', timeline_icon_0: 'Church-Ceremony',
  timeline_title_1: 'Drinks', timeline_time_1: '3:00 PM', timeline_icon_1: 'ChampagneToast-Reception',
  timeline_title_2: 'Dinner', timeline_time_2: '5:00 PM', timeline_icon_2: 'PlaceSetting-Dinner',
  timeline_title_3: 'First Dance', timeline_time_3: '8:00 PM', timeline_icon_3: 'CoupleDancing-FirstDance',
  timeline_title_4: 'Cake', timeline_time_4: '8:30 PM', timeline_icon_4: 'TieredCake-Reception',
  timeline_title_5: 'Party', timeline_time_5: '9:00 PM', timeline_icon_5: 'PartyPopper-Celebration',
  timeline_title_6: 'Carriages', timeline_time_6: '11:00 PM', timeline_icon_6: 'Carriage-Exit',
  rsvp_mode: 'online',
  rsvp_url: 'https://example.com/rsvp',
};

/** Build initial customer values from admin-configured field defaults */
function buildInitialValues(fields: EffectiveFieldDefinition[]): CustomerFieldValues {
  const values: CustomerFieldValues = { ...CONCERTINA_FALLBACK_VALUES };

  for (const field of fields) {
    const defaultText = field.default_value;
    if (!defaultText) continue;

    if (field.field_type === 'paired_names') {
      try {
        const parsed = JSON.parse(defaultText);
        if (parsed && typeof parsed === 'object' && 'name1' in parsed) {
          values[field.field_key] = {
            name1: parsed.name1 ?? '',
            name2: parsed.name2 ?? '',
            connector: parsed.connector || field.names_connector || '&',
          } as PairedNamesValue;
          continue;
        }
      } catch { /* not JSON — try splitting */ }
      const connector = field.names_connector || '&';
      const parts = defaultText.split(new RegExp(`\\s*${connector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`));
      if (parts.length >= 2) {
        values[field.field_key] = { name1: parts[0], name2: parts[1], connector } as PairedNamesValue;
      }
    } else {
      values[field.field_key] = defaultText;
    }
  }

  return values;
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // ── Try design config loader (service role — finds draft + published) ──
  const configData = await loadDesignConfigData(slug);

  // ── Concertina product ──
  if (configData?.productTypeSlug === 'concertina-invitation') {
    const effectiveState = buildEffectiveTemplateState({
      productTemplate: configData.productTemplate,
      baseFields: configData.baseFields,
      baseZones: configData.baseZones,
      baseAssetSlots: configData.baseAssetSlots,
      baseAccentRules: configData.baseAccentRules,
      fieldOverrides: configData.fieldOverrides,
      zoneOverrides: configData.zoneOverrides,
      placedAssets: configData.placedAssets,
      typographyPresets: configData.allTypographyPresets,
      defaultAccentSwatch: null,
      customFields: configData.customFields,
    });
    const defaultSwatch = configData.swatches.find(
      (s) => s.id === configData.dpi.default_accent_swatch_id
    ) ?? configData.swatches[0];
    const accentHex = defaultSwatch?.hex_value ?? '#6B8E6B';
    const accentSwatchId = defaultSwatch?.id ?? '';
    const initialValues = buildInitialValues(effectiveState.fields);
    const initialResolved = await resolveConcertinaLayout(
      effectiveState,
      initialValues,
      accentHex,
    );

    return (
      <ConcertinaPageClient
        effectiveState={effectiveState}
        initialValues={initialValues}
        initialResolved={initialResolved}
        accentHex={accentHex}
        dpiId={configData.dpi.id}
        dpiName={configData.dpi.name}
        dpiSlug={configData.dpi.slug}
        accentSwatchId={accentSwatchId}
        pricingTiers={configData.pricingTiers}
        swatches={configData.swatches}
        productTemplate={effectiveState.product_template}
      />
    );
  }

  // ── Gatefold product ──
  if (configData?.productTypeSlug === 'gatefold-invitation') {
    const effectiveState = buildEffectiveTemplateState({
      productTemplate: configData.productTemplate,
      baseFields: configData.baseFields,
      baseZones: configData.baseZones,
      baseAssetSlots: configData.baseAssetSlots,
      baseAccentRules: configData.baseAccentRules,
      fieldOverrides: configData.fieldOverrides,
      zoneOverrides: configData.zoneOverrides,
      placedAssets: configData.placedAssets,
      typographyPresets: configData.allTypographyPresets,
      defaultAccentSwatch: null,
      customFields: configData.customFields,
    });
    const defaultSwatch = configData.swatches.find(
      (s) => s.id === configData.dpi.default_accent_swatch_id
    ) ?? configData.swatches[0];
    const accentHex = defaultSwatch?.hex_value ?? '#6B8E6B';
    const accentSwatchId = defaultSwatch?.id ?? '';
    const initialValues = buildInitialValues(effectiveState.fields);
    const initialResolved = await resolveGatefoldLayout(
      effectiveState,
      initialValues,
      accentHex,
    );

    return (
      <GatefoldPageClient
        effectiveState={effectiveState}
        initialValues={initialValues}
        initialResolved={initialResolved}
        accentHex={accentHex}
        dpiId={configData.dpi.id}
        dpiName={configData.dpi.name}
        dpiSlug={configData.dpi.slug}
        accentSwatchId={accentSwatchId}
        pricingTiers={configData.pricingTiers}
        swatches={configData.swatches}
        productTemplate={effectiveState.product_template}
      />
    );
  }

  // ── Custom Artboard product ──
  if (configData?.productTypeSlug === 'custom-artboard') {
    const effectiveState = buildEffectiveTemplateState({
      productTemplate: configData.productTemplate,
      baseFields: configData.baseFields,
      baseZones: configData.baseZones,
      baseAssetSlots: configData.baseAssetSlots,
      baseAccentRules: configData.baseAccentRules,
      fieldOverrides: configData.fieldOverrides,
      zoneOverrides: configData.zoneOverrides,
      placedAssets: configData.placedAssets,
      typographyPresets: configData.allTypographyPresets,
      defaultAccentSwatch: null,
      customFields: configData.customFields,
    });
    const defaultSwatch = configData.swatches.find(
      (s) => s.id === configData.dpi.default_accent_swatch_id
    ) ?? configData.swatches[0];
    const accentHex = defaultSwatch?.hex_value ?? '#6B8E6B';
    const accentSwatchId = defaultSwatch?.id ?? '';
    const initialValues = buildInitialValues(effectiveState.fields);
    const foldLines = effectiveState.product_template.fold_lines ?? [];
    const initialResolved = await resolveCustomLayout(
      effectiveState,
      initialValues,
      accentHex,
      foldLines,
    );

    return (
      <CustomArtboardPageClient
        effectiveState={effectiveState}
        initialValues={initialValues}
        initialResolved={initialResolved}
        accentHex={accentHex}
        dpiId={configData.dpi.id}
        dpiName={configData.dpi.name}
        dpiSlug={configData.dpi.slug}
        accentSwatchId={accentSwatchId}
        pricingTiers={configData.pricingTiers}
        swatches={configData.swatches}
        productTemplate={effectiveState.product_template}
      />
    );
  }

  // ── Standard product page ──
  const data = await loadProductPageData(slug);

  if (!data) {
    notFound();
  }

  return (
    <ProductPageClient
      dpi={data.dpi}
      productTemplate={data.productTemplate}
      typographyPresets={data.typographyPresets}
      baseFields={data.baseFields}
      baseZones={data.baseZones}
      baseAccentRules={data.baseAccentRules}
      baseAssetSlots={data.baseAssetSlots}
      placedAssets={data.placedAssets}
      fieldOverrides={data.fieldOverrides}
      zoneOverrides={data.zoneOverrides}
      swatches={data.swatches}
      pricingTiers={data.pricingTiers}
      customFields={data.customFields}
    />
  );
}
