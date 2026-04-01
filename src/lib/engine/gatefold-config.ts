/**
 * TC3 — Gatefold Invitation Configuration
 *
 * Code-defined config for the gatefold invitation (254×177.8mm flat / 127×177.8mm folded).
 * Panel definitions (X-axis), vertical timeline layout, and parsing utilities.
 *
 * Reuses timeline events / icons from concertina-config.ts.
 */

import type {
  CustomerFieldValues,
  ResolvedVerticalTimelineBlock,
  ResolvedVerticalTimelineItem,
  TypographyPresetSnapshot,
} from '../types/schema';

// Re-export shared timeline utilities from concertina-config
export {
  parseTimelineEvents,
  parseTimelineEventsRaw,
  timelineEventsToValues,
  TIMELINE_ICONS,
} from './concertina-config';
export type { TimelineEvent, TimelineIcon } from './concertina-config';

// =============================================================================
// CONSTANTS
// =============================================================================

/** 1pt = 0.3528mm */
const PT_TO_MM = 0.3528;

/** Safety margin from fold lines and card edges in mm */
const FOLD_SAFETY_MARGIN_MM = 5;

/** Gatefold flat (open) width: 10 inches = 254mm */
export const GATEFOLD_CARD_WIDTH_MM = 254;

/** Gatefold height: 7 inches = 177.8mm */
export const GATEFOLD_CARD_HEIGHT_MM = 177.8;

/** Gatefold folded width: 5 inches = 127mm */
export const GATEFOLD_FOLDED_WIDTH_MM = 127;

/** Left flap width: 2.5 inches = 63.5mm */
const LEFT_FLAP_WIDTH_MM = 63.5;

/** Centre panel width: 5 inches = 127mm */
const CENTRE_PANEL_WIDTH_MM = 127;

/** Round to 2 decimal places */
function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

// =============================================================================
// PANEL DEFINITIONS (X-axis)
// =============================================================================

export interface GatefoldPanelDefinition {
  /** Unique panel key */
  key: string;
  /** Display label */
  label: string;
  /** Absolute x start in mm on the 254mm artboard */
  x_start_mm: number;
  /** Absolute x end in mm on the 254mm artboard */
  x_end_mm: number;
  /** Panel width in mm */
  width_mm: number;
  /** Safe zone left edge in absolute mm */
  safe_left_mm: number;
  /** Safe zone right edge in absolute mm */
  safe_right_mm: number;
  /** Safe zone top edge in absolute mm */
  safe_top_mm: number;
  /** Safe zone bottom edge in absolute mm */
  safe_bottom_mm: number;
  /** Semantic role */
  content_role: 'guest_info' | 'wording' | 'timeline';
}

/**
 * The 3 inside panels of a gatefold invitation.
 *
 * Panel layout (left to right on 254mm artboard):
 *   Inside Left  (  0 –  63.5mm) — Guest info repeater + QR
 *   Inside Centre ( 63.5–190.5mm) — Invitation wording
 *   Inside Right  (190.5–254mm)  — Vertical timeline
 *
 * Fold lines at x=63.5mm and x=190.5mm.
 * Safe zone: 5mm from all edges and fold lines.
 */
export const GATEFOLD_PANELS: readonly GatefoldPanelDefinition[] = [
  {
    key: 'inside_left',
    label: 'Inside Left',
    x_start_mm: 0,
    x_end_mm: LEFT_FLAP_WIDTH_MM,
    width_mm: LEFT_FLAP_WIDTH_MM,
    safe_left_mm: FOLD_SAFETY_MARGIN_MM,
    safe_right_mm: LEFT_FLAP_WIDTH_MM - FOLD_SAFETY_MARGIN_MM,
    safe_top_mm: FOLD_SAFETY_MARGIN_MM,
    safe_bottom_mm: GATEFOLD_CARD_HEIGHT_MM - FOLD_SAFETY_MARGIN_MM,
    content_role: 'guest_info',
  },
  {
    key: 'inside_centre',
    label: 'Inside Centre',
    x_start_mm: LEFT_FLAP_WIDTH_MM,
    x_end_mm: LEFT_FLAP_WIDTH_MM + CENTRE_PANEL_WIDTH_MM,
    width_mm: CENTRE_PANEL_WIDTH_MM,
    safe_left_mm: LEFT_FLAP_WIDTH_MM + FOLD_SAFETY_MARGIN_MM,
    safe_right_mm: LEFT_FLAP_WIDTH_MM + CENTRE_PANEL_WIDTH_MM - FOLD_SAFETY_MARGIN_MM,
    safe_top_mm: FOLD_SAFETY_MARGIN_MM,
    safe_bottom_mm: GATEFOLD_CARD_HEIGHT_MM - FOLD_SAFETY_MARGIN_MM,
    content_role: 'wording',
  },
  {
    key: 'inside_right',
    label: 'Inside Right',
    x_start_mm: LEFT_FLAP_WIDTH_MM + CENTRE_PANEL_WIDTH_MM,
    x_end_mm: GATEFOLD_CARD_WIDTH_MM,
    width_mm: LEFT_FLAP_WIDTH_MM,
    safe_left_mm: LEFT_FLAP_WIDTH_MM + CENTRE_PANEL_WIDTH_MM + FOLD_SAFETY_MARGIN_MM,
    safe_right_mm: GATEFOLD_CARD_WIDTH_MM - FOLD_SAFETY_MARGIN_MM,
    safe_top_mm: FOLD_SAFETY_MARGIN_MM,
    safe_bottom_mm: GATEFOLD_CARD_HEIGHT_MM - FOLD_SAFETY_MARGIN_MM,
    content_role: 'timeline',
  },
] as const;

/** O(1) lookup map */
export const GATEFOLD_PANEL_MAP: Record<string, GatefoldPanelDefinition> =
  Object.fromEntries(GATEFOLD_PANELS.map((p) => [p.key, p]));

// =============================================================================
// VERTICAL TIMELINE CONFIG
// =============================================================================

export interface VerticalTimelineConfig {
  /** Min / max events */
  minEvents: number;
  maxEvents: number;
  /** Icon size in mm (square) */
  iconSizeMm: number;
  /** Base title font size in pt */
  baseTitlePt: number;
  /** Base time font size in pt */
  baseTimePt: number;
  /** Title font floor in pt */
  titleFloorPt: number;
  /** Time font floor in pt */
  timeFloorPt: number;
  /** Title tracking in em */
  titleTrackingEm: number;
  /** Time tracking in em */
  timeTrackingEm: number;
  /** Line height ratio */
  lineHeight: number;
  /** Typography preset references */
  typography: {
    titlePresetName: string;
    timePresetName: string;
  };
  /** Vertical layout params */
  layout: {
    /** Gap between icon bottom and next icon top in mm (base — scales with event count) */
    baseEventGapMm: number;
    /** Minimum gap between events in mm */
    minEventGapMm: number;
    /** Gap between icon right edge and label left in mm */
    iconLabelGapMm: number;
    /** Vertical line x offset from icon centre in mm (0 = centred) */
    lineXOffsetMm: number;
    /** Vertical line thickness in mm */
    lineThicknessMm: number;
    /** How far the vertical line extends past first/last icons in mm */
    endCapExtendMm: number;
  };
}

export const VERTICAL_TIMELINE_CONFIG: VerticalTimelineConfig = {
  minEvents: 3,
  maxEvents: 9,
  iconSizeMm: 5,
  baseTitlePt: 6,
  baseTimePt: 5.5,
  titleFloorPt: 4.5,
  timeFloorPt: 4,
  titleTrackingEm: 0.08,
  timeTrackingEm: 0.04,
  lineHeight: 1.3,
  typography: {
    titlePresetName: 'Gatefold Timeline Title',
    timePresetName: 'Gatefold Timeline Time',
  },
  layout: {
    baseEventGapMm: 14,
    minEventGapMm: 8,
    iconLabelGapMm: 3,
    lineXOffsetMm: 0,
    lineThicknessMm: 0.3,
    endCapExtendMm: 3,
  },
};

// =============================================================================
// ESTIMATE FIELD HEIGHT
// =============================================================================

function estimateFieldHeightMm(
  fontSizePt: number,
  lineHeightRatio: number,
  lineCount: number,
): number {
  if (lineCount <= 0) return 0;
  const fullLineH = fontSizePt * PT_TO_MM * lineHeightRatio;
  const lastLineH = fontSizePt * PT_TO_MM;
  return fullLineH * (lineCount - 1) + lastLineH;
}

// =============================================================================
// COMPUTE VERTICAL TIMELINE BLOCK
// =============================================================================

export interface ComputeVerticalTimelineOptions {
  config: VerticalTimelineConfig;
  titlePreset: TypographyPresetSnapshot;
  timePreset: TypographyPresetSnapshot;
  accentHex: string;
  /** Panel safe zone boundaries */
  panelSafeTopMm: number;
  panelSafeBottomMm: number;
  panelSafeLeftMm: number;
  panelSafeRightMm: number;
}

/**
 * Compute a vertical timeline block for the gatefold inside-right panel.
 *
 * Events are stacked top-to-bottom with icons on the left and labels to the right.
 * A vertical line connects the icons. The entire block vertically centres in
 * the available safe zone.
 *
 * Pure function — no side effects, no DOM, no async.
 */
export function computeVerticalTimelineBlock(
  events: Array<{ title: string; time: string; icon: string }>,
  opts: ComputeVerticalTimelineOptions,
): ResolvedVerticalTimelineBlock {
  const { config, titlePreset, timePreset, accentHex } = opts;

  if (events.length === 0) {
    return {
      items: [],
      iconSizeMm: config.iconSizeMm,
      iconXMm: 0,
      lineXMm: 0,
      lineTopMm: 0,
      lineBottomMm: 0,
      labelXMm: 0,
      labelWidthMm: 0,
      labelFontSizePt: config.baseTitlePt,
      timeFontSizePt: config.baseTimePt,
      labelTrackingEm: config.titleTrackingEm,
      labelFontFamily: titlePreset.font_family,
      labelFontWeight: titlePreset.font_weight,
      timeFontFamily: timePreset.font_family,
      timeFontWeight: timePreset.font_weight,
      accentHex,
      textColorHex: '#1a1a1a',
      lineColorHex: 'rgba(0,0,0,0.25)',
      scaled: false,
      visible: false,
    };
  }

  const safeWidth = opts.panelSafeRightMm - opts.panelSafeLeftMm;
  const safeHeight = opts.panelSafeBottomMm - opts.panelSafeTopMm;

  // ── Horizontal layout ─────────────────────────────────────────────────
  // Icon on left side, labels to the right
  const iconXMm = round2(opts.panelSafeLeftMm + 1); // 1mm padding from safe edge
  const iconCentreXMm = round2(iconXMm + config.iconSizeMm / 2);
  const lineXMm = round2(iconCentreXMm + config.layout.lineXOffsetMm);
  const labelXMm = round2(iconXMm + config.iconSizeMm + config.layout.iconLabelGapMm);
  const labelWidthMm = round2(opts.panelSafeRightMm - labelXMm);

  // ── Font sizes — scale down if too many events ────────────────────────
  let titlePt = config.baseTitlePt;
  let timePt = config.baseTimePt;

  // ── Vertical spacing — adaptive based on event count ──────────────────
  // Compute single event height: icon height + label/time stacked beside it
  const titleHeightMm = estimateFieldHeightMm(titlePt, config.lineHeight, 1);
  const timeHeightMm = estimateFieldHeightMm(timePt, config.lineHeight, 1);
  const singleEventHeightMm = Math.max(
    config.iconSizeMm,
    titleHeightMm + timeHeightMm + 0.5, // 0.5mm gap between title and time
  );

  // Calculate gap to fit all events in safe zone
  const totalEventHeight = singleEventHeightMm * events.length;
  const availableGap = safeHeight - totalEventHeight;
  let eventGapMm = round2(
    Math.min(config.layout.baseEventGapMm, availableGap / Math.max(1, events.length - 1)),
  );
  eventGapMm = Math.max(eventGapMm, config.layout.minEventGapMm);

  // If still doesn't fit, scale fonts down
  const totalBlockHeight = round2(
    singleEventHeightMm * events.length + eventGapMm * (events.length - 1),
  );

  let scaled = false;
  let finalBlockHeight = totalBlockHeight;

  if (totalBlockHeight > safeHeight) {
    // Scale everything to fit
    const scaleFactor = safeHeight / totalBlockHeight;
    titlePt = round2(Math.max(titlePt * scaleFactor, config.titleFloorPt));
    timePt = round2(Math.max(timePt * scaleFactor, config.timeFloorPt));
    eventGapMm = round2(eventGapMm * scaleFactor);
    eventGapMm = Math.max(eventGapMm, config.layout.minEventGapMm);
    scaled = true;

    // Recompute
    const newTitleH = estimateFieldHeightMm(titlePt, config.lineHeight, 1);
    const newTimeH = estimateFieldHeightMm(timePt, config.lineHeight, 1);
    const newEventH = Math.max(config.iconSizeMm, newTitleH + newTimeH + 0.5);
    finalBlockHeight = round2(newEventH * events.length + eventGapMm * (events.length - 1));
  }

  // ── Vertical centering ────────────────────────────────────────────────
  const verticalOffset = round2(Math.max(0, (safeHeight - finalBlockHeight) / 2));
  const startYMm = round2(opts.panelSafeTopMm + verticalOffset);

  // ── Build items ───────────────────────────────────────────────────────
  const finalTitleH = estimateFieldHeightMm(titlePt, config.lineHeight, 1);
  const finalTimeH = estimateFieldHeightMm(timePt, config.lineHeight, 1);
  const finalEventH = Math.max(config.iconSizeMm, finalTitleH + finalTimeH + 0.5);

  const items: ResolvedVerticalTimelineItem[] = events.map((event, i) => {
    const centerYMm = round2(startYMm + i * (finalEventH + eventGapMm) + finalEventH / 2);
    const iconUrl = event.icon.startsWith('http') || event.icon.startsWith('/')
      ? event.icon
      : event.icon ? `/icons/${event.icon}.png` : '';
    return {
      index: i,
      label: event.title,
      time: event.time,
      icon: iconUrl,
      centerYMm,
      centerXMm: iconCentreXMm,
    };
  });

  // ── Vertical line ─────────────────────────────────────────────────────
  const firstCenterY = items[0].centerYMm;
  const lastCenterY = items[items.length - 1].centerYMm;
  const lineTopMm = round2(firstCenterY - config.layout.endCapExtendMm);
  const lineBottomMm = round2(lastCenterY + config.layout.endCapExtendMm);

  return {
    items,
    iconSizeMm: config.iconSizeMm,
    iconXMm,
    lineXMm,
    lineTopMm,
    lineBottomMm,
    labelXMm,
    labelWidthMm,
    labelFontSizePt: titlePt,
    timeFontSizePt: timePt,
    labelTrackingEm: config.titleTrackingEm,
    labelFontFamily: titlePreset.font_family,
    labelFontWeight: titlePreset.font_weight,
    timeFontFamily: timePreset.font_family,
    timeFontWeight: timePreset.font_weight,
    accentHex,
    textColorHex: '#1a1a1a',
    lineColorHex: 'rgba(0,0,0,0.25)',
    scaled,
    visible: true,
  };
}

// =============================================================================
// CONTENT DETECTION
// =============================================================================

/**
 * Check if CustomerFieldValues contains gatefold-specific content.
 */
export function hasGatefoldContent(values: CustomerFieldValues): boolean {
  return (
    typeof values['timeline_title_0'] === 'string' ||
    typeof values['guest_info_header_0'] === 'string'
  );
}

// =============================================================================
// PANEL UTILITIES
// =============================================================================

/**
 * Find the panel that owns a field based on its section key.
 */
export function getGatefoldPanelForField(section: string): GatefoldPanelDefinition | null {
  return GATEFOLD_PANEL_MAP[section] ?? null;
}

/**
 * Find the panel that owns an asset slot based on slot_key prefix.
 */
export function getGatefoldPanelForAsset(slotKey: string): GatefoldPanelDefinition | null {
  const match = slotKey.match(/^(inside_(?:left|centre|right))_/);
  if (!match) return null;
  return GATEFOLD_PANEL_MAP[match[1]] ?? null;
}
