/**
 * TC3 — Design Config Loader (Admin)
 *
 * Same shape as loadProductPageData but uses service role key
 * so it can load draft/unpublished DPIs for admin configuration.
 */

import { createServiceClient } from '../supabase/server';
import type { ProductPageData } from './load-product-page';
import type { TypographyPreset, DPICustomField } from '../types/schema';

// Re-export the type
export type { ProductPageData };

export interface DesignConfigData extends ProductPageData {
  allTypographyPresets: TypographyPreset[];
  customFields: DPICustomField[];
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function num(v: unknown): number { return Number(v); }
function numOrNull(v: unknown): number | null { return v == null ? null : Number(v); }

export async function loadDesignConfigData(
  slug: string
): Promise<DesignConfigData | null> {
  const supabase = createServiceClient();

  // Load DPI by slug — no RLS filter, includes draft/inactive
  const { data: rawDpi, error: dpiError } = await supabase
    .from('design_product_instances')
    .select('*')
    .eq('slug', slug)
    .single();

  if (dpiError || !rawDpi) return null;

  const dpi = { ...rawDpi, layout_template_version: num(rawDpi.layout_template_version) };

  // Parallel queries for all related data
  const [
    ptRes, productTypeRes, fieldsRes, zonesRes, arRes, slotsRes,
    foRes, zoRes, paRes, swRes, prRes, cfRes,
  ] = await Promise.all([
    supabase.from('product_templates').select('*').eq('id', dpi.product_template_id).single(),
    supabase.from('product_types').select('slug').eq('id', dpi.product_type_id).single(),
    supabase.from('layout_template_fields').select('*').eq('layout_template_id', dpi.layout_template_id).order('sort_order'),
    supabase.from('layout_template_zones').select('*').eq('layout_template_id', dpi.layout_template_id),
    supabase.from('layout_template_accent_rules').select('*').eq('layout_template_id', dpi.layout_template_id),
    supabase.from('layout_template_asset_slots').select('*').eq('layout_template_id', dpi.layout_template_id).order('sort_order'),
    supabase.from('dpi_field_overrides').select('*').eq('dpi_id', dpi.id),
    supabase.from('dpi_zone_overrides').select('*').eq('dpi_id', dpi.id),
    supabase.from('dpi_placed_assets').select('*').eq('dpi_id', dpi.id),
    supabase.from('global_colour_swatches').select('*').eq('is_active', true).order('sort_order'),
    supabase.from('pricing_tiers').select('*').eq('pricing_template_id', dpi.pricing_template_id).order('min_quantity'),
    supabase.from('dpi_custom_fields').select('*').eq('dpi_id', dpi.id).order('sort_order'),
  ]);

  if (ptRes.error || !ptRes.data) return null;

  const baseFields = (fieldsRes.data ?? []).map((r: any) => ({
    ...r, max_characters: numOrNull(r.max_characters), max_lines: numOrNull(r.max_lines),
    sort_order: num(r.sort_order), y_position_mm: num(r.y_position_mm),
    x_center_mm: numOrNull(r.x_center_mm), width_pct: num(r.width_pct),
    min_font_size_pt: numOrNull(r.min_font_size_pt), max_font_size_pt: numOrNull(r.max_font_size_pt),
    names_line_spacing_mm: numOrNull(r.names_line_spacing_mm),
  }));

  const fieldOverrides = (foRes.data ?? []).map((r: any) => ({
    ...r, y_position_mm: numOrNull(r.y_position_mm), x_center_mm: numOrNull(r.x_center_mm),
    width_pct: numOrNull(r.width_pct), max_characters: numOrNull(r.max_characters),
    max_lines: numOrNull(r.max_lines), min_font_size_pt: numOrNull(r.min_font_size_pt),
    max_font_size_pt: numOrNull(r.max_font_size_pt), names_line_spacing_mm: numOrNull(r.names_line_spacing_mm),
  }));

  const customFields: DPICustomField[] = (cfRes.data ?? []).map((r: any) => ({
    ...r,
    sort_order: num(r.sort_order),
    max_font_size_pt: numOrNull(r.max_font_size_pt),
    width_pct: num(r.width_pct),
  }));

  // Collect and load typography presets
  const presetIds = new Set<string>();
  for (const f of baseFields) {
    presetIds.add(f.typography_preset_id);
    if (f.connector_preset_id) presetIds.add(f.connector_preset_id);
  }
  for (const o of fieldOverrides) {
    if (o.typography_preset_id) presetIds.add(o.typography_preset_id);
    if (o.connector_preset_id) presetIds.add(o.connector_preset_id);
  }
  for (const cf of customFields) {
    if (cf.typography_preset_id) presetIds.add(cf.typography_preset_id);
    if (cf.repeater_header_preset_id) presetIds.add(cf.repeater_header_preset_id);
    if (cf.repeater_body_preset_id) presetIds.add(cf.repeater_body_preset_id);
    if (cf.connector_preset_id) presetIds.add(cf.connector_preset_id);
  }

  // Load presets: referenced ones for the merge engine, ALL for the config dropdown
  const [referencedPresetsRes, allPresetsRes] = await Promise.all([
    supabase.from('typography_presets').select('*').in('id', Array.from(presetIds)),
    supabase.from('typography_presets').select('*').order('name'),
  ]);

  const rawPresets = referencedPresetsRes.data;
  const coercePreset = (r: any): TypographyPreset => ({
    ...r, font_weight: num(r.font_weight), font_size_pt: num(r.font_size_pt),
    line_height_ratio: num(r.line_height_ratio), letter_spacing_em: num(r.letter_spacing_em),
  });

  return {
    dpi,
    productTypeSlug: productTypeRes.data?.slug ?? 'unknown',
    productTemplate: { ...ptRes.data, width_mm: num(ptRes.data.width_mm), height_mm: num(ptRes.data.height_mm), bleed_mm: num(ptRes.data.bleed_mm), dpi: num(ptRes.data.dpi) },
    typographyPresets: (rawPresets ?? []).map(coercePreset),
    allTypographyPresets: (allPresetsRes.data ?? []).map(coercePreset),
    baseFields,
    baseZones: (zonesRes.data ?? []).map((r: any) => ({ ...r, top_mm: num(r.top_mm), left_mm: num(r.left_mm), width_mm: num(r.width_mm), height_mm: num(r.height_mm) })),
    baseAccentRules: (arRes.data ?? []).map((r: any) => ({ ...r, opacity: num(r.opacity) })),
    baseAssetSlots: (slotsRes.data ?? []).map((r: any) => ({ ...r, z_index: num(r.z_index), x_mm: num(r.x_mm), y_mm: num(r.y_mm), width_mm: num(r.width_mm), height_mm: num(r.height_mm), opacity: num(r.opacity), sort_order: num(r.sort_order) })),
    placedAssets: (paRes.data ?? []).map((r: any) => ({ ...r, x_mm: numOrNull(r.x_mm), y_mm: numOrNull(r.y_mm), width_mm: numOrNull(r.width_mm), height_mm: numOrNull(r.height_mm), opacity: numOrNull(r.opacity) })),
    fieldOverrides,
    zoneOverrides: (zoRes.data ?? []).map((r: any) => ({ ...r, top_mm: numOrNull(r.top_mm), left_mm: numOrNull(r.left_mm), width_mm: numOrNull(r.width_mm), height_mm: numOrNull(r.height_mm) })),
    swatches: (swRes.data ?? []).map((r: any) => ({ ...r, sort_order: num(r.sort_order) })),
    pricingTiers: (prRes.data ?? []).map((r: any) => ({ ...r, min_quantity: num(r.min_quantity), max_quantity: numOrNull(r.max_quantity), unit_price_pence: num(r.unit_price_pence), sort_order: num(r.sort_order) })),
    customFields,
  };
}
