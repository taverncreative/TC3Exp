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

import type { CustomerFieldValues, ResolvedTimelineBlock, ResolvedTimelineItem, TypographyPresetSnapshot } from '../types/schema';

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
    /** Length of vertical connector line from icon bottom to dot center in mm */
    connectorLengthMm: number;
    /** Radius of accent dots on the horizontal line in mm */
    dotRadiusMm: number;
    /** Thickness of horizontal timeline line in mm */
    lineThicknessMm: number;
    /** Gap from horizontal line to label text in mm */
    lineToLabelGapMm: number;
    /** How far the horizontal line extends past the outer dots in mm */
    endCapExtendMm: number;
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
  maxEvents: 9,
  iconSizeMm: 6,
  baseTitlePt: 6.5,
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
    connectorLengthMm: 2,
    dotRadiusMm: 1.2,
    lineThicknessMm: 0.3,
    lineToLabelGapMm: 2,
    endCapExtendMm: 3,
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
  /** RSVP heading (accent coloured) */
  titlePresetName: string;
  /** Label above QR / general RSVP body text */
  bodyPresetName: string;
  /** Tick-box option labels (postcard mode) */
  tickPresetName: string;
  /** Return address text (postcard mode) */
  returnAddressPresetName: string;
}

export interface RsvpPostcardLayout {
  /** Vertical divider x position (centre of card) */
  divider_x_mm: number;
  /** Left content area x start */
  left_area_x_mm: number;
  /** Left content area width */
  left_area_width_mm: number;
  /** Right content area x start */
  right_area_x_mm: number;
  /** Right content area width */
  right_area_width_mm: number;
  /** Gap between stacked elements in mm */
  content_gap_mm: number;
  /** Name line width (underline) */
  name_line_width_mm: number;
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
    /** Gap between stacked elements in mm */
    content_gap_mm: number;
    /** Content width in mm (centred) */
    content_width_mm: number;
  };
}

export const RSVP_CONFIG: RsvpConfig = {
  modes: ['online', 'postcard'] as const,
  defaultMode: 'online',
  typography: {
    titlePresetName: 'Concertina RSVP Heading',
    bodyPresetName: 'Concertina RSVP Body',
    tickPresetName: 'Concertina RSVP Tick Label',
    returnAddressPresetName: 'Concertina Return Address',
  },
  postcard: {
    divider_x_mm: 82,          // shifted right — gives left side more room
    left_area_x_mm: 10,        // left safe margin
    left_area_width_mm: 66,    // 82 - 10 - 6 (gap from divider)
    right_area_x_mm: 88,       // 82 + 6 (gap from divider)
    right_area_width_mm: 50,   // 138 - 88
    content_gap_mm: 3.5,
    name_line_width_mm: 45,
    stamp: {
      x_mm: 122,               // higher up + further right + smaller
      y_mm_offset: 3,
      width_mm: 18,
      height_mm: 18,
    },
    perforation: {
      height_mm: 0.5,
    },
  },
  online: {
    qrSizeMm: 18,
    content_gap_mm: 4,
    content_width_mm: 100,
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
  // Ceremony
  { key: 'Church-Ceremony', label: 'Church', category: 'ceremony' },
  { key: 'Bell-Ceremony', label: 'Bell', category: 'ceremony' },
  { key: 'Rings-Ceremony', label: 'Rings', category: 'ceremony' },
  { key: 'CeremonyArch-Ceremony', label: 'Ceremony Arch', category: 'ceremony' },
  { key: 'FloralArch-Ceremony', label: 'Floral Arch', category: 'ceremony' },
  { key: 'Vows-Ceremony', label: 'Vows', category: 'ceremony' },
  { key: 'Bible-ReligiousCeremony', label: 'Bible', category: 'ceremony' },
  { key: 'Dove-Ceremony', label: 'Dove', category: 'ceremony' },
  // Drinks
  { key: 'ChampagneToast-Reception', label: 'Champagne', category: 'drinks' },
  { key: 'ChampagneBottle-Reception', label: 'Champagne Bottle', category: 'drinks' },
  { key: 'Cocktail-Bar', label: 'Cocktail', category: 'drinks' },
  { key: 'CocktailGlass-CocktailHour', label: 'Cocktail Glass', category: 'drinks' },
  { key: 'Martini-CocktailHour', label: 'Martini', category: 'drinks' },
  { key: 'BeerBottle-Bar', label: 'Beer', category: 'drinks' },
  { key: 'TropicalDrink-Bar', label: 'Tropical Drink', category: 'drinks' },
  { key: 'CoffeeCup-Brunch', label: 'Coffee', category: 'drinks' },
  // Food
  { key: 'PlaceSetting-Dinner', label: 'Dinner', category: 'food' },
  { key: 'TieredCake-Reception', label: 'Cake', category: 'food' },
  { key: 'WeddingCake-Reception', label: 'Wedding Cake', category: 'food' },
  { key: 'CakeSlice-Reception', label: 'Cake Slice', category: 'food' },
  { key: 'Canape-CocktailHour', label: 'Canapé', category: 'food' },
  { key: 'BuffetDomes-Catering', label: 'Buffet', category: 'food' },
  { key: 'BBQGrill-CasualDining', label: 'BBQ', category: 'food' },
  { key: 'Pizza-LateNightFood', label: 'Pizza', category: 'food' },
  // Entertainment
  { key: 'CoupleDancing-FirstDance', label: 'First Dance', category: 'entertainment' },
  { key: 'Dancing-Party', label: 'Dancing', category: 'entertainment' },
  { key: 'MusicNotes-Entertainment', label: 'Music', category: 'entertainment' },
  { key: 'Guitar-LiveMusic', label: 'Guitar', category: 'entertainment' },
  { key: 'Saxophone-Music', label: 'Saxophone', category: 'entertainment' },
  { key: 'DrumKit-Band', label: 'Drums', category: 'entertainment' },
  { key: 'Microphone-Speeches', label: 'Speeches', category: 'entertainment' },
  { key: 'PartyPopper-Celebration', label: 'Party', category: 'entertainment' },
  { key: 'KaraokeMic-Entertainment', label: 'Karaoke', category: 'entertainment' },
  // Transport & Exit
  { key: 'Car-Transportation', label: 'Car', category: 'other' },
  { key: 'WeddingCar-Exit', label: 'Wedding Car', category: 'other' },
  { key: 'Carriage-Exit', label: 'Carriage', category: 'other' },
  { key: 'Taxi-Transportation', label: 'Taxi', category: 'other' },
  { key: 'Bus-GuestTransport', label: 'Bus', category: 'other' },
  { key: 'Airplane-Honeymoon', label: 'Airplane', category: 'other' },
  // Other
  { key: 'Fireworks-SendOff', label: 'Fireworks', category: 'other' },
  { key: 'Sparklers-SendOff', label: 'Sparklers', category: 'other' },
  { key: 'Camera-Photography', label: 'Camera', category: 'other' },
  { key: 'Heart-Love', label: 'Heart', category: 'other' },
  { key: 'Bouquet-Florals', label: 'Bouquet', category: 'other' },
  { key: 'MoonStars-Evening', label: 'Moon & Stars', category: 'other' },
  { key: 'LocationPin-Venue', label: 'Location', category: 'other' },
  { key: 'GiftBox-Registry', label: 'Gift', category: 'other' },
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
  /** Online mode: show QR code (default true) */
  showQrCode: boolean;
  /** Postcard mode: show "Song request" line */
  showSongRequest: boolean;
  /** Postcard mode: show "Dietary requirements" line */
  showDietaryReqs: boolean;
  /** Postcard mode: return address */
  returnAddress: string;
}

/**
 * Parse RSVP state from flat CustomerFieldValues.
 * Keys: rsvp_mode, rsvp_url, rsvp_show_qr, rsvp_show_song_request,
 *       rsvp_show_dietary_reqs, rsvp_return_address.
 */
export function parseRsvpState(values: CustomerFieldValues): RsvpState {
  const rawMode = values['rsvp_mode'];
  const mode: RsvpMode = rawMode === 'postcard' ? 'postcard' : 'online';

  const rawUrl = values['rsvp_url'];
  const url = typeof rawUrl === 'string' ? rawUrl.trim() : '';

  const showQrCode = values['rsvp_show_qr'] !== 'false'; // default true
  const showSongRequest = values['rsvp_show_song_request'] === 'true';
  const showDietaryReqs = values['rsvp_show_dietary_reqs'] === 'true';

  const rawAddr = values['rsvp_return_address'];
  const returnAddress = typeof rawAddr === 'string' ? rawAddr.trim() : '';

  return { mode, url, showQrCode, showSongRequest, showDietaryReqs, returnAddress };
}

/**
 * Serialise RSVP state to flat CustomerFieldValues.
 */
export function rsvpStateToValues(state: RsvpState): CustomerFieldValues {
  const values: CustomerFieldValues = {};
  values['rsvp_mode'] = state.mode;
  if (state.url) {
    values['rsvp_url'] = state.url;
  }
  values['rsvp_show_qr'] = state.showQrCode ? 'true' : 'false';
  values['rsvp_show_song_request'] = state.showSongRequest ? 'true' : 'false';
  values['rsvp_show_dietary_reqs'] = state.showDietaryReqs ? 'true' : 'false';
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
 * All lines except the last use the full line-height (font × ratio).
 * The last line uses just the font height (no trailing leading) so that
 * the gap to the next field stays visually constant regardless of font size.
 */
export function estimateFieldHeightMm(
  fontSizePt: number,
  lineHeightRatio: number,
  lineCount: number,
): number {
  if (lineCount <= 0) return 0;
  const fullLineH = fontSizePt * PT_TO_MM * lineHeightRatio;
  const lastLineH = fontSizePt * PT_TO_MM; // just the glyph height — no trailing leading
  return fullLineH * (lineCount - 1) + lastLineH;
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
// COMPUTE TIMELINE BLOCK — new v2 output format
// =============================================================================

export interface ComputeTimelineBlockOptions {
  config: TimelineConfig;
  titlePreset: TypographyPresetSnapshot;
  timePreset: TypographyPresetSnapshot;
  accentHex: string;
  cardWidthMm: number;
  /** Panel 3 safe zone boundaries for vertical centering */
  panelSafeTopMm: number;
  panelSafeBottomMm: number;
  /** Y of first guest info field — timeline centres in space above this */
  guestInfoTopMm: number | null;
  /** When set, place icon top at this Y instead of self-centering */
  anchorYMm?: number;
}

/**
 * Estimate whether a label needs to wrap to 2 lines at the given font size.
 * Returns true if estimated width exceeds available cell width.
 */
function labelNeedsWrap(label: string, fontPt: number, trackingEm: number, cellWidthMm: number, buffer: number): boolean {
  const cw = charWidthMm(fontPt, trackingEm, buffer);
  return label.length * cw > cellWidthMm;
}

/**
 * Compute a ResolvedTimelineBlock from parsed events.
 *
 * Rules:
 * - NO text truncation ever — labels wrap to 2 lines if needed
 * - Timeline block vertically centres in available space above guest info
 * - Horizontal padding keeps items from hugging edges
 * - Spacing is tight and visually balanced
 */
export function computeTimelineBlock(
  events: TimelineEvent[],
  opts: ComputeTimelineBlockOptions,
): ResolvedTimelineBlock {
  const { config, titlePreset, timePreset, accentHex, cardWidthMm } = opts;
  const guestInfoTopMm = opts.guestInfoTopMm ?? opts.panelSafeBottomMm;

  // ── Horizontal cell distribution with padding ─────────────────────────
  const horizontalPadding = 8; // mm each side — keeps items from hugging edges
  const availableWidthMm = cardWidthMm - horizontalPadding * 2;
  const cellWidthMm = round2(availableWidthMm / events.length);
  const cellPaddingMm = 1.5; // tighter internal cell padding
  const textAreaMm = round2(cellWidthMm - cellPaddingMm * 2);

  // ── Typography — fixed sizes, wrap if needed (NEVER truncate) ────────
  const titles = events.map((e) => e.title);
  const trackingEm = config.baseTitleTrackingEm;
  const globalTitlePt = config.baseTitlePt;   // always 7.5pt
  const globalTimePt = config.baseTimePt;     // always 6.5pt

  // Determine which labels need wrapping (NEVER truncate or scale)
  const wrappedFlags = titles.map((t) =>
    labelNeedsWrap(t, globalTitlePt, trackingEm, textAreaMm, config.widthBufferMultiplier),
  );
  const anyWrapped = wrappedFlags.some(Boolean);
  const labelLineCount = anyWrapped ? 2 : 1;

  // ── Vertical geometry (relative offsets first, then centre) ───────────
  const vl = config.verticalLayout;
  const iconSizeMm = round2(config.iconSizeMm * 2.55); // 3x larger icons (~15mm)
  const connectorLen = 2.5;    // more space icon → line
  const dotRadius = 1.0;       // accent dots
  const lineToLabelGap = 2.5;  // more space line → label
  const labelTimGap = 0.5;     // compact label/time spacing

  // Compute block height (relative)
  const titleHeightMm = estimateFieldHeightMm(globalTitlePt, config.lineHeight, labelLineCount);
  const timeHeightMm = estimateFieldHeightMm(globalTimePt, config.lineHeight, 1);

  const blockHeight = round2(
    iconSizeMm +
    connectorLen + dotRadius +   // icon → dot centre
    dotRadius + lineToLabelGap + // dot centre → label
    titleHeightMm +
    labelTimGap +
    timeHeightMm,
  );

  // ── Vertical positioning ─────────────────────────────────────────────
  const divCfg = config.divider;
  let iconYMm: number;

  if (opts.anchorYMm != null) {
    // Externally positioned — resolver handles centering
    iconYMm = round2(opts.anchorYMm);
  } else {
    // Self-centering — centre timeline in space above guest info
    const availableVertical = guestInfoTopMm - opts.panelSafeTopMm;
    const totalWithDivider = blockHeight + divCfg.gapAboveMm + divCfg.heightMm;
    const verticalOffset = round2(Math.max(0, (availableVertical - totalWithDivider) / 2));
    iconYMm = round2(opts.panelSafeTopMm + verticalOffset);
  }

  // Compute absolute positions from icon Y
  const iconBottomMm = round2(iconYMm + iconSizeMm);
  const lineYMm = round2(iconBottomMm + connectorLen + dotRadius);
  const labelYMm = round2(lineYMm + dotRadius + lineToLabelGap);
  const timeYMm = round2(labelYMm + titleHeightMm + labelTimGap);

  // ── Build items with centerXMm ────────────────────────────────────────
  const items: ResolvedTimelineItem[] = events.map((event, i) => {
    const cellStartX = round2(horizontalPadding + i * cellWidthMm);
    const centerXMm = round2(cellStartX + cellWidthMm / 2);
    // Resolve icon key → /icons/{key}.png path (pass through URLs as-is)
    const iconUrl = event.icon.startsWith('http') || event.icon.startsWith('/')
      ? event.icon
      : event.icon ? `/icons/${event.icon}.png` : '';
    return {
      index: i,
      label: titles[i],
      time: event.time,
      icon: iconUrl,
      centerXMm,
      wrapped: wrappedFlags[i],
    };
  });

  // ── Horizontal line end positions ─────────────────────────────────────
  const firstCenterX = items[0].centerXMm;
  const lastCenterX = items[items.length - 1].centerXMm;
  const endCapExtend = 3;
  const lineLeftMm = round2(firstCenterX - endCapExtend);
  const lineRightMm = round2(lastCenterX + endCapExtend);

  // ── Divider ───────────────────────────────────────────────────────────
  const timelineBottomMm = round2(timeYMm + timeHeightMm);
  const dividerYMm = round2(timelineBottomMm + divCfg.gapAboveMm);
  const divWidthMm = round2(cardWidthMm * divCfg.widthFraction);
  const dividerXMm = round2((cardWidthMm - divWidthMm) / 2);

  return {
    items,
    iconYMm,
    iconSizeMm,
    lineYMm,
    lineLeftMm,
    lineRightMm,
    dotRadiusMm: dotRadius,
    labelYMm,
    timeYMm,
    cellWidthMm,
    labelLineCount,
    labelFontSizePt: globalTitlePt,
    timeFontSizePt: globalTimePt,
    labelTrackingEm: trackingEm,
    labelFontFamily: titlePreset.font_family,
    labelFontWeight: titlePreset.font_weight,
    timeFontFamily: timePreset.font_family,
    timeFontWeight: timePreset.font_weight,
    accentHex,
    textColorHex: '#1a1a1a',            // always black
    lineColorHex: 'rgba(0,0,0,0.25)',   // darker, bolder line
    dividerYMm,
    dividerWidthMm: divWidthMm,
    dividerXMm,
    dividerOpacity: round2(divCfg.opacity * 0.6), // softer divider
    contentHeightMm: round2(blockHeight),
    totalHeightMm: round2(dividerYMm + divCfg.heightMm - iconYMm),
    scaled: false,
    visible: true,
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
