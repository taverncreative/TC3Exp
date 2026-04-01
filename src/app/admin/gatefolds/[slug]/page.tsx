import { notFound } from 'next/navigation';
import { loadDesignConfigData } from '@/lib/data/load-design-config';
import { GatefoldConfigClient } from './gatefold-config-client';

export const dynamic = 'force-dynamic';

export default async function GatefoldConfigPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await loadDesignConfigData(slug);
  if (!data) notFound();

  // Find front background asset URL
  const frontBgAsset = data.placedAssets.find((a) =>
    data.baseAssetSlots.some(
      (s) => s.id === a.asset_slot_id && s.slot_key === 'front_background'
    )
  ) ?? data.placedAssets[0];

  const cardFrontUrl = frontBgAsset?.asset_url ?? '';

  return (
    <GatefoldConfigClient
      dpi={data.dpi}
      productTemplate={data.productTemplate}
      typographyPresets={data.typographyPresets}
      allTypographyPresets={data.allTypographyPresets}
      baseFields={data.baseFields}
      baseZones={data.baseZones}
      baseAccentRules={data.baseAccentRules}
      baseAssetSlots={data.baseAssetSlots}
      placedAssets={data.placedAssets}
      fieldOverrides={data.fieldOverrides}
      zoneOverrides={data.zoneOverrides}
      swatches={data.swatches}
      cardFrontUrl={cardFrontUrl}
      customFields={data.customFields}
    />
  );
}
