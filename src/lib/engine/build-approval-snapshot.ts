/**
 * Builds and saves an approval snapshot for an order item.
 *
 * Shared between:
 * - checkout action (auto-approve on purchase)
 * - approve action (re-approval after edit)
 *
 * Loads DPI data, builds effective state, resolves layout,
 * assembles snapshot, and upserts to personalisation_snapshots.
 */

import { createServiceClient } from '@/lib/supabase/server';
import { loadDPIForSnapshot } from '@/lib/data/load-dpi-for-snapshot';
import { buildEffectiveTemplateState } from '@/lib/engine/merge-overrides';
import { resolveLayout } from '@/lib/engine/resolve-layout';
import { resolveConcertinaLayout } from '@/lib/engine/resolve-concertina-layout';
import { buildPersonalisationSnapshot } from '@/lib/engine/build-snapshot';
import type { CustomerFieldValues } from '@/lib/types/schema';

interface BuildApprovalSnapshotInput {
  orderItemId: string;
  dpiId: string;
  accentSwatchId: string | null;
  personalisationData: CustomerFieldValues;
  quantity: number;
  unitPricePence: number;
  lineTotalPence: number;
}

export async function buildAndSaveApprovalSnapshot(
  input: BuildApprovalSnapshotInput
): Promise<{ success: boolean; error?: string }> {
  const supabase = createServiceClient();

  // Load the DPI data needed for the merge engine
  const dpiData = await loadDPIForSnapshot(input.dpiId);
  if (!dpiData) {
    return { success: false, error: 'Design data could not be loaded.' };
  }

  // Resolve accent colour
  let accentHex: string | null = null;
  if (input.accentSwatchId) {
    const { data: swatch } = await supabase
      .from('global_colour_swatches')
      .select('hex_value')
      .eq('id', input.accentSwatchId)
      .single();
    accentHex = swatch?.hex_value ?? dpiData.defaultAccentSwatch?.hex_value ?? null;
  } else {
    accentHex = dpiData.defaultAccentSwatch?.hex_value ?? null;
  }

  // Build effective template state
  const effectiveState = buildEffectiveTemplateState({
    productTemplate: dpiData.productTemplate,
    baseFields: dpiData.baseFields,
    baseZones: dpiData.baseZones,
    baseAssetSlots: dpiData.baseAssetSlots,
    baseAccentRules: dpiData.baseAccentRules,
    fieldOverrides: dpiData.fieldOverrides,
    zoneOverrides: dpiData.zoneOverrides,
    placedAssets: dpiData.placedAssets,
    typographyPresets: dpiData.typographyPresets,
    defaultAccentSwatch: dpiData.defaultAccentSwatch,
  });

  // Resolve layout — branch by product type
  const resolvedLayout = dpiData.productTypeSlug === 'concertina-invitation'
    ? await resolveConcertinaLayout(effectiveState, input.personalisationData, accentHex)
    : await resolveLayout(effectiveState, input.personalisationData, accentHex);

  // Assemble snapshot
  const snapshot = buildPersonalisationSnapshot({
    orderItemId: input.orderItemId,
    layoutTemplateVersion: dpiData.layoutTemplateVersion,
    customerFieldValues: input.personalisationData,
    effectiveState,
    accentColourHex: accentHex,
    resolvedLayout,
    pricing: {
      pricing_template_name: 'Standard Invitation Pricing',
      currency: 'GBP',
      quantity: input.quantity,
      unit_price_pence: input.unitPricePence,
      line_total_pence: input.lineTotalPence,
    },
  });

  // Upsert snapshot
  const { error: snapError } = await supabase
    .from('personalisation_snapshots')
    .upsert(
      {
        order_item_id: snapshot.order_item_id,
        layout_template_version: snapshot.layout_template_version,
        customer_field_values: snapshot.customer_field_values,
        effective_field_definitions: snapshot.effective_field_definitions,
        effective_zones: snapshot.effective_zones,
        effective_asset_placements: snapshot.effective_asset_placements,
        accent_rules: snapshot.accent_rules,
        accent_colour_hex: snapshot.accent_colour_hex,
        product_template_spec: snapshot.product_template_spec,
        typography_presets_used: snapshot.typography_presets_used,
        resolved_layout: snapshot.resolved_layout,
        pricing_snapshot: snapshot.pricing_snapshot,
      },
      { onConflict: 'order_item_id' }
    );

  if (snapError) {
    return { success: false, error: `Snapshot creation failed: ${snapError.message}` };
  }

  return { success: true };
}
