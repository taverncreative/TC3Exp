'use server';

import { revalidatePath } from 'next/cache';
import { createServiceClient } from '@/lib/supabase/server';

export interface ActionResult {
  success: boolean;
  error?: string;
  id?: string;
}

interface TierInput {
  min_quantity: number;
  max_quantity: number | null;
  unit_price_pence: number;
}

export async function createPricingTemplate(input: {
  name: string;
  description: string | null;
  currency: string;
  tiers: TierInput[];
}): Promise<ActionResult> {
  try {
    const supabase = createServiceClient();

    const name = input.name.trim();
    if (!name) return { success: false, error: 'Name is required.' };
    if (!input.currency.trim()) return { success: false, error: 'Currency is required.' };
    if (input.tiers.length === 0) return { success: false, error: 'At least one pricing tier is required.' };

    // Validate tiers
    for (let i = 0; i < input.tiers.length; i++) {
      const tier = input.tiers[i];
      if (tier.min_quantity < 1) return { success: false, error: `Tier ${i + 1}: min quantity must be at least 1.` };
      if (tier.unit_price_pence <= 0) return { success: false, error: `Tier ${i + 1}: price must be greater than 0.` };
      if (tier.max_quantity !== null && tier.max_quantity < tier.min_quantity) {
        return { success: false, error: `Tier ${i + 1}: max quantity must be >= min quantity.` };
      }
    }

    // Insert template
    const { data, error } = await supabase
      .from('pricing_templates')
      .insert({
        name,
        description: input.description?.trim() || null,
        currency: input.currency.trim().toUpperCase(),
        is_active: true,
      })
      .select('id')
      .single();

    if (error) return { success: false, error: error.message };

    // Insert tiers
    const tierRows = input.tiers.map((tier, i) => ({
      pricing_template_id: data.id,
      min_quantity: tier.min_quantity,
      max_quantity: tier.max_quantity,
      unit_price_pence: tier.unit_price_pence,
      sort_order: i,
    }));

    const { error: tierError } = await supabase
      .from('pricing_tiers')
      .insert(tierRows);

    if (tierError) {
      // Clean up the template if tiers fail
      await supabase.from('pricing_templates').delete().eq('id', data.id);
      return { success: false, error: `Tiers failed: ${tierError.message}` };
    }

    revalidatePath('/admin/pricing-templates');
    return { success: true, id: data.id };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Unexpected error.' };
  }
}
