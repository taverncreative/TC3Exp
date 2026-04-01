'use server';

import { revalidatePath } from 'next/cache';
import { createServiceClient } from '@/lib/supabase/server';
import type { FieldTemplate, FieldTemplateConfig, CustomFieldType } from '@/lib/types/schema';

// =============================================================================
// TYPES
// =============================================================================

interface SaveResult {
  success: boolean;
  error?: string;
}

// =============================================================================
// SAVE FIELD TO BANK
// =============================================================================

interface SaveFieldToBankInput {
  name: string;
  fieldType: CustomFieldType;
  tags?: string[];
  config: FieldTemplateConfig;
  sourceDpiId?: string;
  sourceFieldKey?: string;
}

export async function saveFieldToBank(
  input: SaveFieldToBankInput,
): Promise<SaveResult & { template?: FieldTemplate }> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  try {
    const { data, error } = await supabase
      .from('field_templates')
      .insert({
        name: input.name,
        field_type: input.fieldType,
        tags: input.tags ?? [],
        config: input.config,
        source_dpi_id: input.sourceDpiId ?? null,
        source_field_key: input.sourceFieldKey ?? null,
      })
      .select('*')
      .single();

    if (error) {
      return { success: false, error: `Save to field bank failed: ${error.message}` };
    }

    return { success: true, template: data as FieldTemplate };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unknown error',
    };
  }
}

// =============================================================================
// LOAD FIELD BANK
// =============================================================================

export async function loadFieldBank(): Promise<{
  templates: FieldTemplate[];
  error?: string;
}> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { templates: [], error: 'Service client not configured' };
  }

  try {
    const { data, error } = await supabase
      .from('field_templates')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      return { templates: [], error: `Load field bank failed: ${error.message}` };
    }

    return { templates: (data ?? []) as FieldTemplate[] };
  } catch (err) {
    return {
      templates: [],
      error: err instanceof Error ? err.message : 'Unknown error',
    };
  }
}

// =============================================================================
// DELETE FIELD TEMPLATE
// =============================================================================

export async function deleteFieldTemplate(id: string): Promise<SaveResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  const { error } = await supabase
    .from('field_templates')
    .delete()
    .eq('id', id);

  if (error) {
    return { success: false, error: `Delete field template failed: ${error.message}` };
  }

  return { success: true };
}

// =============================================================================
// INSERT FIELD FROM BANK
// =============================================================================

interface InsertFieldFromBankInput {
  dpiId: string;
  templateId: string;
  section?: string;
}

export async function insertFieldFromBank(
  input: InsertFieldFromBankInput,
): Promise<SaveResult & { field?: unknown }> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  try {
    // 1. Fetch the field template
    const { data: template, error: fetchError } = await supabase
      .from('field_templates')
      .select('*')
      .eq('id', input.templateId)
      .single();

    if (fetchError || !template) {
      return { success: false, error: `Field template not found: ${fetchError?.message ?? 'missing'}` };
    }

    const ft = template as FieldTemplate;
    const config = ft.config;

    // 2. Generate unique field_key
    const slugLabel = config.label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 30);
    const fieldKey = `custom_${slugLabel}_${Date.now().toString(36).slice(-4)}`;

    // 3. Get next sort_order
    const { data: existing } = await supabase
      .from('dpi_custom_fields')
      .select('sort_order')
      .eq('dpi_id', input.dpiId)
      .order('sort_order', { ascending: false })
      .limit(1);
    const nextSort = (existing?.[0]?.sort_order ?? -1) + 1;

    // 4. Verify typography_preset_id exists if set
    let typographyPresetId = config.typography_preset_id;
    if (typographyPresetId) {
      const { data: preset } = await supabase
        .from('typography_presets')
        .select('id')
        .eq('id', typographyPresetId)
        .single();
      if (!preset) {
        typographyPresetId = null;
      }
    }

    // 5. Insert into dpi_custom_fields with ALL config columns mapped
    const { data, error } = await supabase
      .from('dpi_custom_fields')
      .insert({
        dpi_id: input.dpiId,
        field_key: fieldKey,
        field_type: ft.field_type,
        label: config.label,
        placeholder: config.placeholder,
        default_value: config.default_value,
        sort_order: nextSort,
        width_pct: config.width_pct,
        is_accent_colored: config.is_accent_colored,
        typography_preset_id: typographyPresetId,
        max_font_size_pt: config.max_font_size_pt,
        stroke_weight_px: config.stroke_weight_px,
        letter_spacing_em: config.letter_spacing_em,
        text_transform: config.text_transform,
        repeater_header_preset_id: config.repeater_header_preset_id,
        repeater_body_preset_id: config.repeater_body_preset_id,
        // repeater_columns uses DB default (1) — set via separate update if needed
        connector_preset_id: config.connector_preset_id,
        names_connector: config.names_connector,
        names_on_one_line: config.names_on_one_line,
        names_line_spacing_mm: config.names_line_spacing_mm,
        connector_is_accent_colored: config.connector_is_accent_colored,
        section: input.section ?? config.section,
      })
      .select('*')
      .single();

    if (error) {
      return { success: false, error: `Insert field from bank failed: ${error.message}` };
    }

    revalidatePath('/products', 'layout');
    return { success: true, field: data };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unknown error',
    };
  }
}
