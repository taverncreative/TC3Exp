/**
 * Generic Layout Resolver for Custom Artboard Products
 *
 * Resolves layouts for artboards with dynamic fold lines and panels.
 * Uses the same shared primitives (resolveField, resolveAsset) as the
 * standard, concertina, and gatefold resolvers — but derives panel
 * geometry from fold lines rather than hardcoded config.
 */

import type {
  EffectiveTemplateState,
  CustomerFieldValues,
  ResolvedLayout,
  ResolvedSide,
  ResolvedField,
  ResolvedAsset,
  EffectiveFieldDefinition,
  FoldLineSpec,
  ResolvedVerticalTimelineBlock,
  TypographyPresetSnapshot,
} from '@/lib/types/schema';
import type { DerivedPanel } from '@/lib/types/artboard';
import { derivePanels } from './derive-panels';
import { resolveField, resolveAsset } from './resolve-layout';
import { parseTimelineEvents } from './concertina-config';
import {
  computeVerticalTimelineBlock,
  VERTICAL_TIMELINE_CONFIG,
} from './gatefold-config';

// =============================================================================
// CONSTANTS
// =============================================================================

const PT_TO_MM = 0.3528;

const DEFAULT_PANEL_SETTINGS = {
  maxHeightPct: 85,
  maxWidthPct: 85,
  gapMm: 5,
};

export interface CustomPanelSettings {
  maxHeightPct: number;
  maxWidthPct: number;
  gapMm: number;
}

export interface ResolveCustomLayoutOptions {
  panelSettings?: Record<string, CustomPanelSettings>;
}

// =============================================================================
// MAIN RESOLVER
// =============================================================================

/**
 * Resolve a custom artboard layout.
 *
 * 1. Derives panels from fold lines
 * 2. Groups fields by panel_key
 * 3. Resolves fields within each panel using panel-relative widths
 * 4. Auto-stacks fields vertically within each panel
 * 5. Handles timeline fields if present
 * 6. Builds front + optional back ResolvedLayout
 */
export async function resolveCustomLayout(
  effectiveState: EffectiveTemplateState,
  customerValues: CustomerFieldValues,
  accentHex: string | null,
  foldLines: FoldLineSpec[],
  options?: ResolveCustomLayoutOptions,
): Promise<ResolvedLayout> {
  const { product_template: spec, fields, assets, accent_rules } = effectiveState;
  const cardWidthMm = spec.width_mm;
  const panels = derivePanels(spec.width_mm, spec.height_mm, foldLines);
  const panelMap = new Map(panels.map((p) => [p.key, p]));
  const twoSided = spec.two_sided ?? false;

  // Separate fields by side
  const frontFields = fields.filter((f) => f.side === 'front' && !f.is_hidden && !f.is_removed);
  const backFields = fields.filter((f) => f.side === 'back' && !f.is_hidden && !f.is_removed);

  // Resolve front side
  const frontResolved = await resolveFieldsForSide(
    frontFields, customerValues, cardWidthMm, accentHex, panels, panelMap, options,
  );

  // Resolve front assets
  const frontAssets: ResolvedAsset[] = assets
    .filter((a) => a.side === 'front')
    .map((a) => resolveAsset(a, accentHex, accent_rules));

  const frontSide: ResolvedSide = {
    fields: frontResolved.fields,
    assets: frontAssets,
  };

  // Check for timeline on front
  if (frontResolved.timelineBlock) {
    frontSide.verticalTimelineBlock = frontResolved.timelineBlock;
  }

  // If not two-sided, return front only
  if (!twoSided) {
    return { front: frontSide };
  }

  // Resolve back side
  const backResolved = await resolveFieldsForSide(
    backFields, customerValues, cardWidthMm, accentHex, panels, panelMap, options,
  );

  const backAssets: ResolvedAsset[] = assets
    .filter((a) => a.side === 'back')
    .map((a) => resolveAsset(a, accentHex, accent_rules));

  const backSide: ResolvedSide = {
    fields: backResolved.fields,
    assets: backAssets,
  };

  if (backResolved.timelineBlock) {
    backSide.verticalTimelineBlock = backResolved.timelineBlock;
  }

  return { front: frontSide, back: backSide };
}

// =============================================================================
// SIDE RESOLVER
// =============================================================================

interface SideResolveResult {
  fields: ResolvedField[];
  timelineBlock?: ResolvedVerticalTimelineBlock;
}

async function resolveFieldsForSide(
  sideFields: EffectiveFieldDefinition[],
  customerValues: CustomerFieldValues,
  cardWidthMm: number,
  accentHex: string | null,
  panels: DerivedPanel[],
  panelMap: Map<string, DerivedPanel>,
  options?: ResolveCustomLayoutOptions,
): Promise<SideResolveResult> {
  const allResolved: ResolvedField[] = [];
  let timelineBlock: ResolvedVerticalTimelineBlock | undefined;

  // Group fields by panel_key (null panel_key → no panel, full artboard)
  const fieldsByPanel = new Map<string, EffectiveFieldDefinition[]>();
  const noPanelFields: EffectiveFieldDefinition[] = [];

  for (const field of sideFields) {
    const pk = field.panel_key;
    if (pk && panelMap.has(pk)) {
      const list = fieldsByPanel.get(pk) ?? [];
      list.push(field);
      fieldsByPanel.set(pk, list);
    } else {
      noPanelFields.push(field);
    }
  }

  // Resolve fields without a panel assignment on full artboard
  for (const field of noPanelFields) {
    const resolved = await resolveField(field, customerValues, cardWidthMm, accentHex);
    allResolved.push(...resolved);
  }

  // Resolve fields within each panel
  for (const panel of panels) {
    const panelFields = fieldsByPanel.get(panel.key);
    if (!panelFields || panelFields.length === 0) continue;

    // Check for timeline fields in this panel
    const timelineFields = panelFields.filter((f) => f.section === 'timeline' || f.field_key === 'show_timeline');
    const regularFields = panelFields.filter((f) => f.section !== 'timeline' && f.field_key !== 'show_timeline');

    // Resolve regular fields with panel-relative width
    const panelResolved: ResolvedField[] = [];
    const sortOrderMap = new Map<string, number>();
    for (const field of regularFields) {
      sortOrderMap.set(field.field_key, field.sort_order);
      const resolved = await resolveField(field, customerValues, panel.width_mm, accentHex);
      // Offset x positions to absolute artboard coordinates
      for (const rf of resolved) {
        rf.resolved_x_mm = round2(rf.resolved_x_mm + panel.x_start_mm);
      }
      panelResolved.push(...resolved);
    }

    // Auto-stack within panel
    const settings = options?.panelSettings?.[panel.key] ?? DEFAULT_PANEL_SETTINGS;
    const stacked = autoStackInPanel(panelResolved, panel, settings, sortOrderMap);
    allResolved.push(...stacked);

    // Handle timeline if present
    if (timelineFields.length > 0 && !timelineBlock) {
      const showTimeline = customerValues['show_timeline'];
      if (showTimeline !== 'false') {
        const events = parseTimelineEvents(customerValues);
        if (events.length > 0) {
          // Use vertical timeline — find presets by name from fields' typography
          const titlePreset = findPresetInFields(
            panelFields,
            VERTICAL_TIMELINE_CONFIG.typography.titlePresetName,
          );
          const timePreset = findPresetInFields(
            panelFields,
            VERTICAL_TIMELINE_CONFIG.typography.timePresetName,
          );

          // Fall back to first field's typography if specific presets not found
          const fallbackPreset = panelFields[0]?.typography;
          const effectiveTitlePreset = titlePreset ?? fallbackPreset;
          const effectiveTimePreset = timePreset ?? fallbackPreset;

          if (effectiveTitlePreset && effectiveTimePreset) {
            timelineBlock = computeVerticalTimelineBlock(events, {
              config: VERTICAL_TIMELINE_CONFIG,
              titlePreset: effectiveTitlePreset,
              timePreset: effectiveTimePreset,
              accentHex: accentHex ?? '#6B8E6B',
              panelSafeTopMm: panel.safe_y_start_mm,
              panelSafeBottomMm: panel.safe_y_end_mm,
              panelSafeLeftMm: panel.safe_x_start_mm,
              panelSafeRightMm: panel.safe_x_end_mm,
            });
          }
        }
      }
    }
  }

  return { fields: allResolved, timelineBlock };
}

// =============================================================================
// AUTO-STACK
// =============================================================================

/**
 * Auto-stack fields vertically within a panel, centred in the safe zone.
 * Same algorithm as gatefold's autoStackInPanel but generalised for any panel shape.
 */
function autoStackInPanel(
  fields: ResolvedField[],
  panel: DerivedPanel,
  settings: CustomPanelSettings,
  sortOrderMap: Map<string, number>,
): ResolvedField[] {
  if (fields.length === 0) return [];

  const safeHeight = panel.safe_y_end_mm - panel.safe_y_start_mm;
  const safeWidth = panel.safe_x_end_mm - panel.safe_x_start_mm;
  const maxHeightMm = safeHeight * (settings.maxHeightPct / 100);
  const maxWidthMm = safeWidth * (settings.maxWidthPct / 100);
  const gapMm = settings.gapMm;
  const panelCentreX = panel.x_start_mm + panel.width_mm / 2;

  // Sort by sort_order (look up from map since ResolvedField doesn't carry sort_order)
  const sorted = [...fields].sort((a, b) => {
    const aSort = sortOrderMap.get(a.field_key) ?? 0;
    const bSort = sortOrderMap.get(b.field_key) ?? 0;
    return aSort - bSort;
  });

  // Compute gaps (tight for header→body, wider between items)
  const tightGapMm = 1.5;
  const betweenItemGapMm = 3;

  function gapAfterField(idx: number): number {
    if (idx >= sorted.length - 1) return 0;
    const curr = sorted[idx];
    const next = sorted[idx + 1];
    if (/header_\d+$/.test(curr.field_key) && /body_\d+$/.test(next.field_key)) {
      return tightGapMm;
    }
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
  const areaTopMm = panel.safe_y_start_mm + (safeHeight - maxHeightMm) / 2;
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

  const lines = field.resolved_lines?.length ?? 1;
  if (lines <= 0) return 0;
  const fontMm = field.resolved_font_size_pt * PT_TO_MM;
  // Tight bounding: earlier lines use full line-height; last line uses glyph height only
  if (lines === 1) return fontMm;
  return (lines - 1) * fontMm * field.resolved_line_height_ratio + fontMm;
}

// =============================================================================
// HELPERS
// =============================================================================

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Find a typography preset by name from fields' inlined typography data */
function findPresetInFields(
  fields: EffectiveFieldDefinition[],
  presetName: string,
): TypographyPresetSnapshot | undefined {
  for (const f of fields) {
    if (f.typography.name === presetName) return f.typography;
  }
  return undefined;
}
