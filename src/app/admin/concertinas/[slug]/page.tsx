import { notFound } from 'next/navigation';
import { loadDesignConfigData } from '@/lib/data/load-design-config';
import { ConcertinaConfigClient } from './concertina-config-client';

export const dynamic = 'force-dynamic';

export default async function ConcertinaConfigPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await loadDesignConfigData(slug);
  if (!data) notFound();

  // Find background asset URL
  const backgroundAsset = data.placedAssets.find((a) =>
    data.baseAssetSlots.some(
      (s) => s.id === a.asset_slot_id && s.slot_key === 'background'
    )
  ) ?? data.placedAssets[0];

  const cardFrontUrl = backgroundAsset?.asset_url ?? '';

  return (
    <ConcertinaConfigClient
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
