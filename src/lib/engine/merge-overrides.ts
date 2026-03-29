/**
 * TC3 — Override Merge Engine
 *
 * Pure functions that merge layout template base definitions with
 * DPI-level overrides using the null-means-inherit pattern.
 *
 * These functions are the core of the reusable template architecture.
 * They are used by:
 *   - The live preview renderer (browser)
 *   - The PDF export pipeline (server)
 *   - The snapshot builder (server)
 *
 * All functions are pure — no side effects, no database calls, no DOM access.
 */

import type {
  LayoutTemplateField,
  LayoutTemplateZone,
  LayoutTemplateAssetSlot,
  LayoutTemplateAccentRule,
  TypographyPreset,
  TypographyPresetSnapshot,
  DPIFieldOverride,
  DPIZoneOverride,
  DPIPlacedAsset,
  ProductTemplate,
  GlobalColourSwatch,
  EffectiveFieldDefinition,
  EffectiveZone,
  EffectiveAssetPlacement,
  EffectiveAccentRule,
  EffectiveTemplateState,
  ProductTemplateSpec,
} from '../types/schema';

// =============================================================================
// FIELD MERGE
// =============================================================================

/**
 * Merges layout template fields with DPI field overrides.
 *
 * For each base field, looks up a matching override (by layout_field_id).
 * For each overridable column, uses the override value if non-null,
 * otherwise keeps the base value.
 *
 * Typography preset IDs are resolved to full preset snapshots using the
 * provided presets map.
 *
 * @param baseFields - Fields from the layout template
 * @param overrides - Sparse DPI-level overrides (0 to N rows)
 * @param presets - Map of preset ID → full preset data
 * @returns Effective field definitions with typography inlined
 */
export function mergeFieldOverrides(
  baseFields: LayoutTemplateField[],
  overrides: DPIFieldOverride[],
  presets: Map<string, TypographyPreset>
): EffectiveFieldDefinition[] {
  const overrideMap = new Map(
    overrides.map((o) => [o.layout_field_id, o])
  );

  return baseFields.map((base) => {
    const override = overrideMap.get(base.id);
    return mergeOneField(base, override ?? null, presets);
  });
}

function mergeOneField(
  base: LayoutTemplateField,
  override: DPIFieldOverride | null,
  presets: Map<string, TypographyPreset>
): EffectiveFieldDefinition {
  // Resolve overridable values: non-null override wins, else base
  const effectiveTypographyPresetId = pick(
    override?.typography_preset_id,
    base.typography_preset_id
  );
  const effectiveConnectorPresetId = pick(
    override?.connector_preset_id,
    base.connector_preset_id
  );

  const typography = resolvePreset(effectiveTypographyPresetId, presets);
  // Apply per-field letter_spacing and text_transform overrides on top of preset
  if (override?.letter_spacing_em != null) {
    typography.letter_spacing_em = override.letter_spacing_em;
  }
  if (override?.text_transform != null) {
    typography.text_transform = override.text_transform as typeof typography.text_transform;
  }
  const connectorTypography = effectiveConnectorPresetId
    ? resolvePreset(effectiveConnectorPresetId, presets)
    : null;

  return {
    field_key: base.field_key,
    label: pick(override?.label, base.label),
    side: base.side,
    section: base.section,
    field_type: base.field_type,
    placeholder: pick(override?.placeholder, base.placeholder),
    default_value: pick(override?.default_value, base.default_value),
    max_characters: pick(override?.max_characters, base.max_characters),
    max_lines: pick(override?.max_lines, base.max_lines),
    is_required: base.is_required,
    sort_order: base.sort_order,
    typography,
    y_position_mm: pick(override?.y_position_mm, base.y_position_mm),
    x_center_mm: pick(override?.x_center_mm, base.x_center_mm),
    width_pct: pick(override?.width_pct, base.width_pct),
    is_accent_colored: pick(override?.is_accent_colored, base.is_accent_colored),
    connector_is_accent_colored: pick(override?.connector_is_accent_colored, base.connector_is_accent_colored),
    min_font_size_pt: pick(override?.min_font_size_pt, base.min_font_size_pt),
    max_font_size_pt: pick(override?.max_font_size_pt, base.max_font_size_pt),
    names_connector: pick(override?.names_connector, base.names_connector),
    connector_typography: connectorTypography,
    connector_font_size_pt: override?.connector_font_size_pt ?? null,
    names_line_spacing_mm: pick(
      override?.names_line_spacing_mm,
      base.names_line_spacing_mm
    ),
    names_on_one_line: override?.names_on_one_line ?? base.names_on_one_line ?? false,
    stroke_weight_px: pick(override?.stroke_weight_px, base.stroke_weight_px) ?? 0,
    display_format: pick(override?.display_format, base.display_format),
    is_hidden: override?.is_hidden ?? base.is_hidden ?? false,
  };
}

// =============================================================================
// ZONE MERGE
// =============================================================================

/**
 * Merges layout template zones with DPI zone overrides.
 *
 * Same null-means-inherit pattern as fields.
 *
 * @param baseZones - Zones from the layout template
 * @param overrides - Sparse DPI-level zone overrides
 * @returns Effective zone definitions
 */
export function mergeZoneOverrides(
  baseZones: LayoutTemplateZone[],
  overrides: DPIZoneOverride[]
): EffectiveZone[] {
  const overrideMap = new Map(
    overrides.map((o) => [o.layout_zone_id, o])
  );

  return baseZones.map((base) => {
    const override = overrideMap.get(base.id);
    return {
      zone_type: base.zone_type,
      name: base.name,
      side: base.side,
      top_mm: pick(override?.top_mm, base.top_mm),
      left_mm: pick(override?.left_mm, base.left_mm),
      width_mm: pick(override?.width_mm, base.width_mm),
      height_mm: pick(override?.height_mm, base.height_mm),
    };
  });
}

// =============================================================================
// ASSET SLOT MERGE
// =============================================================================

/**
 * Merges layout template asset slots with DPI placed assets.
 *
 * For each slot, looks up the DPI's placed asset (which provides the URL
 * and optional position overrides). Position values use null-means-inherit
 * from the slot definition.
 *
 * Unfilled optional slots are omitted from the result.
 * Missing required slots will cause validation errors upstream.
 *
 * @param slots - Asset slot definitions from the layout template
 * @param placedAssets - DPI-level placed assets (filling slots)
 * @returns Effective asset placements with resolved positions
 */
export function mergeAssetSlotPlacements(
  slots: LayoutTemplateAssetSlot[],
  placedAssets: DPIPlacedAsset[]
): EffectiveAssetPlacement[] {
  const placedMap = new Map(
    placedAssets.map((p) => [p.asset_slot_id, p])
  );

  const result: EffectiveAssetPlacement[] = [];

  for (const slot of slots) {
    const placed = placedMap.get(slot.id);
    if (!placed) {
      // Slot not filled — skip (validation catches missing required slots)
      continue;
    }

    result.push({
      slot_key: slot.slot_key,
      side: slot.side,
      asset_url: placed.asset_url,
      z_index: slot.z_index,
      x_mm: pick(placed.x_mm, slot.x_mm),
      y_mm: pick(placed.y_mm, slot.y_mm),
      width_mm: pick(placed.width_mm, slot.width_mm),
      height_mm: pick(placed.height_mm, slot.height_mm),
      opacity: pick(placed.opacity, slot.opacity),
      is_accent_tintable: slot.is_accent_tintable,
    });
  }

  return result;
}

// =============================================================================
// ACCENT RULES (pass-through, no overrides)
// =============================================================================

/**
 * Converts layout template accent rules to effective accent rules.
 * No override mechanism — accent rules are always inherited as-is.
 */
export function resolveAccentRules(
  rules: LayoutTemplateAccentRule[]
): EffectiveAccentRule[] {
  return rules.map((rule) => ({
    target_type: rule.target_type,
    target_ref: rule.target_ref,
    opacity: rule.opacity,
    blend_mode: rule.blend_mode,
  }));
}

// =============================================================================
// FULL TEMPLATE STATE BUILDER
// =============================================================================

export interface BuildEffectiveStateInput {
  productTemplate: ProductTemplate;
  baseFields: LayoutTemplateField[];
  baseZones: LayoutTemplateZone[];
  baseAssetSlots: LayoutTemplateAssetSlot[];
  baseAccentRules: LayoutTemplateAccentRule[];
  fieldOverrides: DPIFieldOverride[];
  zoneOverrides: DPIZoneOverride[];
  placedAssets: DPIPlacedAsset[];
  typographyPresets: TypographyPreset[];
  defaultAccentSwatch: GlobalColourSwatch | null;
}

/**
 * Builds the complete effective template state for a DPI by merging all
 * layout template base definitions with DPI-level overrides.
 *
 * This is the single entry point that orchestrates all merge functions.
 * The result can be:
 *   - Passed to the layout engine for rendering
 *   - Frozen into a personalisation snapshot at approval time
 *
 * @param input - All base data and overrides needed for the merge
 * @returns Complete effective template state
 */
export function buildEffectiveTemplateState(
  input: BuildEffectiveStateInput
): EffectiveTemplateState {
  const presetsMap = new Map(
    input.typographyPresets.map((p) => [p.id, p])
  );

  // Collect all unique preset IDs referenced (for snapshot freezing)
  const referencedPresetIds = new Set<string>();
  for (const field of input.baseFields) {
    referencedPresetIds.add(field.typography_preset_id);
    if (field.connector_preset_id) {
      referencedPresetIds.add(field.connector_preset_id);
    }
  }
  for (const override of input.fieldOverrides) {
    if (override.typography_preset_id) {
      referencedPresetIds.add(override.typography_preset_id);
    }
    if (override.connector_preset_id) {
      referencedPresetIds.add(override.connector_preset_id);
    }
  }

  // Include ALL passed presets in the snapshot — not just field-referenced ones.
  // Code-computed fields (concertina timeline, RSVP) also look up presets by ID.
  const presetSnapshots: Record<string, TypographyPresetSnapshot> = {};
  for (const preset of input.typographyPresets) {
    presetSnapshots[preset.id] = toPresetSnapshot(preset);
  }

  return {
    product_template: toProductTemplateSpec(input.productTemplate),
    fields: mergeFieldOverrides(input.baseFields, input.fieldOverrides, presetsMap),
    zones: mergeZoneOverrides(input.baseZones, input.zoneOverrides),
    assets: mergeAssetSlotPlacements(input.baseAssetSlots, input.placedAssets),
    accent_rules: resolveAccentRules(input.baseAccentRules),
    default_accent_hex: input.defaultAccentSwatch?.hex_value ?? null,
    typography_presets: presetSnapshots,
  };
}

// =============================================================================
// VALIDATION
// =============================================================================

export interface ValidationError {
  code: string;
  message: string;
  field?: string;
}

/**
 * Validates that a DPI is ready for publishing.
 * Checks:
 *   - All required asset slots are filled
 *   - All referenced typography presets exist
 *   - Field overrides reference valid fields
 *   - Zone overrides reference valid zones
 *
 * @returns Array of validation errors (empty = valid)
 */
export function validateDPIForPublish(
  input: BuildEffectiveStateInput
): ValidationError[] {
  const errors: ValidationError[] = [];

  // Check required asset slots are filled
  const filledSlotIds = new Set(input.placedAssets.map((p) => p.asset_slot_id));
  for (const slot of input.baseAssetSlots) {
    if (slot.is_required && !filledSlotIds.has(slot.id)) {
      errors.push({
        code: 'MISSING_REQUIRED_ASSET',
        message: `Required asset slot "${slot.label}" (${slot.slot_key}) is not filled`,
        field: slot.slot_key,
      });
    }
  }

  // Check typography presets exist
  const presetIds = new Set(input.typographyPresets.map((p) => p.id));
  for (const field of input.baseFields) {
    if (!presetIds.has(field.typography_preset_id)) {
      errors.push({
        code: 'MISSING_TYPOGRAPHY_PRESET',
        message: `Field "${field.field_key}" references missing typography preset`,
        field: field.field_key,
      });
    }
  }

  // Check field overrides reference valid fields
  const fieldIds = new Set(input.baseFields.map((f) => f.id));
  for (const override of input.fieldOverrides) {
    if (!fieldIds.has(override.layout_field_id)) {
      errors.push({
        code: 'INVALID_FIELD_OVERRIDE',
        message: `Field override references non-existent field ${override.layout_field_id}`,
      });
    }
  }

  // Check zone overrides reference valid zones
  const zoneIds = new Set(input.baseZones.map((z) => z.id));
  for (const override of input.zoneOverrides) {
    if (!zoneIds.has(override.layout_zone_id)) {
      errors.push({
        code: 'INVALID_ZONE_OVERRIDE',
        message: `Zone override references non-existent zone ${override.layout_zone_id}`,
      });
    }
  }

  return errors;
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Null-means-inherit: returns override if non-null, else base.
 * This is the core rule of the override system.
 */
function pick<T>(override: T | null | undefined, base: T): T {
  return override != null ? override : base;
}

function resolvePreset(
  presetId: string,
  presets: Map<string, TypographyPreset>
): TypographyPresetSnapshot {
  const preset = presets.get(presetId);
  if (!preset) {
    throw new Error(`Typography preset not found: ${presetId}`);
  }
  return toPresetSnapshot(preset);
}

function toPresetSnapshot(preset: TypographyPreset): TypographyPresetSnapshot {
  return {
    id: preset.id,
    name: preset.name,
    font_family: preset.font_family,
    font_weight: preset.font_weight,
    font_style: preset.font_style,
    font_size_pt: preset.font_size_pt,
    line_height_ratio: preset.line_height_ratio,
    letter_spacing_em: preset.letter_spacing_em,
    text_transform: preset.text_transform,
    text_align: preset.text_align,
    color_hex: preset.color_hex,
  };
}

function toProductTemplateSpec(pt: ProductTemplate): ProductTemplateSpec {
  return {
    width_mm: pt.width_mm,
    height_mm: pt.height_mm,
    bleed_mm: pt.bleed_mm,
    dpi: pt.dpi,
    orientation: pt.orientation,
  };
}
