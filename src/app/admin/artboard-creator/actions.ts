'use server';

import { revalidatePath } from 'next/cache';
import { createServiceClient } from '@/lib/supabase/server';
import type { FoldLineSpec } from '@/lib/types/artboard';

export interface ActionResult {
  success: boolean;
  error?: string;
  id?: string;
  slug?: string;
}

function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'artboard';
}

function detectOrientation(w: number, h: number): 'portrait' | 'landscape' | 'square' {
  if (Math.abs(w - h) < 0.1) return 'square';
  return w > h ? 'landscape' : 'portrait';
}

interface PanelFieldInput {
  panel_key: string;
  side: 'front' | 'back';
  fields: Array<{
    field_template_id: string;
    sort_order: number;
  }>;
}

export async function createArtboardTemplate(input: {
  name: string;
  width_mm: number;
  height_mm: number;
  bleed_mm: number;
  dpi: number;
  two_sided: boolean;
  fold_lines: FoldLineSpec[];
  panels: PanelFieldInput[];
}): Promise<ActionResult> {
  try {
    const supabase = createServiceClient();

    const name = input.name.trim();
    if (!name) return { success: false, error: 'Name is required.' };
    if (input.width_mm <= 0 || input.height_mm <= 0) {
      return { success: false, error: 'Dimensions must be positive.' };
    }

    const slug = slugify(name);

    // Check slug uniqueness across design_templates
    const { data: existing } = await supabase
      .from('design_templates')
      .select('id')
      .eq('slug', slug)
      .maybeSingle();
    if (existing) {
      return { success: false, error: `Slug "${slug}" already exists.` };
    }

    // 1. Find the custom-artboard product type
    const { data: productType } = await supabase
      .from('product_types')
      .select('id')
      .eq('slug', 'custom-artboard')
      .single();
    if (!productType) {
      return { success: false, error: 'Custom Artboard product type not found. Run migration 040.' };
    }

    // 2. Create product template
    const ptSlug = `artboard-${slug}`;
    const { data: pt, error: ptError } = await supabase
      .from('product_templates')
      .insert({
        name: `${name} Artboard`,
        slug: ptSlug,
        product_type_id: productType.id,
        width_mm: input.width_mm,
        height_mm: input.height_mm,
        bleed_mm: input.bleed_mm,
        dpi: input.dpi,
        orientation: detectOrientation(input.width_mm, input.height_mm),
        fold_lines: input.fold_lines.length > 0 ? input.fold_lines : null,
        two_sided: input.two_sided,
      })
      .select('id')
      .single();
    if (ptError || !pt) {
      return { success: false, error: `Failed to create product template: ${ptError?.message}` };
    }

    // 3. Create layout template
    const ltSlug = `layout-${slug}`;
    const { data: lt, error: ltError } = await supabase
      .from('layout_templates')
      .insert({
        name: `${name} Layout`,
        slug: ltSlug,
        product_template_id: pt.id,
        current_version: 1,
      })
      .select('id')
      .single();
    if (ltError || !lt) {
      return { success: false, error: `Failed to create layout template: ${ltError?.message}` };
    }

    // 4. Create layout template version
    const { error: ltvError } = await supabase
      .from('layout_template_versions')
      .insert({
        layout_template_id: lt.id,
        version_number: 1,
        snapshot_data: {},
        change_notes: 'Initial version from Artboard Creator',
      });
    if (ltvError) {
      return { success: false, error: `Failed to create layout version: ${ltvError.message}` };
    }

    // 5. Insert layout template fields from field bank templates
    for (const panel of input.panels) {
      for (const fieldPlacement of panel.fields) {
        // Load the field template config
        const { data: ft } = await supabase
          .from('field_templates')
          .select('*')
          .eq('id', fieldPlacement.field_template_id)
          .single();

        if (!ft) continue;

        const config = ft.config as Record<string, unknown>;
        const fieldKey = `${panel.panel_key}_${ft.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 30)}_${fieldPlacement.sort_order}`;

        await supabase
          .from('layout_template_fields')
          .insert({
            layout_template_id: lt.id,
            field_key: fieldKey,
            label: (config.label as string) ?? ft.name,
            side: panel.side,
            section: panel.panel_key,
            field_type: mapFieldType(ft.field_type),
            placeholder: (config.placeholder as string) ?? null,
            default_value: (config.default_value as string) ?? null,
            max_characters: null,
            max_lines: null,
            is_required: false,
            sort_order: fieldPlacement.sort_order,
            typography_preset_id: (config.typography_preset_id as string) ?? null,
            y_position_mm: 0,
            x_center_mm: null,
            width_pct: (config.width_pct as number) ?? 80,
            is_accent_colored: (config.is_accent_colored as boolean) ?? false,
            connector_is_accent_colored: (config.connector_is_accent_colored as boolean) ?? false,
            min_font_size_pt: null,
            max_font_size_pt: (config.max_font_size_pt as number) ?? null,
            names_connector: (config.names_connector as string) ?? null,
            connector_preset_id: (config.connector_preset_id as string) ?? null,
            names_line_spacing_mm: (config.names_line_spacing_mm as number) ?? null,
            names_on_one_line: (config.names_on_one_line as boolean) ?? false,
            stroke_weight_px: (config.stroke_weight_px as number) ?? 0,
            display_format: null,
            is_hidden: false,
            panel_key: panel.panel_key,
          });
      }
    }

    // 6. Create design template
    const { data: dt, error: dtError } = await supabase
      .from('design_templates')
      .insert({
        name,
        slug,
        product_template_id: pt.id,
        layout_template_id: lt.id,
      })
      .select('id, slug')
      .single();
    if (dtError || !dt) {
      return { success: false, error: `Failed to create design template: ${dtError?.message}` };
    }

    revalidatePath('/admin/design-templates');
    revalidatePath('/admin/artboard-creator');
    return { success: true, id: dt.id, slug: dt.slug };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Unexpected error.' };
  }
}

/** Map field bank CustomFieldType to layout template FieldType */
function mapFieldType(bankType: string): string {
  switch (bankType) {
    case 'short_text': return 'text';
    case 'long_text': return 'textarea';
    case 'names': return 'paired_names';
    case 'date': return 'date';
    case 'timeline': return 'text'; // timeline is code-computed, placeholder field
    case 'repeater': return 'text'; // repeaters expand at merge time
    default: return 'text';
  }
}
