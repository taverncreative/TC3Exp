/**
 * Loads all designs for the internal admin list.
 * Uses service role key — sees draft and published designs.
 */

import { createServiceClient } from '../supabase/server';

export interface DesignListItem {
  slug: string;
  name: string;
  status: string;
  isActive: boolean;
  thumbnailUrl: string | null;
  publishedAt: string | null;
  createdAt: string;
}

export async function loadDesignsList(): Promise<DesignListItem[]> {
  const supabase = createServiceClient();

  const { data, error } = await supabase
    .from('design_product_instances')
    .select('slug, name, status, is_active, preview_image_url, published_at, created_at')
    .order('created_at', { ascending: false });

  if (error || !data) return [];

  return data.map((d: { slug: string; name: string; status: string; is_active: boolean; preview_image_url: string | null; published_at: string | null; created_at: string }) => ({
    slug: d.slug,
    name: d.name,
    status: d.status,
    isActive: d.is_active,
    thumbnailUrl: d.preview_image_url,
    publishedAt: d.published_at,
    createdAt: d.created_at,
  }));
}
