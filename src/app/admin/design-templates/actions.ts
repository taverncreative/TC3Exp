'use server';

import { revalidatePath } from 'next/cache';
import { createServiceClient } from '@/lib/supabase/server';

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

  return slug || 'template';
}

export async function createDesignTemplate(input: {
  name: string;
  product_template_id: string;
  layout_template_id: string;
  default_pricing_template_id: string | null;
}): Promise<ActionResult> {
  try {
    const supabase = createServiceClient();

    const name = input.name.trim();
    if (!name) return { success: false, error: 'Name is required.' };
    if (!input.product_template_id) return { success: false, error: 'Product template is required.' };
    if (!input.layout_template_id) return { success: false, error: 'Layout template is required.' };

    const slug = slugify(name);

    // Check slug uniqueness
    const { data: existing } = await supabase
      .from('design_templates')
      .select('id')
      .eq('slug', slug)
      .maybeSingle();

    if (existing) {
      return { success: false, error: `Slug "${slug}" already exists.` };
    }

    const { data, error } = await supabase
      .from('design_templates')
      .insert({
        name,
        slug,
        product_template_id: input.product_template_id,
        layout_template_id: input.layout_template_id,
        default_pricing_template_id: input.default_pricing_template_id || null,
      })
      .select('id')
      .single();

    if (error) return { success: false, error: error.message };

    revalidatePath('/admin/design-templates');
    return { success: true, id: data.id };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Unexpected error.' };
  }
}

export async function updateDesignTemplate(
  id: string,
  input: {
    name: string;
    product_template_id: string;
    layout_template_id: string;
    default_pricing_template_id: string | null;
  },
): Promise<ActionResult> {
  try {
    const supabase = createServiceClient();

    const name = input.name.trim();
    if (!name) return { success: false, error: 'Name is required.' };
    if (!input.product_template_id) return { success: false, error: 'Product template is required.' };
    if (!input.layout_template_id) return { success: false, error: 'Layout template is required.' };

    const slug = slugify(name);

    // Check slug uniqueness (exclude self)
    const { data: existing } = await supabase
      .from('design_templates')
      .select('id')
      .eq('slug', slug)
      .neq('id', id)
      .maybeSingle();

    if (existing) {
      return { success: false, error: `Slug "${slug}" already in use by another template.` };
    }

    const { error } = await supabase
      .from('design_templates')
      .update({
        name,
        slug,
        product_template_id: input.product_template_id,
        layout_template_id: input.layout_template_id,
        default_pricing_template_id: input.default_pricing_template_id || null,
      })
      .eq('id', id);

    if (error) return { success: false, error: error.message };

    revalidatePath('/admin/design-templates');
    return { success: true, id, slug };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Unexpected error.' };
  }
}

export async function duplicateDesignTemplate(id: string): Promise<ActionResult> {
  try {
    const supabase = createServiceClient();

    // Load source
    const { data: source } = await supabase
      .from('design_templates')
      .select('*')
      .eq('id', id)
      .single();

    if (!source) return { success: false, error: 'Template not found.' };

    // Generate unique name/slug
    const baseName = source.name.replace(/\s*\(Copy(?:\s\d+)?\)\s*$/, '');
    let newName = `${baseName} (Copy)`;
    let slug = slugify(newName);

    // Check for collisions, increment if needed
    for (let i = 2; i <= 10; i++) {
      const { data: existing } = await supabase
        .from('design_templates')
        .select('id')
        .eq('slug', slug)
        .maybeSingle();

      if (!existing) break;

      newName = `${baseName} (Copy ${i})`;
      slug = slugify(newName);
    }

    const { data, error } = await supabase
      .from('design_templates')
      .insert({
        name: newName,
        slug,
        product_template_id: source.product_template_id,
        layout_template_id: source.layout_template_id,
        default_pricing_template_id: source.default_pricing_template_id,
      })
      .select('id, name, slug, product_template_id, layout_template_id, default_pricing_template_id, is_active, created_at, updated_at')
      .single();

    if (error) return { success: false, error: error.message };

    revalidatePath('/admin/design-templates');
    return { success: true, id: data.id };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Unexpected error.' };
  }
}

export async function updateProductTemplateDimensions(
  id: string,
  input: {
    width_mm: number;
    height_mm: number;
    bleed_mm: number;
  },
): Promise<ActionResult> {
  try {
    const supabase = createServiceClient();

    if (input.width_mm <= 0 || input.height_mm <= 0) {
      return { success: false, error: 'Dimensions must be positive.' };
    }
    if (input.bleed_mm < 0) {
      return { success: false, error: 'Bleed cannot be negative.' };
    }

    const { error } = await supabase
      .from('product_templates')
      .update({
        width_mm: input.width_mm,
        height_mm: input.height_mm,
        bleed_mm: input.bleed_mm,
      })
      .eq('id', id);

    if (error) return { success: false, error: error.message };

    revalidatePath('/admin/design-templates');
    return { success: true, id };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Unexpected error.' };
  }
}

export async function deleteDesignTemplate(id: string): Promise<ActionResult> {
  try {
    const supabase = createServiceClient();

    const { error } = await supabase
      .from('design_templates')
      .update({ is_active: false })
      .eq('id', id);

    if (error) return { success: false, error: error.message };

    revalidatePath('/admin/design-templates');
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Unexpected error.' };
  }
}
