/**
 * Loads published invitation designs for the gallery page.
 * Uses anon client — RLS filters to published + active only.
 */

import { createServerClient } from '../supabase/server';

export interface GalleryItem {
  slug: string;
  name: string;
  thumbnailUrl: string | null;
  startingPricePence: number | null;
}

export async function loadGalleryDesigns(): Promise<GalleryItem[]> {
  let supabase;
  try {
    supabase = createServerClient();
  } catch {
    return [];
  }

  // RLS ensures only published + active DPIs are returned
  const { data: dpis } = await supabase
    .from('design_product_instances')
    .select('slug, name, preview_image_url, pricing_template_id')
    .order('published_at', { ascending: false });

  if (!dpis || dpis.length === 0) return [];

  // Get starting prices — one query for all pricing templates
  const pricingIds = [...new Set(dpis.map((d: { pricing_template_id: string }) => d.pricing_template_id))];
  const { data: tiers } = await supabase
    .from('pricing_tiers')
    .select('pricing_template_id, unit_price_pence')
    .in('pricing_template_id', pricingIds)
    .order('min_quantity', { ascending: true });

  // Map: pricing_template_id → lowest unit price
  const startingPrices = new Map<string, number>();
  for (const tier of tiers ?? []) {
    const t = tier as { pricing_template_id: string; unit_price_pence: number };
    const price = Number(t.unit_price_pence);
    const existing = startingPrices.get(t.pricing_template_id);
    if (existing === undefined || price < existing) {
      startingPrices.set(t.pricing_template_id, price);
    }
  }

  return dpis.map((d: { slug: string; name: string; preview_image_url: string | null; pricing_template_id: string }) => ({
    slug: d.slug,
    name: d.name,
    thumbnailUrl: d.preview_image_url,
    startingPricePence: startingPrices.get(d.pricing_template_id) ?? null,
  }));
}
