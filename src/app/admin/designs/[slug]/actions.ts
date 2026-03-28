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
      content_gap_mm: input.contentGapMm,
    };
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

    // Delete DPI overrides
    await supabase.from('dpi_field_overrides').delete().eq('dpi_id', dpiId);
    await supabase.from('dpi_zone_overrides').delete().eq('dpi_id', dpiId);
    await supabase.from('dpi_placed_assets').delete().eq('dpi_id', dpiId);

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
