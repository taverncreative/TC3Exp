'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createServiceClient } from '@/lib/supabase/server';

// ─── Result types ───────────────────────────────────────────────────────────

export interface ActionResult {
  success: boolean;
  error?: string;
  slug?: string;
  id?: string;
  url?: string;
}

// ─── Shared utilities ───────────────────────────────────────────────────────

/** Strip trailing numeric suffix (e.g. "rose-invite-2" → "rose-invite") */
function stripTrailingSuffix(slug: string): string {
  return slug.replace(/-\d+$/, '');
}

/**
 * Find a unique slug by checking both design_suites and design_product_instances.
 * Strips trailing numbers first, then tries baseSlug, baseSlug-2, baseSlug-3, etc.
 */
async function generateUniqueSlug(
  supabase: ReturnType<typeof createServiceClient>,
  baseSlug: string,
): Promise<string> {
  const cleanBase = stripTrailingSuffix(baseSlug);

  for (let i = 0; i < 10; i++) {
    const candidate = i === 0 ? cleanBase : `${cleanBase}-${i + 1}`;

    const [suiteCheck, dpiCheck, uploadCheck] = await Promise.all([
      supabase.from('design_suites').select('id').eq('slug', candidate).maybeSingle(),
      supabase.from('design_product_instances').select('id').eq('slug', candidate).maybeSingle(),
      supabase.from('design_uploads').select('id').eq('slug', candidate).eq('status', 'draft').maybeSingle(),
    ]);

    if (!suiteCheck.data && !dpiCheck.data && !uploadCheck.data) {
      return candidate;
    }
  }
  throw new Error(`Could not find a unique slug after 10 attempts (base: "${cleanBase}").`);
}

/** Resolve product_type_id directly from product_templates FK */
async function resolveProductTypeId(
  supabase: ReturnType<typeof createServiceClient>,
  productTemplateId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from('product_templates')
    .select('product_type_id')
    .eq('id', productTemplateId)
    .single();

  return data?.product_type_id ?? null;
}

/** Resolve asset slot — prefer 'primary', fallback to 'background' */
async function resolveAssetSlot(
  supabase: ReturnType<typeof createServiceClient>,
  layoutTemplateId: string,
): Promise<string | null> {
  const { data: slots } = await supabase
    .from('layout_template_asset_slots')
    .select('id, slot_key')
    .eq('layout_template_id', layoutTemplateId)
    .in('slot_key', ['primary', 'background']);

  if (!slots || slots.length === 0) return null;

  const primary = slots.find((s) => s.slot_key === 'primary');
  const bg = slots.find((s) => s.slot_key === 'background');
  return (primary ?? bg)?.id ?? null;
}

/** Generate a SKU using the same pattern as the existing createDesign action. */
function generateSku(slugBase: string): string {
  const skuBase = slugBase.toUpperCase().replace(/-/g, '');
  const skuSuffix = Date.now().toString(36).slice(-4).toUpperCase();
  return `${skuBase.slice(0, 10)}-57P-${skuSuffix}`;
}

// ─── Upload a single design file to Supabase storage ────────────────────────

export async function uploadDesignFile(formData: FormData): Promise<ActionResult> {
  const file = formData.get('file') as File | null;
  const storagePath = formData.get('storagePath') as string | null;

  if (!file || !storagePath) {
    return { success: false, error: 'File and storage path required.' };
  }

  const ext = file.name.split('.').pop()?.toLowerCase();
  if (!['png', 'jpg', 'jpeg', 'webp'].includes(ext ?? '')) {
    return { success: false, error: 'Only PNG, JPG, and WebP files are supported.' };
  }

  if (file.size > 20 * 1024 * 1024) {
    return { success: false, error: 'File exceeds 20MB limit.' };
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured.' };
  }

  const contentType =
    ext === 'png' ? 'image/png' :
    ext === 'webp' ? 'image/webp' :
    'image/jpeg';

  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadError } = await supabase.storage
    .from('assets')
    .upload(storagePath, buffer, { contentType, upsert: false });

  if (uploadError) {
    return { success: false, error: `Upload failed: ${uploadError.message}` };
  }

  const { data: urlData } = supabase.storage
    .from('assets')
    .getPublicUrl(storagePath);

  return { success: true, url: urlData.publicUrl };
}

// ─── Create draft from ZIP entry ────────────────────────────────────────────

export async function createDraftFromZipEntry(
  name: string,
  slug: string,
  imageUrl: string,
  thumbnailUrl: string | null,
  sourceZipName: string,
): Promise<ActionResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured.' };
  }

  // Deduplicate slug across drafts, suites, and DPIs
  let uniqueSlug = slug;
  try {
    uniqueSlug = await generateUniqueSlug(supabase, slug);
  } catch {
    return { success: false, error: `Slug "${slug}" is already in use.` };
  }

  const { data, error } = await supabase
    .from('design_uploads')
    .insert({
      name,
      slug: uniqueSlug,
      image_url: imageUrl,
      thumbnail_url: thumbnailUrl,
      source_zip_name: sourceZipName,
    })
    .select('id')
    .single();

  if (error) {
    return { success: false, error: `Failed to create draft: ${error.message}` };
  }

  revalidatePath('/admin/design-intake', 'layout');
  return { success: true, id: data.id, slug: uniqueSlug };
}

// ─── Delete draft upload ────────────────────────────────────────────────────

export async function deleteDesignUpload(id: string): Promise<ActionResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured.' };
  }

  const { error } = await supabase
    .from('design_uploads')
    .delete()
    .eq('id', id)
    .eq('status', 'draft');

  if (error) {
    return { success: false, error: `Failed to delete upload: ${error.message}` };
  }

  revalidatePath('/admin/design-intake', 'layout');
  return { success: true };
}

// ─── Create product from upload (via design template) ───────────────────────

export interface CreateProductInput {
  designUploadId: string;
  productName: string;
  slug: string;
  designTemplateId: string;
  pricingTemplateId: string;
}

export async function createProductFromUpload(
  input: CreateProductInput,
): Promise<ActionResult> {
  const trimmedName = input.productName.trim();
  const trimmedSlug = input.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');

  if (!trimmedName) {
    return { success: false, error: 'Product name is required.' };
  }
  if (!trimmedSlug || trimmedSlug.length < 3) {
    return { success: false, error: 'Slug must be at least 3 characters.' };
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured.' };
  }

  // 1. Resolve design template to get product_template_id + layout_template_id
  const { data: designTemplate } = await supabase
    .from('design_templates')
    .select('product_template_id, layout_template_id')
    .eq('id', input.designTemplateId)
    .single();

  if (!designTemplate) {
    return { success: false, error: 'Design template not found.' };
  }

  const { product_template_id: productTemplateId, layout_template_id: layoutTemplateId } = designTemplate;

  // 2. Resolve product_type_id from product_templates FK
  const productTypeId = await resolveProductTypeId(supabase, productTemplateId);
  if (!productTypeId) {
    return { success: false, error: 'Could not resolve product type for selected template.' };
  }

  // 3. Validate layout template has a published version
  const { data: layoutTemplate } = await supabase
    .from('layout_templates')
    .select('id, current_version')
    .eq('id', layoutTemplateId)
    .single();

  if (!layoutTemplate) {
    return { success: false, error: 'Layout template not found.' };
  }
  if (layoutTemplate.current_version == null) {
    return { success: false, error: 'Layout template has no published version.' };
  }

  // 4. Resolve asset slot
  const assetSlotId = await resolveAssetSlot(supabase, layoutTemplateId);
  if (!assetSlotId) {
    return { success: false, error: 'No asset slot found on layout template.' };
  }

  // 5. Generate unique slug
  let uniqueSlug: string;
  try {
    uniqueSlug = await generateUniqueSlug(supabase, trimmedSlug);
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Slug generation failed.' };
  }

  // 6. Generate SKU
  const sku = generateSku(uniqueSlug);

  // 7. Execute atomic transaction via RPC
  const { data: rpcResult, error: rpcErr } = await supabase.rpc('create_product_from_upload', {
    p_upload_id: input.designUploadId,
    p_product_name: trimmedName,
    p_slug: uniqueSlug,
    p_sku: sku,
    p_product_type_id: productTypeId,
    p_product_template_id: productTemplateId,
    p_layout_template_id: layoutTemplateId,
    p_layout_version: layoutTemplate.current_version,
    p_pricing_template_id: input.pricingTemplateId,
    p_asset_slot_id: assetSlotId,
  });

  if (rpcErr) {
    return { success: false, error: rpcErr.message };
  }

  const resultSlug = (rpcResult as { slug: string })?.slug ?? uniqueSlug;

  // Resolve product type slug to determine correct editor route
  const { data: productType } = await supabase
    .from('product_types')
    .select('slug')
    .eq('id', productTypeId)
    .single();

  const editorPath = productType?.slug === 'concertina-invitation' ? 'concertinas' : 'designs';

  revalidatePath('/admin/design-intake', 'layout');
  revalidatePath('/admin/designs', 'layout');
  revalidatePath('/admin/concertinas', 'layout');

  redirect(`/admin/${editorPath}/${resultSlug}`);
}

// ─── Duplicate design ───────────────────────────────────────────────────────

export async function duplicateDesign(sourceDpiId: string): Promise<ActionResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured.' };
  }

  // 1. Load source DPI
  const { data: sourceDpi } = await supabase
    .from('design_product_instances')
    .select('*')
    .eq('id', sourceDpiId)
    .single();

  if (!sourceDpi) {
    return { success: false, error: 'Source design not found.' };
  }

  // Load related data in parallel
  const [suiteRes, assetsRes, fieldOvRes, zoneOvRes] = await Promise.all([
    supabase.from('design_suites').select('*').eq('id', sourceDpi.design_suite_id).single(),
    supabase.from('dpi_placed_assets').select('*').eq('dpi_id', sourceDpiId),
    supabase.from('dpi_field_overrides').select('*').eq('dpi_id', sourceDpiId),
    supabase.from('dpi_zone_overrides').select('*').eq('dpi_id', sourceDpiId),
  ]);

  if (!suiteRes.data) {
    return { success: false, error: 'Source design suite not found.' };
  }

  const sourceSuite = suiteRes.data;

  // 2. Generate new identifiers — (Copy), (Copy 2), (Copy 3) pattern
  const copyMatch = sourceDpi.name.match(/\(Copy(?:\s(\d+))?\)\s*$/);
  let newName: string;
  if (copyMatch) {
    const nextNum = (parseInt(copyMatch[1] ?? '1', 10) + 1);
    newName = sourceDpi.name.replace(/\(Copy(?:\s\d+)?\)\s*$/, `(Copy ${nextNum})`);
  } else {
    newName = `${sourceDpi.name} (Copy)`;
  }
  const baseSlug = `${stripTrailingSuffix(sourceSuite.slug)}-copy`;

  let uniqueSlug: string;
  try {
    uniqueSlug = await generateUniqueSlug(supabase, baseSlug);
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Slug generation failed.' };
  }

  const sku = generateSku(uniqueSlug);

  // 3. Create new design suite
  const { data: newSuite, error: suiteErr } = await supabase
    .from('design_suites')
    .insert({
      name: newName,
      slug: uniqueSlug,
      description: sourceSuite.description,
      style_tags: sourceSuite.style_tags ?? [],
    })
    .select('id')
    .single();

  if (suiteErr || !newSuite) {
    return { success: false, error: `Failed to create design suite: ${suiteErr?.message}` };
  }

  // 4. Create new DPI — clone all template/layout/pricing refs, reset status
  const { data: newDpi, error: dpiErr } = await supabase
    .from('design_product_instances')
    .insert({
      product_type_id: sourceDpi.product_type_id,
      product_template_id: sourceDpi.product_template_id,
      layout_template_id: sourceDpi.layout_template_id,
      design_suite_id: newSuite.id,
      pricing_template_id: sourceDpi.pricing_template_id,
      layout_template_version: sourceDpi.layout_template_version,
      name: newName,
      slug: uniqueSlug,
      sku,
      default_accent_swatch_id: sourceDpi.default_accent_swatch_id,
      status: 'draft',
      is_active: false,
      preview_image_url: sourceDpi.preview_image_url,
      admin_notes: null,
      max_content_height_pct: sourceDpi.max_content_height_pct,
      max_content_width_pct: sourceDpi.max_content_width_pct,
      content_gap_mm: sourceDpi.content_gap_mm,
      has_reverse_side: sourceDpi.has_reverse_side,
      reverse_price_pence: sourceDpi.reverse_price_pence,
    })
    .select('id')
    .single();

  if (dpiErr || !newDpi) {
    return { success: false, error: `Failed to create duplicate: ${dpiErr?.message}` };
  }

  // 5. Clone placed assets
  const sourceAssets = assetsRes.data ?? [];
  if (sourceAssets.length > 0) {
    const assetInserts = sourceAssets.map((a: { asset_slot_id: string; asset_url: string }) => ({
      dpi_id: newDpi.id,
      asset_slot_id: a.asset_slot_id,
      asset_url: a.asset_url,
    }));
    await supabase.from('dpi_placed_assets').insert(assetInserts);
  }

  // 6. Clone field overrides
  const sourceFieldOvs = fieldOvRes.data ?? [];
  if (sourceFieldOvs.length > 0) {
    const fieldInserts = sourceFieldOvs.map((f: Record<string, unknown>) => {
      const { id: _id, dpi_id: _dpiId, created_at: _ca, updated_at: _ua, ...rest } = f;
      return { ...rest, dpi_id: newDpi.id };
    });
    await supabase.from('dpi_field_overrides').insert(fieldInserts);
  }

  // 7. Clone zone overrides
  const sourceZoneOvs = zoneOvRes.data ?? [];
  if (sourceZoneOvs.length > 0) {
    const zoneInserts = sourceZoneOvs.map((z: Record<string, unknown>) => {
      const { id: _id, dpi_id: _dpiId, created_at: _ca, updated_at: _ua, ...rest } = z;
      return { ...rest, dpi_id: newDpi.id };
    });
    await supabase.from('dpi_zone_overrides').insert(zoneInserts);
  }

  revalidatePath('/admin/designs', 'layout');
  return { success: true, slug: uniqueSlug };
}
