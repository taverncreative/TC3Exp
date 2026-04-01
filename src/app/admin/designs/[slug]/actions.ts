'use server';

import { revalidatePath } from 'next/cache';
import { createServiceClient } from '@/lib/supabase/server';

// =============================================================================
// TYPES
// =============================================================================

export interface FieldOverrideUpdate {
  layoutFieldId: string;
  label: string | null;                    // null = inherited from base template
  placeholder: string | null;             // null = inherited from base template
  defaultValue: string | null;            // null = inherited from base template
  yPositionMm: number | null;              // null = reset to inherited
  widthPct: number | null;                 // null = reset to inherited
  typographyPresetId: string | null;       // null = inherited from base field
  connectorPresetId: string | null;        // null = inherited (paired_names only)
  minFontSizePt: number | null;            // null = inherited
  maxFontSizePt: number | null;            // null = inherited
  isAccentColored: boolean | null;         // null = inherited
  connectorIsAccentColored: boolean | null; // null = inherited (paired_names only)
  isHidden: boolean | null;                // true = hidden on this design
  isRemoved: boolean | null;               // true = removed from this design
  namesOnOneLine: boolean | null;          // true = render names on single line
  namesLineSpacingMm: number | null;       // null = inherited (paired_names only)
  strokeWeightPx: number | null;           // null = inherited
  letterSpacingEm: number | null;          // null = inherited from preset
  textTransform: string | null;            // null = inherited from preset
  connectorFontSizePt: number | null;     // null = scale with name font
}

export interface SaveDesignConfigInput {
  dpiId: string;
  cardFrontUrl: string;
  thumbnailUrl: string;
  defaultAccentSwatchId: string | null;
  maxContentHeightPct: number;
  maxContentWidthPct: number;
  contentGapMm: number;
  /** Per-panel layout settings (concertina). Stored as JSONB. */
  panelSettings?: Record<string, { maxHeightPct: number; maxWidthPct: number; gapMm: number }>;
  fieldOverrides: FieldOverrideUpdate[];
}

export interface SaveResult {
  success: boolean;
  error?: string;
}

// =============================================================================
// SERVER ACTION
// =============================================================================

export async function saveDesignConfig(
  input: SaveDesignConfigInput
): Promise<SaveResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  try {
    // 1. Update card front asset URL
    const { error: assetError } = await supabase
      .from('dpi_placed_assets')
      .update({ asset_url: input.cardFrontUrl })
      .eq('dpi_id', input.dpiId);

    if (assetError) {
      return { success: false, error: `Asset update failed: ${assetError.message}` };
    }

    // 2. Update thumbnail URL and default accent swatch
    const dpiUpdate: Record<string, unknown> = {
      preview_image_url: input.thumbnailUrl,
      max_content_height_pct: input.maxContentHeightPct,
      max_content_width_pct: input.maxContentWidthPct,
    };
    if (input.panelSettings) {
      dpiUpdate.panel_settings = input.panelSettings;
    }
    if (input.defaultAccentSwatchId !== null) {
      dpiUpdate.default_accent_swatch_id = input.defaultAccentSwatchId;
    }
    const { error: thumbError } = await supabase
      .from('design_product_instances')
      .update(dpiUpdate)
      .eq('id', input.dpiId);

    if (thumbError) {
      return { success: false, error: `DPI update failed: ${thumbError.message}` };
    }

    // 3. Upsert field overrides
    for (const field of input.fieldOverrides) {
      const allNull =
        field.label === null &&
        field.placeholder === null &&
        field.defaultValue === null &&
        field.yPositionMm === null &&
        field.widthPct === null &&
        field.typographyPresetId === null &&
        field.connectorPresetId === null &&
        field.minFontSizePt === null &&
        field.maxFontSizePt === null &&
        field.namesLineSpacingMm === null &&
        field.isAccentColored === null &&
        field.connectorIsAccentColored === null &&
        field.isHidden === null &&
        field.isRemoved === null &&
        field.namesOnOneLine === null &&
        field.strokeWeightPx === null &&
        field.letterSpacingEm === null &&
        field.textTransform === null &&
        field.connectorFontSizePt === null;

      if (allNull) {
        // All overrides cleared — delete the override row if it exists
        await supabase
          .from('dpi_field_overrides')
          .delete()
          .eq('dpi_id', input.dpiId)
          .eq('layout_field_id', field.layoutFieldId);
      } else {
        // Upsert: insert or update the override row
        const { error: upsertError } = await supabase
          .from('dpi_field_overrides')
          .upsert(
            {
              dpi_id: input.dpiId,
              layout_field_id: field.layoutFieldId,
              label: field.label,
              placeholder: field.placeholder,
              default_value: field.defaultValue,
              y_position_mm: field.yPositionMm,
              width_pct: field.widthPct,
              typography_preset_id: field.typographyPresetId,
              connector_preset_id: field.connectorPresetId,
              min_font_size_pt: field.minFontSizePt,
              max_font_size_pt: field.maxFontSizePt,
              is_accent_colored: field.isAccentColored,
              connector_is_accent_colored: field.connectorIsAccentColored,
              is_hidden: field.isHidden,
              is_removed: field.isRemoved,
              names_on_one_line: field.namesOnOneLine,
              names_line_spacing_mm: field.namesLineSpacingMm,
              stroke_weight_px: field.strokeWeightPx,
              letter_spacing_em: field.letterSpacingEm,
              text_transform: field.textTransform,
              connector_font_size_pt: field.connectorFontSizePt,
            },
            { onConflict: 'dpi_id,layout_field_id' }
          );

        if (upsertError) {
          return {
            success: false,
            error: `Override upsert failed: ${upsertError.message}`,
          };
        }
      }
    }

    // Revalidate the product page so changes are visible immediately
    revalidatePath('/products', 'layout');
    revalidatePath('/invitations', 'layout');

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unknown error',
    };
  }
}

// =============================================================================
// PUBLISH / UNPUBLISH
// =============================================================================

export async function toggleDesignPublish(
  dpiId: string,
  publish: boolean,
): Promise<SaveResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  const { error } = await supabase
    .from('design_product_instances')
    .update({
      status: publish ? 'published' : 'draft',
      is_active: publish,
      published_at: publish ? new Date().toISOString() : null,
    })
    .eq('id', dpiId);

  if (error) {
    return { success: false, error: `Publish toggle failed: ${error.message}` };
  }

  return { success: true };
}

// =============================================================================
// TEMPLATE FIELD MANAGEMENT
// =============================================================================

export interface TemplateFieldUpdate {
  id: string;
  sort_order: number;
  isRequired: boolean;
}

export interface AddTemplateFieldInput {
  layoutTemplateId: string;
  fieldKey: string;
  label: string;
  fieldType: string;
  section: string;
  placeholder: string | null;
  defaultValue: string | null;
  sortOrder: number;
  typographyPresetId: string;
  yPositionMm: number;
  widthPct: number;
  isRequired: boolean;
}

export async function updateTemplateFields(
  fields: TemplateFieldUpdate[],
): Promise<SaveResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  for (const field of fields) {
    const { error } = await supabase
      .from('layout_template_fields')
      .update({
        sort_order: field.sort_order,
        is_required: field.isRequired,
      })
      .eq('id', field.id);

    if (error) {
      return { success: false, error: `Field update failed: ${error.message}` };
    }
  }

  return { success: true };
}

export async function addTemplateField(
  input: AddTemplateFieldInput,
): Promise<SaveResult & { fieldId?: string }> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  const { data, error } = await supabase
    .from('layout_template_fields')
    .insert({
      layout_template_id: input.layoutTemplateId,
      field_key: input.fieldKey,
      label: input.label,
      side: 'front',
      section: input.section,
      field_type: input.fieldType,
      placeholder: input.placeholder,
      default_value: input.defaultValue,
      sort_order: input.sortOrder,
      typography_preset_id: input.typographyPresetId,
      y_position_mm: input.yPositionMm,
      width_pct: input.widthPct,
      is_required: input.isRequired,
      is_accent_colored: false,
      max_characters: 80,
    })
    .select('id')
    .single();

  if (error) {
    return { success: false, error: `Add field failed: ${error.message}` };
  }

  return { success: true, fieldId: data.id };
}

export async function removeTemplateField(
  fieldId: string,
): Promise<SaveResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  const { error } = await supabase
    .from('layout_template_fields')
    .delete()
    .eq('id', fieldId);

  if (error) {
    return { success: false, error: `Remove field failed: ${error.message}` };
  }

  return { success: true };
}

// =============================================================================
// CUSTOM FIELDS
// =============================================================================

export interface AddCustomFieldInput {
  dpiId: string;
  fieldType: 'short_text' | 'long_text' | 'repeater' | 'names' | 'date' | 'timeline';
  label: string;
  section?: string;
}

export async function addCustomField(
  input: AddCustomFieldInput,
): Promise<SaveResult & { field?: unknown }> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  // Generate unique field_key
  const slugLabel = input.label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 30);
  const fieldKey = `custom_${slugLabel}_${Date.now().toString(36).slice(-4)}`;

  // Get next sort_order
  const { data: existing } = await supabase
    .from('dpi_custom_fields')
    .select('sort_order')
    .eq('dpi_id', input.dpiId)
    .order('sort_order', { ascending: false })
    .limit(1);
  const nextSort = (existing?.[0]?.sort_order ?? -1) + 1;

  // Default value per type
  const defaultValue = input.fieldType === 'repeater'
    ? JSON.stringify([{ header: 'Heading', body: 'Description text goes here' }])
    : input.fieldType === 'names'
    ? JSON.stringify({ name1: 'Your Name', name2: 'Partner Name', connector: '&' })
    : input.fieldType === 'date'
    ? '2028-07-14'
    : input.fieldType === 'timeline'
    ? JSON.stringify({ eventCount: 7, icons: ['Church-Ceremony', 'ChampagneToast-Reception', 'PlaceSetting-Dinner', 'CoupleDancing-FirstDance', 'TieredCake-Reception', 'PartyPopper-Celebration', 'Carriage-Exit'] })
    : null;

  const placeholder = input.fieldType === 'short_text' || input.fieldType === 'long_text'
    ? 'Enter text...'
    : input.fieldType === 'date' ? 'Select a date' : null;

  const { data, error } = await supabase
    .from('dpi_custom_fields')
    .insert({
      dpi_id: input.dpiId,
      field_key: fieldKey,
      field_type: input.fieldType,
      label: input.label,
      placeholder,
      default_value: defaultValue,
      sort_order: nextSort,
      width_pct: 80,
      section: input.section ?? (input.fieldType === 'timeline' ? 'panel_3' : 'panel_2'),
      ...(input.fieldType === 'short_text' || input.fieldType === 'long_text' || input.fieldType === 'date' ? {
        text_transform: 'uppercase',
      } : {}),
      ...(input.fieldType === 'date' ? {
        display_format: 'D MMMM YYYY',
      } : {}),
      ...(input.fieldType === 'names' ? {
        names_connector: '&',
        names_on_one_line: false,
        names_line_spacing_mm: 4.6,
      } : {}),
    })
    .select('*')
    .single();

  if (error) {
    return { success: false, error: `Add custom field failed: ${error.message}` };
  }

  revalidatePath('/products', 'layout');
  return { success: true, field: data };
}

export interface UpdateCustomFieldInput {
  id: string;
  label?: string;
  placeholder?: string | null;
  defaultValue?: string | null;
  typographyPresetId?: string | null;
  maxFontSizePt?: number | null;
  widthPct?: number;
  isAccentColored?: boolean;
  repeaterHeaderPresetId?: string | null;
  repeaterBodyPresetId?: string | null;
  section?: string;
  strokeWeightPx?: number | null;
  letterSpacingEm?: number | null;
  textTransform?: string | null;
  connectorPresetId?: string | null;
  namesOnOneLine?: boolean;
  namesLineSpacingMm?: number | null;
  connectorIsAccentColored?: boolean;
  displayFormat?: string | null;
}

export async function updateCustomField(
  input: UpdateCustomFieldInput,
): Promise<SaveResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  const update: Record<string, unknown> = {};
  if (input.label !== undefined) update.label = input.label;
  if (input.placeholder !== undefined) update.placeholder = input.placeholder;
  if (input.defaultValue !== undefined) update.default_value = input.defaultValue;
  if (input.typographyPresetId !== undefined) update.typography_preset_id = input.typographyPresetId;
  if (input.maxFontSizePt !== undefined) update.max_font_size_pt = input.maxFontSizePt;
  if (input.widthPct !== undefined) update.width_pct = input.widthPct;
  if (input.isAccentColored !== undefined) update.is_accent_colored = input.isAccentColored;
  if (input.repeaterHeaderPresetId !== undefined) update.repeater_header_preset_id = input.repeaterHeaderPresetId;
  if (input.repeaterBodyPresetId !== undefined) update.repeater_body_preset_id = input.repeaterBodyPresetId;
  if (input.section !== undefined) update.section = input.section;
  if (input.strokeWeightPx !== undefined) update.stroke_weight_px = input.strokeWeightPx;
  if (input.letterSpacingEm !== undefined) update.letter_spacing_em = input.letterSpacingEm;
  if (input.textTransform !== undefined) update.text_transform = input.textTransform;
  if (input.connectorPresetId !== undefined) update.connector_preset_id = input.connectorPresetId;
  if (input.namesOnOneLine !== undefined) update.names_on_one_line = input.namesOnOneLine;
  if (input.namesLineSpacingMm !== undefined) update.names_line_spacing_mm = input.namesLineSpacingMm;
  if (input.connectorIsAccentColored !== undefined) update.connector_is_accent_colored = input.connectorIsAccentColored;
  if (input.displayFormat !== undefined) update.display_format = input.displayFormat;

  const { error } = await supabase
    .from('dpi_custom_fields')
    .update(update)
    .eq('id', input.id);

  if (error) {
    return { success: false, error: `Update custom field failed: ${error.message}` };
  }

  revalidatePath('/products', 'layout');
  return { success: true };
}

export async function deleteCustomField(id: string): Promise<SaveResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  const { error } = await supabase
    .from('dpi_custom_fields')
    .delete()
    .eq('id', id);

  if (error) {
    return { success: false, error: `Delete custom field failed: ${error.message}` };
  }

  revalidatePath('/products', 'layout');
  return { success: true };
}

export async function reorderCustomFields(
  dpiId: string,
  orderedIds: string[],
): Promise<SaveResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  for (let i = 0; i < orderedIds.length; i++) {
    const { error } = await supabase
      .from('dpi_custom_fields')
      .update({ sort_order: i })
      .eq('id', orderedIds[i])
      .eq('dpi_id', dpiId);

    if (error) {
      return { success: false, error: `Reorder failed: ${error.message}` };
    }
  }

  revalidatePath('/products', 'layout');
  return { success: true };
}

// =============================================================================
// DELETE DESIGN
// =============================================================================

export async function deleteDesign(
  dpiId: string,
): Promise<SaveResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  try {
    // Delete in dependency order: overrides → placed assets → DPI → suite
    // Get the design suite ID first
    const { data: dpiData } = await supabase
      .from('design_product_instances')
      .select('design_suite_id')
      .eq('id', dpiId)
      .single();

    // Delete DPI overrides and custom fields
    await supabase.from('dpi_field_overrides').delete().eq('dpi_id', dpiId);
    await supabase.from('dpi_zone_overrides').delete().eq('dpi_id', dpiId);
    await supabase.from('dpi_placed_assets').delete().eq('dpi_id', dpiId);
    await supabase.from('dpi_custom_fields').delete().eq('dpi_id', dpiId);

    // Delete the DPI
    const { error: dpiError } = await supabase
      .from('design_product_instances')
      .delete()
      .eq('id', dpiId);

    if (dpiError) {
      return { success: false, error: `Delete DPI failed: ${dpiError.message}` };
    }

    // Delete the design suite if no other DPIs reference it
    if (dpiData?.design_suite_id) {
      const { count } = await supabase
        .from('design_product_instances')
        .select('id', { count: 'exact', head: true })
        .eq('design_suite_id', dpiData.design_suite_id);

      if (count === 0) {
        await supabase.from('design_suites').delete().eq('id', dpiData.design_suite_id);
      }
    }

    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Unknown error' };
  }
}
