import { notFound, redirect } from 'next/navigation';
import { loadDesignConfigData } from '@/lib/data/load-design-config';
import { DesignConfigClient } from './design-config-client';

export default async function DesignConfigPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // Uses service role — can load draft/unpublished DPIs
  const data = await loadDesignConfigData(slug);
  if (!data) notFound();

  // Concertina designs have their own config page
  if (data.productTypeSlug === 'concertina-invitation') {
    redirect(`/admin/concertinas/${slug}`);
  }

  // Find the background placed asset
  const backgroundAsset = data.placedAssets.find((a) =>
    data.baseAssetSlots.some(
      (s) => s.id === a.asset_slot_id && s.slot_key === 'background'
    )
  ) ?? data.placedAssets[0];

  const cardFrontUrl = backgroundAsset?.asset_url ?? '';
  const thumbnailUrl = data.dpi.preview_image_url ?? '';

  // Lightweight asset existence check (non-blocking)
  const assetWarnings = await checkAssetUrls(cardFrontUrl, thumbnailUrl);

  return (
    <DesignConfigClient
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
      thumbnailUrl={thumbnailUrl}
      assetWarnings={assetWarnings}
      customFields={data.customFields}
    />
  );
}

/**
 * Checks if asset URLs resolve (HEAD request).
 * Returns a list of warning strings for missing assets.
 * Never blocks or throws — returns empty array on network errors.
 */
async function checkAssetUrls(
  cardFrontUrl: string,
  thumbnailUrl: string,
): Promise<string[]> {
  const warnings: string[] = [];

  const check = async (url: string, label: string) => {
    if (!url) {
      warnings.push(`${label} URL is empty`);
      return;
    }
    try {
      const res = await fetch(url, { method: 'HEAD', next: { revalidate: 0 } });
      if (!res.ok) {
        warnings.push(`${label} not found at expected path`);
      }
    } catch {
      // Network error — don't block config page
    }
  };

  await Promise.all([
    check(cardFrontUrl, 'Card front image'),
    check(thumbnailUrl, 'Thumbnail image'),
  ]);

  return warnings;
}
