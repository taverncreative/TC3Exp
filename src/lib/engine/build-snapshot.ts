/**
 * TC3 — Personalisation Snapshot Builder
 *
 * Assembles the three-layer immutable snapshot at order approval time.
 *
 * Layer 1: Customer inputs (what the customer typed)
 * Layer 2: Effective template state (merged base + overrides, fully resolved)
 * Layer 3: Resolved layout output (final computed rendering state from layout engine)
 *
 * The snapshot is fully self-contained. Even if every other table in the
 * database changes, the snapshot alone reproduces the exact print output.
 */

import type {
  CustomerFieldValues,
  EffectiveTemplateState,
  ResolvedLayout,
  PricingSnapshot,
  PersonalisationSnapshot,
} from '../types/schema';

// =============================================================================
// SNAPSHOT BUILDER
// =============================================================================

export interface BuildSnapshotInput {
  /** The order item this snapshot belongs to */
  orderItemId: string;

  /** Layout template version number at the time of approval */
  layoutTemplateVersion: number;

  /** Layer 1: Customer's raw field values */
  customerFieldValues: CustomerFieldValues;

  /** Layer 2: Effective template state (from buildEffectiveTemplateState) */
  effectiveState: EffectiveTemplateState;

  /** The customer's selected accent colour hex value (resolved from swatch) */
  accentColourHex: string | null;

  /** Layer 3: Resolved layout output (from the layout engine's computeLayout) */
  resolvedLayout: ResolvedLayout;

  /** Pricing details at time of order */
  pricing: PricingSnapshot;
}

/**
 * Builds a complete personalisation snapshot for database insertion.
 *
 * This function does NOT call the layout engine or merge overrides.
 * It expects all three layers to be pre-computed and passed in.
 *
 * Call order:
 *   1. buildEffectiveTemplateState() → effectiveState
 *   2. computeLayout() → resolvedLayout
 *   3. buildPersonalisationSnapshot() → snapshot (this function)
 *
 * @param input - All pre-computed layers
 * @returns Snapshot ready for database insertion (omits id and created_at)
 */
export function buildPersonalisationSnapshot(
  input: BuildSnapshotInput
): Omit<PersonalisationSnapshot, 'id' | 'created_at'> {
  return {
    order_item_id: input.orderItemId,
    layout_template_version: input.layoutTemplateVersion,

    // Layer 1: Customer inputs
    customer_field_values: input.customerFieldValues,

    // Layer 2: Effective template state
    effective_field_definitions: input.effectiveState.fields,
    effective_zones: input.effectiveState.zones,
    effective_asset_placements: input.effectiveState.assets,
    accent_rules: input.effectiveState.accent_rules,
    accent_colour_hex: input.accentColourHex,
    product_template_spec: input.effectiveState.product_template,
    typography_presets_used: input.effectiveState.typography_presets,

    // Layer 3: Resolved layout output
    resolved_layout: input.resolvedLayout,

    // Pricing
    pricing_snapshot: input.pricing,
  };
}

// =============================================================================
// SNAPSHOT VALIDATION
// =============================================================================

export interface SnapshotValidationError {
  code: string;
  message: string;
}

/**
 * Validates that a snapshot has all required data before insertion.
 *
 * Checks:
 *   - All required fields have customer values
 *   - Resolved layout has at least front side data
 *   - Resolved layout has entries for all non-static fields
 *   - Pricing snapshot has valid values
 *
 * @returns Array of validation errors (empty = valid)
 */
export function validateSnapshot(
  input: BuildSnapshotInput
): SnapshotValidationError[] {
  const errors: SnapshotValidationError[] = [];

  // Check required fields have values
  for (const field of input.effectiveState.fields) {
    if (
      field.is_required &&
      field.field_type !== 'static_copy' &&
      field.side === 'front'
    ) {
      const value = input.customerFieldValues[field.field_key];
      if (value == null || value === '') {
        errors.push({
          code: 'MISSING_REQUIRED_FIELD',
          message: `Required field "${field.label}" (${field.field_key}) has no value`,
        });
      }
    }
  }

  // Check resolved layout has front data
  if (!input.resolvedLayout.front) {
    errors.push({
      code: 'MISSING_FRONT_LAYOUT',
      message: 'Resolved layout is missing front side data',
    });
  }

  // Check resolved layout has field entries
  if (input.resolvedLayout.front) {
    const resolvedKeys = new Set(
      input.resolvedLayout.front.fields.map((f) => f.field_key)
    );
    for (const field of input.effectiveState.fields) {
      if (field.side === 'front' && !resolvedKeys.has(field.field_key)) {
        errors.push({
          code: 'MISSING_RESOLVED_FIELD',
          message: `Resolved layout is missing field "${field.field_key}"`,
        });
      }
    }
  }

  // Check pricing
  if (input.pricing.quantity <= 0) {
    errors.push({
      code: 'INVALID_QUANTITY',
      message: 'Pricing snapshot has invalid quantity',
    });
  }
  if (input.pricing.unit_price_pence <= 0) {
    errors.push({
      code: 'INVALID_PRICE',
      message: 'Pricing snapshot has invalid unit price',
    });
  }

  return errors;
}

// =============================================================================
// SNAPSHOT REHYDRATION
// =============================================================================

/**
 * Extracts the effective template state from a stored snapshot.
 * Useful for re-rendering from a snapshot without database access.
 *
 * @param snapshot - A stored personalisation snapshot
 * @returns The effective template state for the layout engine
 */
export function rehydrateTemplateState(
  snapshot: PersonalisationSnapshot
): EffectiveTemplateState {
  return {
    product_template: snapshot.product_template_spec,
    fields: snapshot.effective_field_definitions,
    zones: snapshot.effective_zones,
    assets: snapshot.effective_asset_placements,
    accent_rules: snapshot.accent_rules,
    default_accent_hex: snapshot.accent_colour_hex,
    typography_presets: snapshot.typography_presets_used,
  };
}
