/**
 * TC3 — Gatefold Layout Resolver
 *
 * Front: field resolution on full 254×177.8mm artboard
 * Inside centre: auto-stacked invitation wording
 * Inside left: guest info repeater + optional QR
 * Inside right: vertical timeline via computeVerticalTimelineBlock()
 *
 * Imports resolveField() and resolveAsset() from resolve-layout.ts.
 * Pure function — no DOM, no side effects, no database access.
 */

import { resolveField, resolveAsset } from './resolve-layout';
import {
  GATEFOLD_PANELS,
  GATEFOLD_PANEL_MAP,
  GATEFOLD_CARD_WIDTH_MM,
  GATEFOLD_CARD_HEIGHT_MM,
  VERTICAL_TIMELINE_CONFIG,
  computeVerticalTimelineBlock,
  parseTimelineEvents,
  type GatefoldPanelDefinition,
} from './gatefold-config';
import { estimateFieldHeightMm } from './concertina-config';
import type {
  EffectiveTemplateState,
  CustomerFieldValues,
  ResolvedLayout,
  ResolvedField,
  ResolvedAsset,
  ResolvedVerticalTimelineBlock,
  TypographyPresetSnapshot,
} from '../types/schema';

/** 1pt = 0.3528mm */
const PT_TO_MM = 0.3528;

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/**
 * Find a typography preset by name.
 */
function findPresetByName(
  presets: Record<string, TypographyPresetSnapshot>,
  name: string,
): TypographyPresetSnapshot | undefined {
  if (presets[name]) return presets[name];
  return Object.values(presets).find((p) => p.name === name);
}

// =============================================================================
// PANEL LAYOUT SETTINGS
// =============================================================================

export interface GatefoldPanelSettings {
  maxHeightPct: number;
  maxWidthPct: number;
  gapMm: number;
}

export interface GatefoldLayoutOptions {
  panelSettings?: Record<string, GatefoldPanelSettings>;
}

// =============================================================================
// MAIN RESOLVER
// =============================================================================

export async function resolveGatefoldLayout(
  effectiveState: EffectiveTemplateState,
  customerValues: CustomerFieldValues,
  accentHex: string | null,
  options?: GatefoldLayoutOptions,
): Promise<ResolvedLayout> {
  const cardWidthMm = effectiveState.product_template.width_mm;
  const cardHeightMm = effectiveState.product_template.height_mm;
  const ps = options?.panelSettings ?? {};

  function getPanelSettings(panelKey: string): GatefoldPanelSettings {
    return ps[panelKey] ?? { maxHeightPct: 85, maxWidthPct: 85, gapMm: 5 };
  }

  // Build source-field lookup for section access
  const srcFieldMap = new Map(
    effectiveState.fields.map((f) => [f.field_key, f]),
  );

  // =========================================================================
  // FRONT SIDE — full 254×177.8mm artboard
  // =========================================================================

  const frontFields = await resolveFrontFields(
    effectiveState,
    customerValues,
    cardWidthMm,
    cardHeightMm,
    accentHex,
    srcFieldMap,
    getPanelSettings,
  );

  const frontAssets = effectiveState.assets
    .filter((a) => a.side === 'front')
    .map((asset) => resolveAsset(asset, accentHex, effectiveState.accent_rules));

  // =========================================================================
  // INSIDE (BACK) SIDE — 3 panels
  // =========================================================================

  const insideAssets = effectiveState.assets
    .filter((a) => a.side === 'back')
    .map((asset) => resolveAsset(asset, accentHex, effectiveState.accent_rules));

  // Resolve all inside-side DB fields
  const insideDbFields = effectiveState.fields
    .filter((f) => f.side === 'back' && !f.is_hidden && !f.is_removed);

  const rawInsideFieldArrays = await Promise.all(
    insideDbFields.map((field) => {
      // Use panel width for x_center_mm calculations on panel-specific fields
      const panel = GATEFOLD_PANEL_MAP[field.section];
      const widthForResolve = panel ? panel.width_mm : cardWidthMm;
      return resolveField(field, customerValues, widthForResolve, accentHex);
    }),
  );
  let rawInsideFields: ResolvedField[] = rawInsideFieldArrays.flat();

  // Adjust x positions: resolveField uses panel width for width_pct calculations,
  // but positions are relative to the panel. We need to offset to absolute artboard coordinates.
  rawInsideFields = rawInsideFields.map((rf) => {
    const section = srcFieldMap.get(rf.field_key)?.section;
    const panel = section ? GATEFOLD_PANEL_MAP[section] : null;
    if (panel) {
      // Shift x from panel-relative to absolute artboard position
      return { ...rf, resolved_x_mm: rf.resolved_x_mm + panel.x_start_mm };
    }
    return rf;
  });

  // ── Inside Centre: auto-stack invitation wording fields ─────────────
  const centrePanel = GATEFOLD_PANEL_MAP['inside_centre']!;
  const centreSettings = getPanelSettings('inside_centre');
  const centreFields = rawInsideFields.filter((rf) => {
    const section = srcFieldMap.get(rf.field_key)?.section;
    return section === 'inside_centre';
  });
  const otherInsideFields = rawInsideFields.filter((rf) => {
    const section = srcFieldMap.get(rf.field_key)?.section;
    return section !== 'inside_centre';
  });

  const stackedCentreFields = autoStackInPanel(
    centreFields,
    centrePanel,
    centreSettings,
    srcFieldMap,
  );

  // ── Inside Left: auto-stack guest info fields ─────────────────────────
  const leftPanel = GATEFOLD_PANEL_MAP['inside_left']!;
  const leftSettings = getPanelSettings('inside_left');
  const leftFields = otherInsideFields.filter((rf) => {
    const section = srcFieldMap.get(rf.field_key)?.section;
    return section === 'inside_left';
  });
  const nonLeftFields = otherInsideFields.filter((rf) => {
    const section = srcFieldMap.get(rf.field_key)?.section;
    return section !== 'inside_left';
  });

  // Resolve guest info repeater fields from CustomerFieldValues
  const guestRepeaterFields = await resolveGuestInfoRepeater(
    effectiveState,
    customerValues,
    accentHex,
    leftPanel,
  );

  const allLeftFields = [...leftFields, ...guestRepeaterFields];
  const stackedLeftFields = autoStackInPanel(
    allLeftFields,
    leftPanel,
    leftSettings,
    srcFieldMap,
  );

  // ── Inside Right: vertical timeline ───────────────────────────────────
  const rightPanel = GATEFOLD_PANEL_MAP['inside_right']!;
  const timelineEvents = parseTimelineEvents(customerValues);
  const showTimeline = customerValues['show_timeline'] !== 'false';

  let verticalTimelineBlock: ResolvedVerticalTimelineBlock | undefined;
  if (showTimeline && timelineEvents.length > 0) {
    const titlePreset = findPresetByName(
      effectiveState.typography_presets,
      VERTICAL_TIMELINE_CONFIG.typography.titlePresetName,
    );
    const timePreset = findPresetByName(
      effectiveState.typography_presets,
      VERTICAL_TIMELINE_CONFIG.typography.timePresetName,
    );
    if (titlePreset && timePreset) {
      verticalTimelineBlock = computeVerticalTimelineBlock(timelineEvents, {
        config: VERTICAL_TIMELINE_CONFIG,
        titlePreset,
        timePreset,
        accentHex: accentHex ?? '#1a1a1a',
        panelSafeTopMm: rightPanel.safe_top_mm,
        panelSafeBottomMm: rightPanel.safe_bottom_mm,
        panelSafeLeftMm: rightPanel.safe_left_mm,
        panelSafeRightMm: rightPanel.safe_right_mm,
      });
    }
  }

  // Combine all inside fields
  const insideFields: ResolvedField[] = [
    ...stackedCentreFields,
    ...stackedLeftFields,
    ...nonLeftFields,
  ];

  return {
    front: {
      fields: frontFields,
      assets: frontAssets,
    },
    back: {
      fields: insideFields,
      assets: insideAssets,
      verticalTimelineBlock,
    },
  };
}

// =============================================================================
// FRONT SIDE RESOLUTION
// =============================================================================

async function resolveFrontFields(
  effectiveState: EffectiveTemplateState,
  customerValues: CustomerFieldValues,
  cardWidthMm: number,
  cardHeightMm: number,
  accentHex: string | null,
  srcFieldMap: Map<string, (typeof effectiveState.fields)[0]>,
  getPanelSettings: (key: string) => GatefoldPanelSettings,
): Promise<ResolvedField[]> {
  // Resolve all front-side fields using full artboard width
  const frontDbFields = effectiveState.fields
    .filter((f) => f.side === 'front' && !f.is_hidden && !f.is_removed);

  const rawFieldArrays = await Promise.all(
    frontDbFields.map((field) =>
      resolveField(field, customerValues, cardWidthMm, accentHex),
    ),
  );
  const rawFields = rawFieldArrays.flat();

  // Front fields use their template Y positions directly — no auto-stacking.
  // Names are centred on the artboard, flap fields positioned via x_center_mm.
  const resolvedFields: ResolvedField[] = [];

  const namesField = rawFields.find((f) => f.field_type === 'paired_names');
  const dateField = rawFields.find((f) => f.field_key === 'event_date');
  const otherFields = rawFields.filter(
    (f) => f.field_type !== 'paired_names' && f.field_key !== 'event_date',
  );

  // Place names first, then date below with gap
  const frontSettings = getPanelSettings('front');
  if (namesField) {
    const namesH = fieldHeightMm(namesField);
    resolvedFields.push(namesField);

    if (dateField) {
      const dateY = namesField.resolved_y_mm + namesH + frontSettings.gapMm;
      resolvedFields.push({ ...dateField, resolved_y_mm: dateY });
    }
  } else if (dateField) {
    resolvedFields.push(dateField);
  }

  // Other front fields keep their template positions
  for (const f of otherFields) {
    resolvedFields.push(f);
  }

  return resolvedFields;
}

// =============================================================================
// GUEST INFO REPEATER
// =============================================================================

/**
 * Resolve guest info repeater fields from CustomerFieldValues.
 * Guest info uses keys: guest_info_header_N, guest_info_body_N
 * Headers are accent-coloured, body text is standard.
 */
async function resolveGuestInfoRepeater(
  effectiveState: EffectiveTemplateState,
  customerValues: CustomerFieldValues,
  accentHex: string | null,
  panel: GatefoldPanelDefinition,
): Promise<ResolvedField[]> {
  const headingPreset = findPresetByName(
    effectiveState.typography_presets,
    'Gatefold Guest Info Heading',
  );
  const bodyPreset = findPresetByName(
    effectiveState.typography_presets,
    'Gatefold Guest Info Body',
  );
  if (!headingPreset || !bodyPreset) return [];

  const fields: ResolvedField[] = [];
  const safeWidth = panel.safe_right_mm - panel.safe_left_mm;
  const centreX = panel.x_start_mm + panel.width_mm / 2;

  // Parse repeater items (up to 8)
  for (let i = 0; i < 8; i++) {
    const headerVal = customerValues[`guest_info_header_${i}`];
    const bodyVal = customerValues[`guest_info_body_${i}`];
    if (typeof headerVal !== 'string' && typeof bodyVal !== 'string') break;

    const headerText = typeof headerVal === 'string' ? headerVal.trim() : '';
    const bodyText = typeof bodyVal === 'string' ? bodyVal.trim() : '';

    if (headerText) {
      fields.push({
        field_key: `guest_info_header_${i}`,
        field_type: 'text',
        raw_value: headerText,
        rendered_text: headerText,
        resolved_font_family: headingPreset.font_family,
        resolved_font_size_pt: headingPreset.font_size_pt,
        resolved_font_weight: headingPreset.font_weight,
        resolved_font_style: headingPreset.font_style,
        resolved_letter_spacing_em: headingPreset.letter_spacing_em,
        resolved_line_height_ratio: headingPreset.line_height_ratio,
        resolved_text_transform: headingPreset.text_transform,
        resolved_text_align: headingPreset.text_align,
        resolved_color_hex: accentHex ?? headingPreset.color_hex,
        resolved_x_mm: centreX - safeWidth * 0.4,
        resolved_y_mm: 0, // will be positioned by auto-stack
        resolved_width_mm: safeWidth * 0.8,
        resolved_lines: [headerText],
        auto_fit_applied: false,
        auto_fit_scale: 1,
        resolved_stroke_weight_px: 0,
      });
    }

    if (bodyText) {
      fields.push({
        field_key: `guest_info_body_${i}`,
        field_type: 'textarea',
        raw_value: bodyText,
        rendered_text: bodyText,
        resolved_font_family: bodyPreset.font_family,
        resolved_font_size_pt: bodyPreset.font_size_pt,
        resolved_font_weight: bodyPreset.font_weight,
        resolved_font_style: bodyPreset.font_style,
        resolved_letter_spacing_em: bodyPreset.letter_spacing_em,
        resolved_line_height_ratio: bodyPreset.line_height_ratio,
        resolved_text_transform: bodyPreset.text_transform,
        resolved_text_align: bodyPreset.text_align,
        resolved_color_hex: bodyPreset.color_hex,
        resolved_x_mm: centreX - safeWidth * 0.4,
        resolved_y_mm: 0, // will be positioned by auto-stack
        resolved_width_mm: safeWidth * 0.8,
        resolved_lines: bodyText.split('\n'),
        auto_fit_applied: false,
        auto_fit_scale: 1,
        resolved_stroke_weight_px: 0,
      });
    }
  }

  return fields;
}

// =============================================================================
// AUTO-STACK WITHIN PANEL
// =============================================================================

/**
 * Auto-stack fields vertically within a panel, centred in the safe zone.
 */
function autoStackInPanel(
  fields: ResolvedField[],
  panel: GatefoldPanelDefinition,
  settings: GatefoldPanelSettings,
  srcFieldMap: Map<string, { sort_order: number }>,
): ResolvedField[] {
  if (fields.length === 0) return [];

  const safeHeight = panel.safe_bottom_mm - panel.safe_top_mm;
  const safeWidth = panel.safe_right_mm - panel.safe_left_mm;
  const maxHeightMm = safeHeight * (settings.maxHeightPct / 100);
  const maxWidthMm = safeWidth * (settings.maxWidthPct / 100);
  const gapMm = settings.gapMm;
  const panelCentreX = panel.x_start_mm + panel.width_mm / 2;

  // Sort by sort_order
  const sorted = [...fields].sort((a, b) => {
    const aSort = srcFieldMap.get(a.field_key)?.sort_order ?? 0;
    const bSort = srcFieldMap.get(b.field_key)?.sort_order ?? 0;
    return aSort - bSort;
  });

  // Compute row heights with special gaps for repeater header→body pairs
  const tightGapMm = 1.5;
  const betweenItemGapMm = 3;

  function gapAfterField(idx: number): number {
    if (idx >= sorted.length - 1) return 0;
    const curr = sorted[idx];
    const next = sorted[idx + 1];
    // Header → body within same repeater item: tight gap
    if (/header_\d+$/.test(curr.field_key) && /body_\d+$/.test(next.field_key)) {
      return tightGapMm;
    }
    // Body → next header: between-item gap
    if (/body_\d+$/.test(curr.field_key) && /header_\d+$/.test(next.field_key)) {
      return betweenItemGapMm;
    }
    return gapMm;
  }

  const rowHeights = sorted.map((f) => fieldHeightMm(f));
  let totalHeight = rowHeights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < sorted.length - 1; i++) {
    totalHeight += gapAfterField(i);
  }

  // Vertically centre in safe zone
  const areaTopMm = panel.safe_top_mm + (safeHeight - maxHeightMm) / 2;
  const blockTopMm = areaTopMm + (maxHeightMm - totalHeight) / 2;

  let yMm = blockTopMm;
  const result: ResolvedField[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const f = sorted[i];
    const clampedW = Math.min(f.resolved_width_mm, maxWidthMm);
    const clampedX = panelCentreX - clampedW / 2;

    // Subtract half-leading for tight glyph-top alignment
    const halfLeading = f.resolved_font_size_pt * PT_TO_MM
      * (f.resolved_line_height_ratio - 1) / 2;

    result.push({
      ...f,
      resolved_y_mm: round2(yMm - halfLeading),
      resolved_width_mm: clampedW,
      resolved_x_mm: round2(clampedX),
    });

    yMm += rowHeights[i] + gapAfterField(i);
  }

  return result;
}

// =============================================================================
// FIELD HEIGHT ESTIMATION
// =============================================================================

function fieldHeightMm(field: ResolvedField): number {
  if (field.field_type === 'paired_names') {
    if (field.names_on_one_line) {
      return field.resolved_font_size_pt * PT_TO_MM;
    }
    const nameLineH = field.resolved_font_size_pt * PT_TO_MM * field.resolved_line_height_ratio;
    const nameGlyphH = field.resolved_font_size_pt * PT_TO_MM;
    const connPt = field.connector_font_size_pt ?? field.resolved_font_size_pt;
    const connLineH = connPt * PT_TO_MM * field.resolved_line_height_ratio;
    const spacingMm = field.names_line_spacing_mm ?? 0;
    return nameLineH + spacingMm + connLineH + spacingMm + nameGlyphH;
  }

  const lineCount = field.resolved_lines.length || 1;
  return estimateFieldHeightMm(
    field.resolved_font_size_pt,
    field.resolved_line_height_ratio,
    lineCount,
  );
}
