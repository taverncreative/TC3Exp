'use server';

import { redirect } from 'next/navigation';
import { createServiceClient } from '@/lib/supabase/server';
import { V1_DEFAULTS } from '@/lib/config/v1-defaults';

export interface CreateDesignResult {
  success: boolean;
  slug?: string;
  error?: string;
}

/**
 * Creates a new invitation design as a draft.
 *
 * Inserts: design_suite + design_product_instance + dpi_placed_asset.
 * All shared entity references are resolved by slug/name from V1_DEFAULTS.
 */
export async function createDesign(
  name: string,
  slug: string,
  defaultAccentSwatchId: string,
): Promise<CreateDesignResult> {
  const trimmedName = name.trim();
  const trimmedSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');

  if (!trimmedName) {
    return { success: false, error: 'Design name is required.' };
  }
  if (!trimmedSlug || trimmedSlug.length < 3) {
    return { success: false, error: 'Slug must be at least 3 characters.' };
  }

  const supabase = createServiceClient();

  // Resolve shared entity IDs from V1_DEFAULTS
  const [ptypeRes, ptemplRes, ltemplRes, pricingRes] = await Promise.all([
    supabase.from('product_types').select('id').eq('slug', V1_DEFAULTS.productType.slug).single(),
    supabase.from('product_templates').select('id').eq('slug', V1_DEFAULTS.productTemplate.slug).single(),
    supabase.from('layout_templates').select('id').eq('slug', V1_DEFAULTS.layoutTemplate.slug).single(),
    supabase.from('pricing_templates').select('id').eq('name', V1_DEFAULTS.pricingTemplate.name).single(),
  ]);

  if (!ptypeRes.data || !ptemplRes.data || !ltemplRes.data || !pricingRes.data) {
    return { success: false, error: 'V1 default entities not found in database. Check seed data.' };
  }

  // Resolve the background asset slot
  const { data: bgSlot } = await supabase
    .from('layout_template_asset_slots')
    .select('id')
    .eq('layout_template_id', ltemplRes.data.id)
    .eq('slot_key', V1_DEFAULTS.backgroundSlot.slotKey)
    .single();

  if (!bgSlot) {
    return { success: false, error: 'Background asset slot not found on layout template.' };
  }

  // Build asset URLs from convention
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    return { success: false, error: 'Supabase URL not configured.' };
  }

  const paths = V1_DEFAULTS.assetPath(trimmedSlug);
  const bucket = V1_DEFAULTS.storageBucket;
  const cardFrontUrl = `${supabaseUrl}/storage/v1/object/public/${bucket}/${paths.cardFront}`;
  const thumbnailUrl = `${supabaseUrl}/storage/v1/object/public/${bucket}/${paths.thumbnail}`;

  // DPI slug: {suite-slug}-5x7-invitation
  const dpiSlug = `${trimmedSlug}-5x7-invitation`;
  // SKU: full slug (hyphenated) + short timestamp to avoid collisions
  const skuBase = trimmedSlug.toUpperCase().replace(/-/g, '');
  const skuSuffix = Date.now().toString(36).slice(-4).toUpperCase();
  const sku = `${skuBase.slice(0, 10)}-57P-${skuSuffix}`;

  // Check suite slug uniqueness
  const { data: existingSuite } = await supabase
    .from('design_suites')
    .select('id')
    .eq('slug', trimmedSlug)
    .maybeSingle();

  if (existingSuite) {
    return { success: false, error: `A design suite with slug "${trimmedSlug}" already exists. Choose a different name.` };
  }

  // Check DPI slug uniqueness
  const { data: existingDpi } = await supabase
    .from('design_product_instances')
    .select('id')
    .eq('slug', dpiSlug)
    .maybeSingle();

  if (existingDpi) {
    return { success: false, error: `A design with slug "${dpiSlug}" already exists.` };
  }

  // 1. Create design suite
  const { data: suite, error: suiteErr } = await supabase
    .from('design_suites')
    .insert({
      name: trimmedName,
      slug: trimmedSlug,
      description: `${trimmedName} wedding invitation design`,
      style_tags: [],
    })
    .select('id')
    .single();

  if (suiteErr || !suite) {
    return { success: false, error: `Could not create design suite. The slug "${trimmedSlug}" may already be in use.` };
  }

  // 2. Create DPI (draft, not published)
  const { data: dpi, error: dpiErr } = await supabase
    .from('design_product_instances')
    .insert({
      product_type_id: ptypeRes.data.id,
      product_template_id: ptemplRes.data.id,
      layout_template_id: ltemplRes.data.id,
      design_suite_id: suite.id,
      pricing_template_id: pricingRes.data.id,
      layout_template_version: V1_DEFAULTS.layoutTemplateVersion,
      name: `${trimmedName} Invitation`,
      slug: dpiSlug,
      sku,
      default_accent_swatch_id: defaultAccentSwatchId,
      status: 'draft',
      is_active: false,
      preview_image_url: thumbnailUrl,
    })
    .select('id')
    .single();

  if (dpiErr || !dpi) {
    return { success: false, error: `Failed to create DPI: ${dpiErr?.message}` };
  }

  // 3. Create placed asset (background)
  const { error: paErr } = await supabase
    .from('dpi_placed_assets')
    .insert({
      dpi_id: dpi.id,
      asset_slot_id: bgSlot.id,
      asset_url: cardFrontUrl,
    });

  if (paErr) {
    return { success: false, error: `Failed to create placed asset: ${paErr.message}` };
  }

  redirect(`/admin/designs/${dpiSlug}`);
}
