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
  DPICustomField,
  ProductTemplate,
  GlobalColourSwatch,
  EffectiveFieldDefinition,
  EffectiveZone,
  EffectiveAssetPlacement,
  EffectiveAccentRule,
  EffectiveTemplateState,
  ProductTemplateSpec,
  RepeaterItem,
  RepeaterData,
  RepeaterStyleOverrides,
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
    is_removed: override?.is_removed ?? false,
    panel_key: base.panel_key ?? null,
  };
}

// =============================================================================
// CUSTOM FIELD EXPANSION
// =============================================================================

/** Default fallback preset for custom fields when no preset is assigned.
 *  Matches the global concertina body style: Montserrat 7.5pt, all caps, 0.1em spacing. */
const CUSTOM_FIELD_FALLBACK_PRESET: TypographyPresetSnapshot = {
  id: '_custom_fallback',
  name: 'Custom Field Default',
  font_family: 'Montserrat',
  font_weight: 400,
  font_style: 'normal',
  font_size_pt: 7.5,
  line_height_ratio: 1.4,
  letter_spacing_em: 0.1,
  text_transform: 'uppercase',
  text_align: 'center',
  color_hex: '#2d2926',
};

const REPEATER_HEADER_FALLBACK: TypographyPresetSnapshot = {
  id: '_repeater_header_fallback',
  name: 'Repeater Header',
  font_family: 'Montserrat',
  font_weight: 600,
  font_style: 'normal',
  font_size_pt: 7.5,
  line_height_ratio: 1.3,
  letter_spacing_em: 0.08,
  text_transform: 'uppercase',
  text_align: 'center',
  color_hex: '#2d2926',
};

const REPEATER_BODY_FALLBACK: TypographyPresetSnapshot = {
  id: '_repeater_body_fallback',
  name: 'Repeater Body',
  font_family: 'Montserrat',
  font_weight: 400,
  font_style: 'normal',
  font_size_pt: 7,
  line_height_ratio: 1.4,
  letter_spacing_em: -0.04,
  text_transform: 'none',
  text_align: 'center',
  color_hex: '#2d2926',
};

/** Apply inline style overrides on top of a resolved typography preset */
function applyStyleOverrides(
  base: TypographyPresetSnapshot,
  overrides?: RepeaterStyleOverrides,
): TypographyPresetSnapshot {
  if (!overrides) return base;
  return {
    ...base,
    font_size_pt: overrides.fontSizePt ?? base.font_size_pt,
    letter_spacing_em: overrides.letterSpacingEm ?? base.letter_spacing_em,
    line_height_ratio: overrides.lineHeightRatio ?? base.line_height_ratio,
    text_transform: (overrides.textTransform as TypographyPresetSnapshot['text_transform']) ?? base.text_transform,
  };
}

/**
 * Converts DPI custom fields into EffectiveFieldDefinition entries.
 *
 * - short_text → single 'text' field
 * - long_text → single 'textarea' field
 * - repeater → expands into pairs of text fields ({key}_header_N, {key}_body_N)
 *
 * Sort orders are offset by 1000 to place custom fields after template fields.
 */
export function expandCustomFields(
  customFields: DPICustomField[],
  presets: Map<string, TypographyPreset>,
): EffectiveFieldDefinition[] {
  const result: EffectiveFieldDefinition[] = [];

  for (const cf of customFields) {
    const baseSort = 1000 + cf.sort_order * 100;

    const cfSection = cf.section ?? 'custom';

    if (cf.field_type === 'short_text' || cf.field_type === 'long_text') {
      const typo = cf.typography_preset_id
        ? resolvePreset(cf.typography_preset_id, presets)
        : { ...CUSTOM_FIELD_FALLBACK_PRESET };
      if (cf.max_font_size_pt) typo.font_size_pt = cf.max_font_size_pt;
      if (cf.letter_spacing_em != null) typo.letter_spacing_em = cf.letter_spacing_em;
      if (cf.text_transform) typo.text_transform = cf.text_transform as 'none' | 'uppercase' | 'lowercase';

      result.push({
        field_key: cf.field_key,
        label: cf.label,
        side: 'front',
        section: cfSection,
        field_type: cf.field_type === 'short_text' ? 'text' : 'textarea',
        placeholder: cf.placeholder,
        default_value: cf.default_value,
        max_characters: null,
        max_lines: cf.field_type === 'long_text' ? 6 : null,
        is_required: false,
        sort_order: baseSort,
        typography: typo,
        y_position_mm: 120,
        x_center_mm: null,
        width_pct: cf.width_pct,
        is_accent_colored: cf.is_accent_colored,
        connector_is_accent_colored: false,
        min_font_size_pt: null,
        max_font_size_pt: cf.max_font_size_pt,
        names_connector: null,
        connector_typography: null,
        connector_font_size_pt: null,
        names_line_spacing_mm: null,
        names_on_one_line: false,
        stroke_weight_px: cf.stroke_weight_px || 0.4,
        display_format: null,
        is_hidden: false,
        is_removed: false,
      });
    } else if (cf.field_type === 'names') {
      const typo = cf.typography_preset_id
        ? resolvePreset(cf.typography_preset_id, presets)
        : { ...CUSTOM_FIELD_FALLBACK_PRESET };
      if (cf.max_font_size_pt) typo.font_size_pt = cf.max_font_size_pt;
      if (cf.letter_spacing_em != null) typo.letter_spacing_em = cf.letter_spacing_em;
      if (cf.text_transform) typo.text_transform = cf.text_transform as 'none' | 'uppercase' | 'lowercase';

      const connTypo = cf.connector_preset_id
        ? resolvePreset(cf.connector_preset_id, presets)
        : null;

      result.push({
        field_key: cf.field_key,
        label: cf.label,
        side: 'front',
        section: cfSection,
        field_type: 'paired_names',
        placeholder: null,
        default_value: cf.default_value,
        max_characters: 30,
        max_lines: null,
        is_required: false,
        sort_order: baseSort,
        typography: typo,
        y_position_mm: 120,
        x_center_mm: null,
        width_pct: cf.width_pct,
        is_accent_colored: cf.is_accent_colored,
        connector_is_accent_colored: cf.connector_is_accent_colored ?? false,
        min_font_size_pt: null,
        max_font_size_pt: cf.max_font_size_pt,
        names_connector: cf.names_connector ?? '&',
        connector_typography: connTypo,
        connector_font_size_pt: null,
        names_line_spacing_mm: cf.names_line_spacing_mm ?? 4.6,
        names_on_one_line: cf.names_on_one_line ?? false,
        stroke_weight_px: cf.stroke_weight_px || 0.4,
        display_format: null,
        is_hidden: false,
        is_removed: false,
      });
    } else if (cf.field_type === 'repeater') {
      // Parse default_value: supports both legacy array and new object format
      let items: RepeaterItem[] = [];
      let repeaterData: RepeaterData | null = null;
      try {
        const parsed = cf.default_value ? JSON.parse(cf.default_value) : [];
        if (Array.isArray(parsed)) {
          items = parsed; // legacy format: [{header, body}, ...]
        } else {
          repeaterData = parsed as RepeaterData;
          items = repeaterData.items ?? [];
        }
      } catch { /* empty */ }

      const headerStyle = repeaterData?.headerStyle;
      const bodyStyle = repeaterData?.bodyStyle;

      // Resolve base typography from preset, then apply inline overrides
      const headerTypoBase = cf.repeater_header_preset_id
        ? resolvePreset(cf.repeater_header_preset_id, presets)
        : { ...REPEATER_HEADER_FALLBACK };
      const headerTypo = applyStyleOverrides(headerTypoBase, headerStyle);

      const bodyTypoBase = cf.repeater_body_preset_id
        ? resolvePreset(cf.repeater_body_preset_id, presets)
        : { ...REPEATER_BODY_FALLBACK };
      const bodyTypo = applyStyleOverrides(bodyTypoBase, bodyStyle);

      // Cap repeater items at 3 — always render as columns (1/2/3)
      const clampedItems = items.slice(0, 3);
      const itemCount = clampedItems.length;
      const colsPerRow = itemCount; // 1→1col, 2→2col, 3→3col
      const colGapPct = 3; // gap between columns as percentage
      const itemWidthPct = colsPerRow === 1
        ? cf.width_pct
        : Math.round((cf.width_pct - colGapPct * (colsPerRow - 1)) / colsPerRow);

      // Centre-align text in all column configurations
      const headerTextAlign = 'center' as const;
      const bodyTextAlign = 'center' as const;

      // Header accent colour: always true for repeater headers (accent by default)
      const headerAccent = headerStyle?.isAccentColored !== undefined
        ? headerStyle.isAccentColored
        : true;

      // Each repeater uses a unique Y base so fields from different repeaters don't merge
      const repeaterYBase = 120 + cf.sort_order * 30;

      clampedItems.forEach((item, idx) => {
        // All items in a single row of columns (no 2×2 grid)
        const headerY = repeaterYBase;
        const bodyY = headerY + 1;
        const pairBase = baseSort;
        const headerSortOffset = idx;
        const bodySortOffset = colsPerRow + idx;

        // Header entry
        result.push({
          field_key: `${cf.field_key}_header_${idx}`,
          label: `${cf.label} — Item ${idx + 1} Header`,
          side: 'front',
          section: cfSection,
          field_type: 'text',
          placeholder: item.header || 'Heading',
          default_value: item.header,
          max_characters: colsPerRow >= 2 ? 30 : 50,
          max_lines: null,
          is_required: false,
          sort_order: pairBase + headerSortOffset,
          typography: { ...headerTypo, text_align: headerTextAlign },
          y_position_mm: headerY,
          x_center_mm: null,
          width_pct: itemWidthPct,
          is_accent_colored: headerAccent,
          connector_is_accent_colored: false,
          min_font_size_pt: null,
          max_font_size_pt: headerTypo.font_size_pt,
          names_connector: null,
          connector_typography: null,
          connector_font_size_pt: null,
          names_line_spacing_mm: null,
          names_on_one_line: false,
          stroke_weight_px: headerStyle?.strokeWeightPx ?? 0.3,
          display_format: null,
          is_hidden: false,
          is_removed: false,
        });

        // Body entry — min_font_size_pt = max to prevent auto-shrinking (wraps instead)
        const bodyFontPt = bodyTypo.font_size_pt;
        result.push({
          field_key: `${cf.field_key}_body_${idx}`,
          label: `${cf.label} — Item ${idx + 1} Body`,
          side: 'front',
          section: cfSection,
          field_type: 'textarea',
          placeholder: item.body || 'Description text goes here',
          default_value: item.body,
          max_characters: colsPerRow >= 2 ? (colsPerRow === 3 ? 80 : 100) : 150,
          max_lines: 8,
          is_required: false,
          sort_order: pairBase + bodySortOffset,
          typography: { ...bodyTypo, text_align: bodyTextAlign },
          y_position_mm: bodyY,
          x_center_mm: null,
          width_pct: itemWidthPct,
          is_accent_colored: false,
          connector_is_accent_colored: false,
          min_font_size_pt: bodyFontPt,
          max_font_size_pt: bodyFontPt,
          names_connector: null,
          connector_typography: null,
          connector_font_size_pt: null,
          names_line_spacing_mm: null,
          names_on_one_line: false,
          stroke_weight_px: bodyStyle?.strokeWeightPx ?? 0,
          display_format: null,
          is_hidden: false,
          is_removed: false,
        });
      });
    } else if (cf.field_type === 'date') {
      const typo = cf.typography_preset_id
        ? resolvePreset(cf.typography_preset_id, presets)
        : { ...CUSTOM_FIELD_FALLBACK_PRESET };
      if (cf.max_font_size_pt) typo.font_size_pt = cf.max_font_size_pt;
      if (cf.letter_spacing_em != null) typo.letter_spacing_em = cf.letter_spacing_em;
      if (cf.text_transform) typo.text_transform = cf.text_transform as 'none' | 'uppercase' | 'lowercase';

      result.push({
        field_key: cf.field_key,
        label: cf.label,
        side: 'front',
        section: cfSection,
        field_type: 'date',
        placeholder: cf.placeholder,
        default_value: cf.default_value,
        max_characters: null,
        max_lines: null,
        is_required: false,
        sort_order: baseSort,
        typography: typo,
        y_position_mm: 120,
        x_center_mm: null,
        width_pct: cf.width_pct,
        is_accent_colored: cf.is_accent_colored,
        connector_is_accent_colored: false,
        min_font_size_pt: null,
        max_font_size_pt: cf.max_font_size_pt,
        names_connector: null,
        connector_typography: null,
        connector_font_size_pt: null,
        names_line_spacing_mm: null,
        names_on_one_line: false,
        stroke_weight_px: cf.stroke_weight_px || 0.4,
        display_format: cf.display_format ?? 'D MMMM YYYY',
        is_hidden: false,
        is_removed: false,
      });
    }
  }

  return result;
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
  /** Per-DPI custom fields (optional for backwards compatibility) */
  customFields?: DPICustomField[];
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

  const templateFields = mergeFieldOverrides(input.baseFields, input.fieldOverrides, presetsMap);
  const customFieldDefs = expandCustomFields(input.customFields ?? [], presetsMap);

  return {
    product_template: toProductTemplateSpec(input.productTemplate),
    fields: [...templateFields, ...customFieldDefs],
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
    fold_lines: pt.fold_lines ?? null,
    two_sided: pt.two_sided ?? false,
  };
}
