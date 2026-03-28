import { notFound } from 'next/navigation';
import { ProductPageClient } from './product-page-client';
import { loadProductPageData } from '@/lib/data/load-product-page';

/** Always fetch fresh data — admin changes must reflect immediately. */
export const dynamic = 'force-dynamic';

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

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
