import { notFound } from 'next/navigation';
import { ProductPageClient } from './product-page-client';
import { ConcertinaPageClient } from './concertina-page-client';
import { loadProductPageData } from '@/lib/data/load-product-page';
import { loadDesignConfigData } from '@/lib/data/load-design-config';
import { buildEffectiveTemplateState } from '@/lib/engine/merge-overrides';
import { resolveConcertinaLayout } from '@/lib/engine/resolve-concertina-layout';
import type { CustomerFieldValues } from '@/lib/types/schema';

/** Always fetch fresh data — admin changes must reflect immediately. */
export const dynamic = 'force-dynamic';

/** Initial values so the preview isn't empty on first load */
const CONCERTINA_INITIAL_VALUES: CustomerFieldValues = {
  couple_names: { name1: 'Alice', name2: 'James', connector: '&' },
  event_date: '2027-06-15',
  venue_name: 'The Orangery',
  venue_address: '123 Garden Lane\nCotswolds, GL7 1AB',
  wording_heading: 'Together with their families',
  wording_body:
    'Alice Smith and James Brown\nrequest the pleasure of your company\nat their wedding celebration\non Sunday, the fifteenth of June\ntwo thousand and twenty-seven',
  guest_info_heading: 'Guest Information',
  guest_info_col1: 'Please let us know of any\ndietary requirements',
  guest_info_col2: 'Free parking is available\nat the venue',
  rsvp_heading: 'RSVP',
  rsvp_date: 'Please respond by 1st May 2027',
  timeline_title_0: 'Ceremony', timeline_time_0: '2:00 PM', timeline_icon_0: 'church',
  timeline_title_1: 'Drinks Reception', timeline_time_1: '3:00 PM', timeline_icon_1: 'champagne',
  timeline_title_2: 'Wedding Breakfast', timeline_time_2: '5:00 PM', timeline_icon_2: 'dinner',
  timeline_title_3: 'First Dance', timeline_time_3: '8:00 PM', timeline_icon_3: 'dancing',
  timeline_title_4: 'Carriages', timeline_time_4: '11:00 PM', timeline_icon_4: 'car',
  rsvp_mode: 'online',
  rsvp_url: 'https://example.com/rsvp',
};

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
    });
    const accentHex = configData.swatches[0]?.hex_value ?? '#6B8E6B';
    const accentSwatchId = configData.dpi.default_accent_swatch_id ?? '';
    const initialResolved = await resolveConcertinaLayout(
      effectiveState,
      CONCERTINA_INITIAL_VALUES,
      accentHex,
    );

    return (
      <ConcertinaPageClient
        effectiveState={effectiveState}
        initialValues={CONCERTINA_INITIAL_VALUES}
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
    />
  );
}
