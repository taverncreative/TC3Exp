import { createServiceClient } from '@/lib/supabase/server';
import type { DesignTemplate } from '@/lib/types/schema';
import { DesignTemplatesClient } from './design-templates-client';

async function loadDesignTemplates(): Promise<DesignTemplate[]> {
  const supabase = createServiceClient();

  const { data, error } = await supabase
    .from('design_templates')
    .select('id, name, slug, product_template_id, layout_template_id, default_pricing_template_id, is_active, created_at, updated_at')
    .eq('is_active', true)
    .order('name');

  if (error || !data) return [];
  return data as DesignTemplate[];
}

async function loadOptions() {
  const supabase = createServiceClient();

  const [ptRes, ltRes, prRes] = await Promise.all([
    supabase.from('product_templates').select('id, name, width_mm, height_mm, bleed_mm, dpi').order('name'),
    supabase.from('layout_templates').select('id, name').order('name'),
    supabase.from('pricing_templates').select('id, name').eq('is_active', true).order('name'),
  ]);

  return {
    productTemplates: (ptRes.data ?? []) as { id: string; name: string; width_mm: number; height_mm: number; bleed_mm: number; dpi: number }[],
    layoutTemplates: (ltRes.data ?? []) as { id: string; name: string }[],
    pricingTemplates: (prRes.data ?? []) as { id: string; name: string }[],
  };
}

export interface DpiLink {
  slug: string;
  /** 'designs' or 'concertinas' — determines the admin editor route */
  editorPath: string;
}

/**
 * For each layout_template_id, find the first DPI that uses it
 * and resolve its product type to determine the correct editor route.
 */
async function loadRepresentativeDpis(templates: DesignTemplate[]): Promise<Record<string, DpiLink>> {
  const supabase = createServiceClient();

  const layoutIds = [...new Set(templates.map((t) => t.layout_template_id))];
  if (layoutIds.length === 0) return {};

  const { data } = await supabase
    .from('design_product_instances')
    .select('slug, layout_template_id, product_type_id')
    .in('layout_template_id', layoutIds)
    .order('created_at', { ascending: true });

  if (!data || data.length === 0) return {};

  // Resolve product type slugs
  const typeIds = [...new Set(data.map((r: { product_type_id: string }) => r.product_type_id))];
  const { data: types } = await supabase
    .from('product_types')
    .select('id, slug')
    .in('id', typeIds);

  const typeSlugMap = new Map((types ?? []).map((t: { id: string; slug: string }) => [t.id, t.slug]));

  // Map layout_template_id → first DPI link
  const map: Record<string, DpiLink> = {};
  for (const row of data as { slug: string; layout_template_id: string; product_type_id: string }[]) {
    if (!map[row.layout_template_id]) {
      const typeSlug = typeSlugMap.get(row.product_type_id) ?? 'invitation';
      const editorPath =
        typeSlug === 'concertina-invitation' ? 'concertinas'
        : typeSlug === 'gatefold-invitation' ? 'gatefolds'
        : 'designs';
      map[row.layout_template_id] = { slug: row.slug, editorPath };
    }
  }
  return map;
}

export default async function DesignTemplatesPage() {
  const [templates, options] = await Promise.all([
    loadDesignTemplates(),
    loadOptions(),
  ]);

  const representativeDpis = await loadRepresentativeDpis(templates);

  return (
    <div className="bg-neutral-50">
      <main className="max-w-5xl mx-auto px-6 py-6">
        <div className="mb-6">
          <h1 className="text-lg font-semibold text-neutral-800">Design Templates</h1>
          <p className="text-xs text-neutral-400">
            Bundle product, layout, and pricing into reusable templates.
          </p>
        </div>

        <DesignTemplatesClient
          templates={templates}
          productTemplates={options.productTemplates}
          layoutTemplates={options.layoutTemplates}
          pricingTemplates={options.pricingTemplates}
          representativeDpis={representativeDpis}
        />
      </main>
    </div>
  );
}
