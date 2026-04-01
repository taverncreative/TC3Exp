import { createServiceClient } from '@/lib/supabase/server';
import type { PricingTemplate, PricingTier } from '@/lib/types/schema';
import { PricingTemplatesClient } from './pricing-templates-client';

interface PricingTemplateWithTiers extends PricingTemplate {
  tiers: PricingTier[];
}

async function loadPricingTemplatesWithTiers(): Promise<PricingTemplateWithTiers[]> {
  const supabase = createServiceClient();

  const { data: templates, error: tErr } = await supabase
    .from('pricing_templates')
    .select('id, name, description, currency, is_active, created_at, updated_at')
    .order('name');

  if (tErr || !templates) return [];

  const { data: tiers, error: tierErr } = await supabase
    .from('pricing_tiers')
    .select('id, pricing_template_id, min_quantity, max_quantity, unit_price_pence, sort_order, created_at')
    .order('sort_order');

  if (tierErr || !tiers) {
    return (templates as PricingTemplate[]).map((t) => ({ ...t, tiers: [] }));
  }

  const tierMap = new Map<string, PricingTier[]>();
  for (const tier of tiers as PricingTier[]) {
    const existing = tierMap.get(tier.pricing_template_id) ?? [];
    existing.push(tier);
    tierMap.set(tier.pricing_template_id, existing);
  }

  return (templates as PricingTemplate[]).map((t) => ({
    ...t,
    tiers: tierMap.get(t.id) ?? [],
  }));
}

export default async function PricingTemplatesPage() {
  const templates = await loadPricingTemplatesWithTiers();

  return (
    <div className="bg-neutral-50">
      <main className="max-w-5xl mx-auto px-6 py-6">
        <div className="mb-6">
          <h1 className="text-lg font-semibold text-neutral-800">Pricing Templates</h1>
          <p className="text-xs text-neutral-400">
            Create tier pricing tables for your products.
          </p>
        </div>

        <PricingTemplatesClient templates={templates} />
      </main>
    </div>
  );
}
