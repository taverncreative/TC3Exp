/**
 * Loads active global colour swatches.
 * Used by the edit page to populate the accent swatch picker.
 */

import { createServiceClient } from '../supabase/server';
import type { GlobalColourSwatch } from '../types/schema';

export async function loadSwatchesForEdit(): Promise<GlobalColourSwatch[]> {
  const supabase = createServiceClient();

  const { data } = await supabase
    .from('global_colour_swatches')
    .select('*')
    .eq('is_active', true)
    .order('sort_order');

  return (data ?? []).map((r) => ({
    ...r,
    sort_order: Number(r.sort_order),
  })) as GlobalColourSwatch[];
}
