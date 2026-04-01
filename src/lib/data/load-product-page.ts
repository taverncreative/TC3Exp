/**
 * TC3 — Product Page Data Loader
 *
 * Loads all data needed to render a single product page from Supabase.
 * Called from the server component. Returns typed data matching
 * ProductPageClientProps, or null if the slug doesn't resolve.
 *
 * Numeric coercion is isolated here — components receive clean typed data.
 */

import { createServerClient } from '../supabase/server';
import type {
  DesignProductInstance,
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
  PricingTier,
  DPICustomField,
} from '../types/schema';

// =============================================================================
// PUBLIC API
// =============================================================================

export interface ProductPageData {
  dpi: DesignProductInstance;
  productTypeSlug: string;
  productTemplate: ProductTemplate;
  typographyPresets: TypographyPreset[];
  baseFields: LayoutTemplateField[];
  baseZones: LayoutTemplateZone[];
  baseAccentRules: LayoutTemplateAccentRule[];
  baseAssetSlots: LayoutTemplateAssetSlot[];
  placedAssets: DPIPlacedAsset[];
  fieldOverrides: DPIFieldOverride[];
  zoneOverrides: DPIZoneOverride[];
  swatches: GlobalColourSwatch[];
  pricingTiers: PricingTier[];
  customFields: DPICustomField[];
}

/**
 * Loads all data for a product page by slug.
 * Returns null if the DPI does not exist, is not published, or is inactive.
 */
export async function loadProductPageData(
  slug: string
): Promise<ProductPageData | null> {
  let supabase;
  try {
    supabase = createServerClient();
  } catch {
    // Supabase not configured — return null so the page 404s gracefully
    return null;
  }

  // 1. Load DPI by slug (RLS ensures only published + active are visible)
  const { data: rawDpi, error: dpiError } = await supabase
    .from('design_product_instances')
    .select('*')
    .eq('slug', slug)
    .single();

  if (dpiError || !rawDpi) return null;

  const dpi = coerceDpi(rawDpi);

  // 2. Parallel queries for all related data
  const [
    productTemplateResult,
    productTypeResult,
    fieldsResult,
    zonesResult,
    accentRulesResult,
    assetSlotsResult,
    fieldOverridesResult,
    zoneOverridesResult,
    placedAssetsResult,
    swatchesResult,
    pricingTiersResult,
    customFieldsResult,
  ] = await Promise.all([
    supabase
      .from('product_templates')
      .select('*')
      .eq('id', dpi.product_template_id)
      .single(),
    supabase
      .from('product_types')
      .select('slug')
      .eq('id', dpi.product_type_id)
      .single(),
    supabase
      .from('layout_template_fields')
      .select('*')
      .eq('layout_template_id', dpi.layout_template_id)
      .order('sort_order'),
    supabase
      .from('layout_template_zones')
      .select('*')
      .eq('layout_template_id', dpi.layout_template_id),
    supabase
      .from('layout_template_accent_rules')
      .select('*')
      .eq('layout_template_id', dpi.layout_template_id),
    supabase
      .from('layout_template_asset_slots')
      .select('*')
      .eq('layout_template_id', dpi.layout_template_id)
      .order('sort_order'),
    supabase
      .from('dpi_field_overrides')
      .select('*')
      .eq('dpi_id', dpi.id),
    supabase
      .from('dpi_zone_overrides')
      .select('*')
      .eq('dpi_id', dpi.id),
    supabase
      .from('dpi_placed_assets')
      .select('*')
      .eq('dpi_id', dpi.id),
    supabase
      .from('global_colour_swatches')
      .select('*')
      .eq('is_active', true)
      .order('sort_order'),
    supabase
      .from('pricing_tiers')
      .select('*')
      .eq('pricing_template_id', dpi.pricing_template_id)
      .order('min_quantity'),
    supabase
      .from('dpi_custom_fields')
      .select('*')
      .eq('dpi_id', dpi.id)
      .order('sort_order'),
  ]);

  // Bail if critical data is missing
  if (productTemplateResult.error || !productTemplateResult.data) return null;
  if (fieldsResult.error) return null;

  const baseFields = (fieldsResult.data ?? []).map(coerceField);

  // 3. Collect all referenced typography preset IDs
  const presetIds = new Set<string>();
  for (const field of baseFields) {
    presetIds.add(field.typography_preset_id);
    if (field.connector_preset_id) presetIds.add(field.connector_preset_id);
  }
  const fieldOverrides = (fieldOverridesResult.data ?? []).map(coerceFieldOverride);
  for (const override of fieldOverrides) {
    if (override.typography_preset_id) presetIds.add(override.typography_preset_id);
    if (override.connector_preset_id) presetIds.add(override.connector_preset_id);
  }
  const customFields: DPICustomField[] = (customFieldsResult.data ?? []).map(coerceCustomField);
  for (const cf of customFields) {
    if (cf.typography_preset_id) presetIds.add(cf.typography_preset_id);
    if (cf.repeater_header_preset_id) presetIds.add(cf.repeater_header_preset_id);
    if (cf.repeater_body_preset_id) presetIds.add(cf.repeater_body_preset_id);
  }

  // 4. Load referenced typography presets
  const { data: rawPresets } = await supabase
    .from('typography_presets')
    .select('*')
    .in('id', Array.from(presetIds));

  return {
    dpi,
    productTypeSlug: productTypeResult.data?.slug ?? 'unknown',
    productTemplate: coerceProductTemplate(productTemplateResult.data),
    typographyPresets: (rawPresets ?? []).map(coerceTypographyPreset),
    baseFields,
    baseZones: (zonesResult.data ?? []).map(coerceZone),
    baseAccentRules: (accentRulesResult.data ?? []).map(coerceAccentRule),
    baseAssetSlots: (assetSlotsResult.data ?? []).map(coerceAssetSlot),
    placedAssets: (placedAssetsResult.data ?? []).map(coercePlacedAsset),
    fieldOverrides,
    zoneOverrides: (zoneOverridesResult.data ?? []).map(coerceZoneOverride),
    swatches: (swatchesResult.data ?? []).map(coerceSwatch),
    pricingTiers: (pricingTiersResult.data ?? []).map(coercePricingTier),
    customFields,
  };
}

// =============================================================================
// NUMERIC COERCION
//
// Supabase returns numeric(x,y) columns as strings.
// All coercion is isolated here — components receive clean numbers.
// =============================================================================

function num(v: unknown): number {
  return Number(v);
}

function numOrNull(v: unknown): number | null {
  return v == null ? null : Number(v);
}

/* eslint-disable @typescript-eslint/no-explicit-any */

function coerceDpi(row: any): DesignProductInstance {
  return {
    ...row,
    layout_template_version: num(row.layout_template_version),
  };
}

function coerceProductTemplate(row: any): ProductTemplate {
  return {
    ...row,
    width_mm: num(row.width_mm),
    height_mm: num(row.height_mm),
    bleed_mm: num(row.bleed_mm),
    dpi: num(row.dpi),
  };
}

function coerceTypographyPreset(row: any): TypographyPreset {
  return {
    ...row,
    font_weight: num(row.font_weight),
    font_size_pt: num(row.font_size_pt),
    line_height_ratio: num(row.line_height_ratio),
    letter_spacing_em: num(row.letter_spacing_em),
  };
}

function coerceField(row: any): LayoutTemplateField {
  return {
    ...row,
    max_characters: numOrNull(row.max_characters),
    max_lines: numOrNull(row.max_lines),
    sort_order: num(row.sort_order),
    y_position_mm: num(row.y_position_mm),
    x_center_mm: numOrNull(row.x_center_mm),
    width_pct: num(row.width_pct),
    min_font_size_pt: numOrNull(row.min_font_size_pt),
    max_font_size_pt: numOrNull(row.max_font_size_pt),
    names_line_spacing_mm: numOrNull(row.names_line_spacing_mm),
  };
}

function coerceZone(row: any): LayoutTemplateZone {
  return {
    ...row,
    top_mm: num(row.top_mm),
    left_mm: num(row.left_mm),
    width_mm: num(row.width_mm),
    height_mm: num(row.height_mm),
  };
}

function coerceAccentRule(row: any): LayoutTemplateAccentRule {
  return {
    ...row,
    opacity: num(row.opacity),
  };
}

function coerceAssetSlot(row: any): LayoutTemplateAssetSlot {
  return {
    ...row,
    z_index: num(row.z_index),
    x_mm: num(row.x_mm),
    y_mm: num(row.y_mm),
    width_mm: num(row.width_mm),
    height_mm: num(row.height_mm),
    opacity: num(row.opacity),
    sort_order: num(row.sort_order),
  };
}

function coercePlacedAsset(row: any): DPIPlacedAsset {
  return {
    ...row,
    x_mm: numOrNull(row.x_mm),
    y_mm: numOrNull(row.y_mm),
    width_mm: numOrNull(row.width_mm),
    height_mm: numOrNull(row.height_mm),
    opacity: numOrNull(row.opacity),
  };
}

function coerceFieldOverride(row: any): DPIFieldOverride {
  return {
    ...row,
    y_position_mm: numOrNull(row.y_position_mm),
    x_center_mm: numOrNull(row.x_center_mm),
    width_pct: numOrNull(row.width_pct),
    max_characters: numOrNull(row.max_characters),
    max_lines: numOrNull(row.max_lines),
    min_font_size_pt: numOrNull(row.min_font_size_pt),
    max_font_size_pt: numOrNull(row.max_font_size_pt),
    names_line_spacing_mm: numOrNull(row.names_line_spacing_mm),
  };
}

function coerceZoneOverride(row: any): DPIZoneOverride {
  return {
    ...row,
    top_mm: numOrNull(row.top_mm),
    left_mm: numOrNull(row.left_mm),
    width_mm: numOrNull(row.width_mm),
    height_mm: numOrNull(row.height_mm),
  };
}

function coerceSwatch(row: any): GlobalColourSwatch {
  return {
    ...row,
    sort_order: num(row.sort_order),
  };
}

function coercePricingTier(row: any): PricingTier {
  return {
    ...row,
    min_quantity: num(row.min_quantity),
    max_quantity: numOrNull(row.max_quantity),
    unit_price_pence: num(row.unit_price_pence),
    sort_order: num(row.sort_order),
  };
}

function coerceCustomField(row: any): DPICustomField {
  return {
    ...row,
    sort_order: num(row.sort_order),
    max_font_size_pt: numOrNull(row.max_font_size_pt),
    width_pct: num(row.width_pct),
  };
}
