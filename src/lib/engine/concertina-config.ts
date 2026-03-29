/**
 * TC3 — Concertina Invitation Configuration
 *
 * Code-defined config for the 4-panel concertina invitation (148×420mm).
 * Data structures, parsing utilities, validation helpers, and the
 * pure resolveTimelineLayout function.
 *
 * Phase 2 scope: NO resolver integration, NO React, NO existing file changes.
 * Only data structures + pure logic + deterministic rules.
 */

import type { CustomerFieldValues } from '../types/schema';

// =============================================================================
// CONSTANTS
// =============================================================================

/** 1pt = 0.3528mm (used by auto-fit engine) */
const PT_TO_MM = 0.3528;

/** Safety margin from fold lines in mm */
const FOLD_SAFETY_MARGIN_MM = 5;

/** Panel height in mm (420mm / 4 panels) */
const PANEL_HEIGHT_MM = 105;

/** Round to 2 decimal places — eliminates floating-point drift across events */
function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

// =============================================================================
// PANEL DEFINITIONS
// =============================================================================

export interface PanelDefinition {
  /** Unique panel key, matches section in LayoutTemplateField */
  key: string;
  /** Absolute y start in mm on the 420mm artboard */
  y_start_mm: number;
  /** Absolute y end in mm on the 420mm artboard */
  y_end_mm: number;
  /** Safe zone top edge in absolute mm (respects fold margins) */
  safe_top_mm: number;
  /** Safe zone bottom edge in absolute mm (respects fold margins) */
  safe_bottom_mm: number;
  /** Semantic role for this panel */
  content_role: 'cover' | 'wording' | 'timeline_info' | 'rsvp';
}

/**
 * The 4 panels of a concertina invitation.
 *
 * Panel 1 (  0–105mm) — Cover: names, date, venue
 * Panel 2 (105–210mm) — Invitation wording
 * Panel 3 (210–315mm) — Timeline + guest info
 * Panel 4 (315–420mm) — RSVP
 *
 * Top fold margin: 5mm from panel top (except Panel 1 top = artboard edge, no fold)
 * Bottom fold margin: 5mm from panel bottom (except Panel 4 bottom = artboard edge, no fold)
 */
export const PANELS: readonly PanelDefinition[] = [
  {
    key: 'panel_1',
    y_start_mm: 0,
    y_end_mm: PANEL_HEIGHT_MM,
    safe_top_mm: 0 + FOLD_SAFETY_MARGIN_MM,          // 5mm from artboard top
    safe_bottom_mm: PANEL_HEIGHT_MM - FOLD_SAFETY_MARGIN_MM, // 100mm
    content_role: 'cover',
  },
  {
    key: 'panel_2',
    y_start_mm: PANEL_HEIGHT_MM,
    y_end_mm: PANEL_HEIGHT_MM * 2,
    safe_top_mm: PANEL_HEIGHT_MM + FOLD_SAFETY_MARGIN_MM,     // 110mm
    safe_bottom_mm: PANEL_HEIGHT_MM * 2 - FOLD_SAFETY_MARGIN_MM, // 205mm
    content_role: 'wording',
  },
  {
    key: 'panel_3',
    y_start_mm: PANEL_HEIGHT_MM * 2,
    y_end_mm: PANEL_HEIGHT_MM * 3,
    safe_top_mm: PANEL_HEIGHT_MM * 2 + FOLD_SAFETY_MARGIN_MM,     // 215mm
    safe_bottom_mm: PANEL_HEIGHT_MM * 3 - FOLD_SAFETY_MARGIN_MM, // 310mm
    content_role: 'timeline_info',
  },
  {
    key: 'panel_4',
    y_start_mm: PANEL_HEIGHT_MM * 3,
    y_end_mm: PANEL_HEIGHT_MM * 4,
    safe_top_mm: PANEL_HEIGHT_MM * 3 + FOLD_SAFETY_MARGIN_MM,     // 320mm
    safe_bottom_mm: PANEL_HEIGHT_MM * 4 - FOLD_SAFETY_MARGIN_MM, // 415mm
    content_role: 'rsvp',
  },
] as const;

/** Precomputed O(1) lookup map — avoids .find() in resolver loops */
export const PANEL_MAP: Record<string, PanelDefinition> = Object.fromEntries(
  PANELS.map((p) => [p.key, p]),
);

// =============================================================================
// TIMELINE CONFIG
// =============================================================================

export interface TimelineTypographyRef {
  /** Typography preset name for event titles (name-based lookup for DB compatibility) */
  titlePresetName: string;
  /** Typography preset name for event times */
  timePresetName: string;
}

export interface TimelineConfig {
  /** Minimum number of events */
  minEvents: number;
  /** Maximum number of events */
  maxEvents: number;
  /** Icon size in mm (square) — FIXED, never scales */
  iconSizeMm: number;
  /** Base title font size in pt */
  baseTitlePt: number;
  /** Base time font size in pt */
  baseTimePt: number;
  /** Title font floor in pt — below this, uppercase Montserrat is illegible in print */
  titleFloorPt: number;
  /** Time font floor in pt */
  timeFloorPt: number;
  /** Base title tracking in em */
  baseTitleTrackingEm: number;
  /** Reduced tracking in em — used when text still overflows at floor pt */
  reducedTrackingEm: number;
  /** Time tracking in em — always this value */
  timeTrackingEm: number;
  /** Line height ratio for title and time */
  lineHeight: number;
  /** Safety buffer multiplier on estimated char widths (+10%) */
  widthBufferMultiplier: number;
  /** Maximum characters per title — soft limit, engine handles overflow gracefully */
  maxTitleChars: number;
  /** Maximum characters for time text */
  maxTimeChars: number;
  /** Typography preset references */
  typography: TimelineTypographyRef;
  /** Horizontal layout */
  horizontalLayout: {
    /** Left margin in mm */
    leftMarginMm: number;
    /** Right margin in mm */
    rightMarginMm: number;
    /** Cell internal padding each side in mm */
    cellPaddingMm: number;
  };
  /** Vertical layout (offsets from panel 3 safe zone top) */
  verticalLayout: {
    /** Timeline block top offset from panel safe zone top in mm */
    topOffsetMm: number;
    /** Gap between icon bottom and title top in mm */
    iconTitleGapMm: number;
    /** Gap between title bottom and time top in mm */
    titleTimeGapMm: number;
  };
  /** Outlier protection — prevents one long title from shrinking entire row */
  softCap: {
    /** Target font size in pt — outliers truncated to allow this size */
    targetPt: number;
    /** Minimum char difference between longest and second-longest to trigger */
    minCharDifference: number;
  };
  /** Divider between timeline and guest info */
  divider: {
    /** Width as fraction of card width (0.4 = 40%) */
    widthFraction: number;
    /** Height in mm */
    heightMm: number;
    /** Opacity (0–1) */
    opacity: number;
    /** Gap above divider from timeline bottom in mm */
    gapAboveMm: number;
    /** Z-index for rendering order */
    zIndex: number;
  };
}

export const TIMELINE_CONFIG: TimelineConfig = {
  minEvents: 3,
  maxEvents: 8,
  iconSizeMm: 6,
  baseTitlePt: 7.5,
  baseTimePt: 6.5,
  titleFloorPt: 5.5,
  timeFloorPt: 4.5,
  baseTitleTrackingEm: 0.08,
  reducedTrackingEm: 0.05,
  timeTrackingEm: 0.04,
  lineHeight: 1.3,
  widthBufferMultiplier: 1.10,
  maxTitleChars: 20,
  maxTimeChars: 12,
  typography: {
    titlePresetName: 'Concertina Timeline Title',
    timePresetName: 'Concertina Timeline Time',
  },
  horizontalLayout: {
    leftMarginMm: 10,
    rightMarginMm: 10,
    cellPaddingMm: 2,
  },
  verticalLayout: {
    topOffsetMm: -5,
    iconTitleGapMm: 1.8,
    titleTimeGapMm: 0.8,
  },
  softCap: {
    targetPt: 6.0,
    minCharDifference: 3,
  },
  divider: {
    widthFraction: 0.338,
    heightMm: 0.2,
    opacity: 0.06,
    gapAboveMm: 9,
    zIndex: 1,
  },
};

// =============================================================================
// RSVP CONFIG
// =============================================================================

export type RsvpMode = 'postcard' | 'online';

export interface RsvpTypographyRefs {
  /** Label above QR / general RSVP body text */
  bodyPresetName: string;
  /** Tick-box option labels (postcard mode) */
  tickPresetName: string;
  /** Return address text (postcard mode) */
  returnAddressPresetName: string;
}

export interface RsvpPostcardLayout {
  /** Max tick-box options */
  maxOptions: number;
  /** Tick-box option left edge x in mm */
  option_x_mm: number;
  /** Tick-box option width in mm */
  option_width_mm: number;
  /** Vertical gap between options in mm */
  option_gap_mm: number;
  /** First option y offset from panel safe zone top in mm */
  options_top_offset_mm: number;
  /** Name line y offset from last option in mm */
  name_line_gap_mm: number;
  /** Return address width in mm (centred) */
  return_address_width_mm: number;
  /** Return address bottom offset from panel safe zone bottom in mm */
  return_address_bottom_offset_mm: number;
  /** Stamp marker position (top-right inside safe zone) */
  stamp: {
    x_mm: number;
    y_mm_offset: number;
    width_mm: number;
    height_mm: number;
  };
  /** Perforation line at panel top boundary */
  perforation: {
    height_mm: number;
  };
}

export interface RsvpConfig {
  /** Available RSVP modes */
  modes: readonly RsvpMode[];
  /** Default mode if none selected */
  defaultMode: RsvpMode;
  /** Typography preset references */
  typography: RsvpTypographyRefs;
  /** Postcard-specific config */
  postcard: RsvpPostcardLayout;
  /** Online-specific config — reuses QR generation from reverse-config */
  online: {
    /** QR code size in mm (square) */
    qrSizeMm: number;
    /** Gap between QR and RSVP text above in mm */
    qrGapAboveMm: number;
    /**
     * QR placement relative to panel safe zone.
     * y = safe_bottom - bottom_offset_mm - qrSizeMm
     * x = centred within panel width
     * Mirrors reverse-side QR placement behaviour.
     */
    placement: {
      align: 'center';
      bottom_offset_mm: number;
    };
    /** Label width in mm (centred above QR) */
    label_width_mm: number;
  };
}

export const RSVP_CONFIG: RsvpConfig = {
  modes: ['postcard', 'online'] as const,
  defaultMode: 'postcard',
  typography: {
    bodyPresetName: 'Concertina RSVP Body',
    tickPresetName: 'Concertina RSVP Tick Label',
    returnAddressPresetName: 'Concertina Return Address',
  },
  postcard: {
    maxOptions: 4,
    option_x_mm: 30,           // left-aligned with margin
    option_width_mm: 88,       // ~60% of 148mm
    option_gap_mm: 4,
    options_top_offset_mm: 15, // below RSVP heading (DB field at y=330)
    name_line_gap_mm: 6,
    return_address_width_mm: 100,
    return_address_bottom_offset_mm: 5,
    stamp: {
      x_mm: 113,              // top-right: 10 (left margin) + 128 (safe width) - 25 (stamp) = 113
      y_mm_offset: 5,         // 5mm from panel safe zone top
      width_mm: 25,
      height_mm: 25,
    },
    perforation: {
      height_mm: 0.5,
    },
  },
  online: {
    qrSizeMm: 18,
    qrGapAboveMm: 4,
    placement: {
      align: 'center' as const,
      bottom_offset_mm: 3,
    },
    label_width_mm: 100,
  },
};

// =============================================================================
// ICON MANIFEST
// =============================================================================

export interface TimelineIcon {
  /** Unique icon key used in CustomerFieldValues */
  key: string;
  /** Display label for UI */
  label: string;
  /** Category for grouping in picker */
  category: string;
}

/**
 * Icon manifest — shape only. Actual SVG/image loading deferred to renderer.
 * Icons are referenced by key in CustomerFieldValues as `timeline_icon_N`.
 */
export const TIMELINE_ICONS: readonly TimelineIcon[] = [
  { key: 'church', label: 'Church', category: 'ceremony' },
  { key: 'rings', label: 'Rings', category: 'ceremony' },
  { key: 'champagne', label: 'Champagne', category: 'drinks' },
  { key: 'cocktail', label: 'Cocktail', category: 'drinks' },
  { key: 'dinner', label: 'Dinner', category: 'food' },
  { key: 'cake', label: 'Cake', category: 'food' },
  { key: 'music', label: 'Music', category: 'entertainment' },
  { key: 'dancing', label: 'Dancing', category: 'entertainment' },
  { key: 'camera', label: 'Camera', category: 'other' },
  { key: 'car', label: 'Car', category: 'other' },
  { key: 'fireworks', label: 'Fireworks', category: 'other' },
  { key: 'sparkler', label: 'Sparkler', category: 'other' },
] as const;

// =============================================================================
// TIMELINE PARSING — flat indexed keys → structured events
// =============================================================================

export interface TimelineEvent {
  title: string;
  time: string;
  icon: string;
}

/**
 * Sanitise a timeline title: strip line breaks, truncate to maxTitleChars.
 * Single-line only — wrapping is never allowed.
 */
function sanitiseTitle(raw: string): string {
  const singleLine = raw.replace(/[\r\n]+/g, ' ').trim();
  if (singleLine.length > TIMELINE_CONFIG.maxTitleChars) {
    return singleLine.slice(0, TIMELINE_CONFIG.maxTitleChars);
  }
  return singleLine;
}

/**
 * Parse timeline events from flat CustomerFieldValues.
 * Keys: timeline_title_N, timeline_time_N, timeline_icon_N.
 * Only returns COMPLETE events (title + time both non-empty).
 * Hard-capped at config.maxEvents (8) — ignores keys beyond limit.
 */
export function parseTimelineEvents(values: CustomerFieldValues): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  for (let i = 0; i < TIMELINE_CONFIG.maxEvents; i++) {
    const title = values[`timeline_title_${i}`];
    const time = values[`timeline_time_${i}`];
    const icon = values[`timeline_icon_${i}`];
    if (typeof title !== 'string' && typeof time !== 'string') break;
    const t = typeof title === 'string' ? sanitiseTitle(title) : '';
    const tm = typeof time === 'string' ? time.trim() : '';
    if (t && tm) {
      events.push({
        title: t,
        time: tm,
        icon: typeof icon === 'string' ? icon.trim() : '',
      });
    }
  }
  return events;
}

/**
 * Parse timeline events including incomplete ones (for UI state).
 * Returns all events that have at least one key present, preserving
 * empty strings so the UI can show validation errors.
 * Hard-capped at config.maxEvents (8).
 */
export function parseTimelineEventsRaw(values: CustomerFieldValues): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  for (let i = 0; i < TIMELINE_CONFIG.maxEvents; i++) {
    const title = values[`timeline_title_${i}`];
    const time = values[`timeline_time_${i}`];
    const icon = values[`timeline_icon_${i}`];
    if (typeof title !== 'string' && typeof time !== 'string' && typeof icon !== 'string') break;
    events.push({
      title: typeof title === 'string' ? sanitiseTitle(title) : '',
      time: typeof time === 'string' ? time : '',
      icon: typeof icon === 'string' ? icon : '',
    });
  }
  return events;
}

/**
 * Serialise timeline events to flat CustomerFieldValues.
 */
export function timelineEventsToValues(events: TimelineEvent[]): CustomerFieldValues {
  const values: CustomerFieldValues = {};
  events.forEach((event, i) => {
    values[`timeline_title_${i}`] = event.title;
    values[`timeline_time_${i}`] = event.time;
    values[`timeline_icon_${i}`] = event.icon;
  });
  return values;
}

// =============================================================================
// RSVP PARSING — flat keys → structured state
// =============================================================================

export interface RsvpState {
  mode: RsvpMode;
  /** Online mode: RSVP URL */
  url: string;
  /** Postcard mode: tick-box option labels */
  options: string[];
  /** Postcard mode: return address */
  returnAddress: string;
}

/**
 * Parse RSVP state from flat CustomerFieldValues.
 * Keys: rsvp_mode, rsvp_url, rsvp_option_N, rsvp_return_address.
 */
export function parseRsvpState(values: CustomerFieldValues): RsvpState {
  const rawMode = values['rsvp_mode'];
  const mode: RsvpMode = rawMode === 'online' ? 'online' : 'postcard';

  const rawUrl = values['rsvp_url'];
  const url = typeof rawUrl === 'string' ? rawUrl.trim() : '';

  const options: string[] = [];
  for (let i = 0; i < RSVP_CONFIG.postcard.maxOptions; i++) {
    const opt = values[`rsvp_option_${i}`];
    if (typeof opt !== 'string') break;
    options.push(opt.trim());
  }

  const rawAddr = values['rsvp_return_address'];
  const returnAddress = typeof rawAddr === 'string' ? rawAddr.trim() : '';

  return { mode, url, options, returnAddress };
}

/**
 * Serialise RSVP state to flat CustomerFieldValues.
 */
export function rsvpStateToValues(state: RsvpState): CustomerFieldValues {
  const values: CustomerFieldValues = {};
  values['rsvp_mode'] = state.mode;
  if (state.mode === 'online' && state.url) {
    values['rsvp_url'] = state.url;
  }
  state.options.forEach((opt, i) => {
    values[`rsvp_option_${i}`] = opt;
  });
  if (state.returnAddress) {
    values['rsvp_return_address'] = state.returnAddress;
  }
  return values;
}

// =============================================================================
// VALIDATION UTILITIES
// =============================================================================

/**
 * Estimate a field's rendered height in mm.
 *
 * Formula: font_size_pt × PT_TO_MM × line_height_ratio × line_count × 1.1
 * The 1.1 factor adds 10% padding for descenders and letter spacing variance.
 */
export function estimateFieldHeightMm(
  fontSizePt: number,
  lineHeightRatio: number,
  lineCount: number,
): number {
  return fontSizePt * PT_TO_MM * lineHeightRatio * lineCount * 1.1;
}

/**
 * Find the panel that owns a field based on its section key.
 * O(1) lookup via precomputed PANEL_MAP.
 * Returns null if section doesn't match any panel.
 */
export function getPanelForField(section: string): PanelDefinition | null {
  return PANEL_MAP[section] ?? null;
}

/**
 * Find the panel that owns an asset slot based on slot_key prefix.
 * slot_key prefix /^(panel_\d)_/ is authoritative.
 * O(1) lookup via precomputed PANEL_MAP.
 * Returns null if slot_key has no panel prefix (= full-artboard asset).
 */
export function getPanelForAsset(slotKey: string): PanelDefinition | null {
  const match = slotKey.match(/^(panel_\d)_/);
  if (!match) return null;
  return PANEL_MAP[match[1]] ?? null;
}

export interface ClampViolation {
  field_key: string;
  panel_key: string;
  original_y_mm: number;
  clamped_y_mm: number;
  reason: 'above_safe_zone' | 'below_safe_zone';
}

/**
 * Validate and clamp a field's y_position_mm to its panel's safe zone.
 *
 * Option C strategy: clamp in production, collect violations for
 * publish-time validation tooling.
 *
 * @param fieldKey   Field key for error reporting
 * @param yMm       Absolute y position in mm
 * @param fieldHeightMm  Estimated rendered height in mm
 * @param panel     Panel definition
 * @returns Object with clamped y and optional violation
 */
export function validateAndClampField(
  fieldKey: string,
  yMm: number,
  fieldHeightMm: number,
  panel: PanelDefinition,
): { y_mm: number; violation: ClampViolation | null } {
  const fieldBottomMm = yMm + fieldHeightMm;

  // Field top is above safe zone
  if (yMm < panel.safe_top_mm) {
    return {
      y_mm: panel.safe_top_mm,
      violation: {
        field_key: fieldKey,
        panel_key: panel.key,
        original_y_mm: yMm,
        clamped_y_mm: panel.safe_top_mm,
        reason: 'above_safe_zone',
      },
    };
  }

  // Field bottom extends below safe zone
  if (fieldBottomMm > panel.safe_bottom_mm) {
    const clampedY = panel.safe_bottom_mm - fieldHeightMm;
    // If field is taller than safe zone, pin to safe zone top
    const finalY = Math.max(clampedY, panel.safe_top_mm);
    return {
      y_mm: finalY,
      violation: {
        field_key: fieldKey,
        panel_key: panel.key,
        original_y_mm: yMm,
        clamped_y_mm: finalY,
        reason: 'below_safe_zone',
      },
    };
  }

  return { y_mm: yMm, violation: null };
}

// =============================================================================
// RESOLVE TIMELINE LAYOUT — horizontal distribution, pure function
// =============================================================================

/** Base char width factor: 0.55 base + 0.12 uppercase = 0.67 (tracking added dynamically) */
const BASE_CHAR_FACTOR = 0.55;
const UPPERCASE_BUMP = 0.12;

/** Estimate character width in mm for a given font size and tracking */
function charWidthMm(fontPt: number, trackingEm: number, buffer: number): number {
  const charFactor = BASE_CHAR_FACTOR + UPPERCASE_BUMP + trackingEm;
  return fontPt * PT_TO_MM * charFactor * buffer;
}

export interface TimelineLayoutItem {
  index: number;
  /** Icon position (absolute mm on 420mm artboard) */
  icon_x_mm: number;
  icon_y_mm: number;
  icon_size_mm: number;
  /** Title position and sizing */
  title_x_mm: number;
  title_y_mm: number;
  title_width_mm: number;
  title_font_size_pt: number;
  /** Time position and sizing */
  time_x_mm: number;
  time_y_mm: number;
  time_width_mm: number;
  time_font_size_pt: number;
  /** Tracking in em — may be reduced from base for tight layouts */
  tracking_em: number;
  /** Event data */
  icon: string;
  title: string;
  time: string;
  scale: number;
}

export interface TimelineLayoutResult {
  items: TimelineLayoutItem[];
  /** Total height consumed by the timeline block in mm */
  totalHeightMm: number;
  /** Whether font scaling was applied */
  scaled: boolean;
  /** The global font scale factor (1.0 = no scaling) */
  scaleFactor: number;
  /** Whether any titles were truncated */
  truncated: boolean;
  /** Divider y position (absolute mm) */
  dividerYMm: number;
}

/**
 * Compute horizontal timeline layout for Panel 3.
 *
 * Text fit priority: A. scale font → B. reduce tracking → C. truncate.
 * All events use the same font size (global scaling from longest title).
 * Outlier protection: if one long title would shrink everything below 6pt,
 * that title is truncated instead.
 *
 * Pure function — no side effects, no DOM, no async.
 */
export function resolveTimelineLayout(
  events: TimelineEvent[],
  config: TimelineConfig = TIMELINE_CONFIG,
): TimelineLayoutResult {
  const emptyResult: TimelineLayoutResult = {
    items: [], totalHeightMm: 0, scaled: false, scaleFactor: 1.0,
    truncated: false, dividerYMm: 0,
  };
  if (events.length === 0) return emptyResult;

  const panel3 = PANELS[2];
  const cardWidthMm = 148; // concertina card width

  // ── Horizontal cell distribution ──────────────────────────────────────
  const hl = config.horizontalLayout;
  const availableWidthMm = cardWidthMm - hl.leftMarginMm - hl.rightMarginMm;
  const cellWidthMm = round2(availableWidthMm / events.length);
  const textAreaMm = round2(cellWidthMm - hl.cellPaddingMm * 2);

  // ── Vertical positions (fixed, top-anchored) ─────────────────────────
  const vl = config.verticalLayout;
  const iconYMm = round2(panel3.safe_top_mm + vl.topOffsetMm + 0.5); // optical nudge

  // ── Text fit: A → B → C ──────────────────────────────────────────────
  // Work with mutable copies of titles for potential truncation
  const titles = events.map((e) => e.title);
  let trackingEm = config.baseTitleTrackingEm;
  let truncated = false;

  // Sort title lengths descending for outlier detection
  const sortedLengths = titles.map((t) => t.length).sort((a, b) => b - a);
  const longestLen = sortedLengths[0];
  const secondLongestLen = sortedLengths.length > 1 ? sortedLengths[1] : longestLen;

  // A. Global scaling from longest title
  const cwBase = charWidthMm(config.baseTitlePt, trackingEm, config.widthBufferMultiplier);
  const requiredWidthMm = longestLen * cwBase;
  let scaleFactor = requiredWidthMm > textAreaMm
    ? textAreaMm / requiredWidthMm
    : 1.0;
  let globalTitlePt = round2(Math.max(config.baseTitlePt * scaleFactor, config.titleFloorPt));

  // Outlier protection: if globalPt < softCap.targetPt, check if truncating outlier helps
  if (globalTitlePt < config.softCap.targetPt) {
    const cwAtTarget = charWidthMm(config.softCap.targetPt, trackingEm, config.widthBufferMultiplier);
    const secondRequiredMm = secondLongestLen * cwBase;
    const secondScaleFactor = secondRequiredMm > textAreaMm
      ? textAreaMm / secondRequiredMm
      : 1.0;
    const secondPt = round2(Math.max(config.baseTitlePt * secondScaleFactor, config.titleFloorPt));

    if (
      secondPt >= config.softCap.targetPt &&
      longestLen - secondLongestLen >= config.softCap.minCharDifference
    ) {
      // Truncate outlier titles to fit at softCap.targetPt
      const maxCharsAtTarget = Math.floor(textAreaMm / cwAtTarget);
      for (let i = 0; i < titles.length; i++) {
        if (titles[i].length > maxCharsAtTarget) {
          titles[i] = titles[i].slice(0, maxCharsAtTarget).trim();
          truncated = true;
        }
      }
      // Recalculate globalPt from new longest
      const newLongest = Math.max(...titles.map((t) => t.length));
      const newRequired = newLongest * cwBase;
      scaleFactor = newRequired > textAreaMm ? textAreaMm / newRequired : 1.0;
      globalTitlePt = round2(Math.max(config.baseTitlePt * scaleFactor, config.titleFloorPt));
    }
  }

  // B. Tracking reduction — if at floor and still overflowing
  if (globalTitlePt === config.titleFloorPt) {
    const cwAtFloor = charWidthMm(config.titleFloorPt, trackingEm, config.widthBufferMultiplier);
    const longestNow = Math.max(...titles.map((t) => t.length));
    if (longestNow * cwAtFloor > textAreaMm) {
      trackingEm = config.reducedTrackingEm;
    }
  }

  // C. Truncation — last resort at floor pt + reduced tracking
  const cwFinal = charWidthMm(
    globalTitlePt === config.titleFloorPt ? config.titleFloorPt : globalTitlePt,
    trackingEm,
    config.widthBufferMultiplier,
  );
  const maxChars = Math.floor(textAreaMm / cwFinal);
  for (let i = 0; i < titles.length; i++) {
    if (titles[i].length > maxChars) {
      titles[i] = titles[i].slice(0, maxChars).trim();
      truncated = true;
    }
  }

  // ── Time font scaling (proportional to title) ────────────────────────
  const globalTimePt = round2(
    Math.max(config.baseTimePt * (globalTitlePt / config.baseTitlePt), config.timeFloorPt),
  );

  // ── Compute vertical block height ────────────────────────────────────
  const titleHeightMm = estimateFieldHeightMm(globalTitlePt, config.lineHeight, 1);
  const timeHeightMm = estimateFieldHeightMm(globalTimePt, config.lineHeight, 1);
  const blockHeightMm = round2(
    config.iconSizeMm + vl.iconTitleGapMm + titleHeightMm + vl.titleTimeGapMm + timeHeightMm,
  );

  const titleYMm = round2(iconYMm + config.iconSizeMm + vl.iconTitleGapMm);
  const timeYMm = round2(titleYMm + titleHeightMm + vl.titleTimeGapMm);

  // ── Divider position ─────────────────────────────────────────────────
  const timelineBottomMm = round2(iconYMm + blockHeightMm);
  const dividerYMm = round2(timelineBottomMm + config.divider.gapAboveMm);

  // ── Build items ──────────────────────────────────────────────────────
  const scaled = globalTitlePt < config.baseTitlePt;
  const finalScaleFactor = round2(globalTitlePt / config.baseTitlePt);

  const items: TimelineLayoutItem[] = events.map((event, i) => {
    const cellStartX = round2(hl.leftMarginMm + i * cellWidthMm);
    const cellCenterX = round2(cellStartX + cellWidthMm / 2);

    return {
      index: i,
      icon_x_mm: round2(cellCenterX - config.iconSizeMm / 2),
      icon_y_mm: iconYMm,
      icon_size_mm: config.iconSizeMm,
      title_x_mm: round2(cellStartX + hl.cellPaddingMm),
      title_y_mm: titleYMm,
      title_width_mm: textAreaMm,
      title_font_size_pt: globalTitlePt,
      time_x_mm: round2(cellStartX + hl.cellPaddingMm),
      time_y_mm: timeYMm,
      time_width_mm: textAreaMm,
      time_font_size_pt: globalTimePt,
      tracking_em: trackingEm,
      icon: event.icon,
      title: titles[i],
      time: event.time,
      scale: finalScaleFactor,
    };
  });

  return {
    items,
    totalHeightMm: blockHeightMm,
    scaled,
    scaleFactor: finalScaleFactor,
    truncated,
    dividerYMm,
  };
}

// =============================================================================
// CONTENT DETECTION
// =============================================================================

/**
 * Check if CustomerFieldValues contains any concertina-specific content
 * beyond the standard DB fields. Detects timeline events and RSVP state.
 */
export function hasConcertinaContent(values: CustomerFieldValues): boolean {
  return (
    typeof values['timeline_title_0'] === 'string' ||
    typeof values['rsvp_mode'] === 'string'
  );
}
