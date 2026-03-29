/**
 * Loads the data needed to build a personalisation snapshot for a DPI.
 *
 * Narrower than the product page loader: loads by DPI ID (not slug),
 * skips swatches and pricing, and returns only what the merge engine
 * and snapshot builder need.
 *
 * Uses service role key — called from server actions only.
 */

import { createServiceClient } from '../supabase/server';
import type {
  ProductTemplate,
  TypographyPreset,
  LayoutTemplateField,
  LayoutTemplateZone,
  LayoutTemplateAccentRule,
  LayoutTemplateAssetSlot,
  DPIPlacedAsset,
  DPIFieldOverride,
  DPIZoneOverride,
  GlobalColourSwatch,
} from '../types/schema';

export interface DPISnapshotData {
  dpiId: string;
  productTypeSlug: string;
  layoutTemplateVersion: number;
  productTemplate: ProductTemplate;
  typographyPresets: TypographyPreset[];
  baseFields: LayoutTemplateField[];
  baseZones: LayoutTemplateZone[];
  baseAccentRules: LayoutTemplateAccentRule[];
  baseAssetSlots: LayoutTemplateAssetSlot[];
  placedAssets: DPIPlacedAsset[];
  fieldOverrides: DPIFieldOverride[];
  zoneOverrides: DPIZoneOverride[];
  defaultAccentSwatch: GlobalColourSwatch | null;
}

export async function loadDPIForSnapshot(
  dpiId: string
): Promise<DPISnapshotData | null> {
  const supabase = createServiceClient();

  // Load the DPI row with product type slug
  const { data: dpi, error: dpiErr } = await supabase
    .from('design_product_instances')
    .select('id, product_type_id, product_template_id, layout_template_id, layout_template_version, default_accent_swatch_id')
    .eq('id', dpiId)
    .single();

  if (dpiErr || !dpi) return null;

  // Parallel queries
  const [
    ptResult, productTypeResult, fieldsResult, zonesResult, accentResult, slotsResult,
    foResult, zoResult, paResult,
  ] = await Promise.all([
    supabase.from('product_templates').select('*').eq('id', dpi.product_template_id).single(),
    supabase.from('product_types').select('slug').eq('id', dpi.product_type_id).single(),
    supabase.from('layout_template_fields').select('*').eq('layout_template_id', dpi.layout_template_id).order('sort_order'),
    supabase.from('layout_template_zones').select('*').eq('layout_template_id', dpi.layout_template_id),
    supabase.from('layout_template_accent_rules').select('*').eq('layout_template_id', dpi.layout_template_id),
    supabase.from('layout_template_asset_slots').select('*').eq('layout_template_id', dpi.layout_template_id).order('sort_order'),
    supabase.from('dpi_field_overrides').select('*').eq('dpi_id', dpiId),
    supabase.from('dpi_zone_overrides').select('*').eq('dpi_id', dpiId),
    supabase.from('dpi_placed_assets').select('*').eq('dpi_id', dpiId),
  ]);

  if (ptResult.error || !ptResult.data) return null;

  const baseFields = (fieldsResult.data ?? []).map(coerceField);
  const fieldOverrides = (foResult.data ?? []).map(coerceFieldOverride);
  const productTypeSlug = productTypeResult.data?.slug ?? 'unknown';

  // Collect preset IDs referenced by DB fields
  const presetIds = new Set<string>();
  for (const f of baseFields) {
    presetIds.add(f.typography_preset_id);
    if (f.connector_preset_id) presetIds.add(f.connector_preset_id);
  }
  for (const o of fieldOverrides) {
    if (o.typography_preset_id) presetIds.add(o.typography_preset_id);
    if (o.connector_preset_id) presetIds.add(o.connector_preset_id);
  }

  // Concertina has code-computed sections (timeline, RSVP) that reference
  // presets not linked to any DB field. Load ALL presets for the layout
  // template so the resolver can find them.
  const { data: rawPresets } = productTypeSlug === 'concertina-invitation'
    ? await supabase.from('typography_presets').select('*')
    : await supabase.from('typography_presets').select('*').in('id', Array.from(presetIds));

  // Load default accent swatch if set
  let defaultAccentSwatch: GlobalColourSwatch | null = null;
  if (dpi.default_accent_swatch_id) {
    const { data: sw } = await supabase
      .from('global_colour_swatches')
      .select('*')
      .eq('id', dpi.default_accent_swatch_id)
      .single();
    if (sw) defaultAccentSwatch = coerceSwatch(sw);
  }

  return {
    dpiId: dpi.id,
    productTypeSlug,
    layoutTemplateVersion: Number(dpi.layout_template_version),
    productTemplate: coerceProductTemplate(ptResult.data),
    typographyPresets: (rawPresets ?? []).map(coercePreset),
    baseFields,
    baseZones: (zonesResult.data ?? []).map(coerceZone),
    baseAccentRules: (accentResult.data ?? []).map(coerceAccentRule),
    baseAssetSlots: (slotsResult.data ?? []).map(coerceAssetSlot),
    placedAssets: (paResult.data ?? []).map(coercePlacedAsset),
    fieldOverrides,
    zoneOverrides: (zoResult.data ?? []).map(coerceZoneOverride),
    defaultAccentSwatch,
  };
}

// =============================================================================
// COERCION (same as load-product-page.ts — numeric columns from Supabase)
// =============================================================================

/* eslint-disable @typescript-eslint/no-explicit-any */

function num(v: unknown): number { return Number(v); }
function numOrNull(v: unknown): number | null { return v == null ? null : Number(v); }

function coerceProductTemplate(r: any): ProductTemplate {
  return { ...r, width_mm: num(r.width_mm), height_mm: num(r.height_mm), bleed_mm: num(r.bleed_mm), dpi: num(r.dpi) };
}
function coercePreset(r: any): TypographyPreset {
  return { ...r, font_weight: num(r.font_weight), font_size_pt: num(r.font_size_pt), line_height_ratio: num(r.line_height_ratio), letter_spacing_em: num(r.letter_spacing_em) };
}
function coerceField(r: any): LayoutTemplateField {
  return { ...r, max_characters: numOrNull(r.max_characters), max_lines: numOrNull(r.max_lines), sort_order: num(r.sort_order), y_position_mm: num(r.y_position_mm), x_center_mm: numOrNull(r.x_center_mm), width_pct: num(r.width_pct), min_font_size_pt: numOrNull(r.min_font_size_pt), max_font_size_pt: numOrNull(r.max_font_size_pt), names_line_spacing_mm: numOrNull(r.names_line_spacing_mm) };
}
function coerceZone(r: any): LayoutTemplateZone {
  return { ...r, top_mm: num(r.top_mm), left_mm: num(r.left_mm), width_mm: num(r.width_mm), height_mm: num(r.height_mm) };
}
function coerceAccentRule(r: any): LayoutTemplateAccentRule {
  return { ...r, opacity: num(r.opacity) };
}
function coerceAssetSlot(r: any): LayoutTemplateAssetSlot {
  return { ...r, z_index: num(r.z_index), x_mm: num(r.x_mm), y_mm: num(r.y_mm), width_mm: num(r.width_mm), height_mm: num(r.height_mm), opacity: num(r.opacity), sort_order: num(r.sort_order) };
}
function coercePlacedAsset(r: any): DPIPlacedAsset {
  return { ...r, x_mm: numOrNull(r.x_mm), y_mm: numOrNull(r.y_mm), width_mm: numOrNull(r.width_mm), height_mm: numOrNull(r.height_mm), opacity: numOrNull(r.opacity) };
}
function coerceFieldOverride(r: any): DPIFieldOverride {
  return { ...r, y_position_mm: numOrNull(r.y_position_mm), x_center_mm: numOrNull(r.x_center_mm), width_pct: numOrNull(r.width_pct), max_characters: numOrNull(r.max_characters), max_lines: numOrNull(r.max_lines), min_font_size_pt: numOrNull(r.min_font_size_pt), max_font_size_pt: numOrNull(r.max_font_size_pt), names_line_spacing_mm: numOrNull(r.names_line_spacing_mm) };
}
function coerceZoneOverride(r: any): DPIZoneOverride {
  return { ...r, top_mm: numOrNull(r.top_mm), left_mm: numOrNull(r.left_mm), width_mm: numOrNull(r.width_mm), height_mm: numOrNull(r.height_mm) };
}
function coerceSwatch(r: any): GlobalColourSwatch {
  return { ...r, sort_order: num(r.sort_order) };
}
