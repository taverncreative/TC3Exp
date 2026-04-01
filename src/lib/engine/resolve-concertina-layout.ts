/**
 * TC3 — Concertina Layout Resolver
 *
 * Panels 1 + 2: field resolution via resolveField()
 * Panel 3: timeline events via resolveTimelineLayout()
 * Panel 4: RSVP (online QR / postcard modes)
 *
 * Imports resolveField() and resolveAsset() from resolve-layout.ts —
 * does NOT call resolveLayout() or wrap it.
 *
 * Pure function — no DOM, no side effects, no database access.
 */

import { resolveField, resolveAsset } from './resolve-layout';
import { generateQrDataUrl, isValidQrUrl } from './reverse-config';
import {
  PANELS,
  PANEL_MAP,
  TIMELINE_CONFIG,
  RSVP_CONFIG,
  parseTimelineEvents,
  parseRsvpState,
  computeTimelineBlock,
  estimateFieldHeightMm,
  getPanelForAsset,
  validateAndClampField,
  type PanelDefinition,
  type ClampViolation,
} from './concertina-config';
import type {
  EffectiveTemplateState,
  CustomerFieldValues,
  ResolvedLayout,
  ResolvedField,
  ResolvedAsset,
  ResolvedTimelineBlock,
  TypographyPresetSnapshot,
} from '../types/schema';

/** 1pt = 0.3528mm */
const PT_TO_MM = 0.3528;

/**
 * Find a typography preset by name in the effective state's preset map.
 * Presets may be keyed by UUID (from DB) or by seed string ID — this
 * function searches by name for a stable lookup that works in both cases.
 */
function findPresetByName(
  presets: Record<string, TypographyPresetSnapshot>,
  name: string,
): TypographyPresetSnapshot | undefined {
  // Try direct ID lookup first (works with seed data string IDs)
  if (presets[name]) return presets[name];
  // Fall back to name-based search (works with DB UUID keys)
  return Object.values(presets).find((p) => p.name === name);
}

/**
 * Append an alpha channel to a 6-digit hex colour.
 * e.g. applyHexAlpha('#1A1A1A', 0.85) → '#1A1A1AD9'
 */
function applyHexAlpha(hex: string, opacity: number): string {
  const alpha = Math.round(opacity * 255).toString(16).padStart(2, '0');
  // Strip any existing alpha, then append new alpha
  const base = hex.length === 9 ? hex.slice(0, 7) : hex;
  return `${base}${alpha}`;
}

/**
 * Resolve a concertina invitation layout.
 *
 * - Panels 1 + 2: field resolution via resolveField()
 * - Panel 3: timeline events via resolveTimelineLayout()
 * - Panel 4: RSVP (online QR / postcard)
 * - All front assets: via resolveAsset()
 */
export interface PanelLayoutSettings {
  maxHeightPct: number;
  maxWidthPct: number;
  gapMm: number;
}

export interface ConcertinaLayoutOptions {
  /** Per-panel field gap in mm, keyed by panel key (e.g. 'panel_1'). Falls back to 5mm. */
  panelGaps?: Record<string, number>;
  /** Per-panel layout settings (replaces panelGaps when provided). */
  panelSettings?: Record<string, PanelLayoutSettings>;
}

export async function resolveConcertinaLayout(
  effectiveState: EffectiveTemplateState,
  customerValues: CustomerFieldValues,
  accentHex: string | null,
  options?: ConcertinaLayoutOptions,
): Promise<ResolvedLayout> {
  const cardWidthMm = effectiveState.product_template.width_mm;

  // =========================================================================
  // Panels 1 + 2: DB-defined fields
  // =========================================================================

  // Panels 1 & 2: auto-stack DB fields with gap, vertically centred
  // Panel 3: mixed (timeline code-computed + guest info DB) — keep original Y positions
  // Panel 4: DB fields resolved for typography but NOT auto-stacked (code-computed layout)
  const autoStackPanelKeys = new Set([PANELS[0].key, PANELS[1].key, 'panel_3_above']);
  const allDbPanelKeys = new Set([
    PANELS[0].key, PANELS[1].key, PANELS[2].key, PANELS[3].key, 'panel_3_above',
  ]);

  // Resolve all front-side DB fields (skip hidden/removed ones)
  const rawFieldArrays = await Promise.all(
    effectiveState.fields
      .filter((f) => f.side === 'front' && !f.is_hidden && !f.is_removed && allDbPanelKeys.has(f.section))
      .map((field) =>
        resolveField(field, customerValues, cardWidthMm, accentHex),
      )
  );
  let rawResolvedFields: ResolvedField[] = rawFieldArrays.flat();

  // ── Panel 1: combine date + venue into "DD.MM.YY · Location" ──
  const dateField = rawResolvedFields.find((f) => f.field_key === 'event_date');
  const venueField = rawResolvedFields.find((f) => f.field_key === 'venue_name');
  if (dateField && venueField && venueField.rendered_text) {
    // Merge venue into date line with middle dot separator
    const combined = `${dateField.rendered_text}  ·  ${venueField.rendered_text}`;
    rawResolvedFields = rawResolvedFields.map((f) => {
      if (f.field_key === 'event_date') {
        return { ...f, rendered_text: combined, resolved_lines: [combined] };
      }
      return f;
    });
  }
  // Remove venue_name and venue_address from panel 1 output (merged into date line)
  rawResolvedFields = rawResolvedFields.filter(
    (f) => f.field_key !== 'venue_name' && f.field_key !== 'venue_address',
  );

  // Auto-stack: panels 1, 2 & 4 get vertical stacking with per-panel settings
  const ps = options?.panelSettings ?? {};
  const panelGaps = options?.panelGaps ?? {};
  /** Get per-panel settings with defaults */
  function getPanelSettings(panelKey: string): PanelLayoutSettings {
    return ps[panelKey] ?? { maxHeightPct: 85, maxWidthPct: 85, gapMm: panelGaps[panelKey] ?? 5 };
  }

  // Build source-field lookup for section + metadata access
  const srcFieldMap = new Map(
    effectiveState.fields
      .filter((f) => f.side === 'front')
      .map((f) => [f.field_key, f]),
  );

  // Sync textarea line spacing with panel field gap so multi-line long_text
  // fields have the same visual spacing between lines as between fields.
  // Exception: repeater body fields (_body_N) use their own line-height from typography.
  rawResolvedFields = rawResolvedFields.map((rf) => {
    if (rf.field_type !== 'textarea') return rf;
    if (/_body_\d+$/.test(rf.field_key)) return rf; // repeater body — keep preset line-height
    const section = srcFieldMap.get(rf.field_key)?.section;
    if (!section) return rf;
    const pSettings = getPanelSettings(section);
    const fontMm = rf.resolved_font_size_pt * PT_TO_MM;
    if (fontMm <= 0) return rf;
    // line_height_ratio that produces gapMm spacing between baselines:
    // totalLineH = fontMm + gapMm, ratio = totalLineH / fontMm
    const syncedRatio = (fontMm + pSettings.gapMm) / fontMm;
    return { ...rf, resolved_line_height_ratio: syncedRatio };
  });

  // Group resolved fields by panel section
  const fieldsByPanel: Record<string, ResolvedField[]> = {};
  for (const rf of rawResolvedFields) {
    const section = srcFieldMap.get(rf.field_key)?.section ?? 'panel_1';
    if (!fieldsByPanel[section]) fieldsByPanel[section] = [];
    fieldsByPanel[section].push(rf);
  }

  /** Estimate rendered height of a resolved field, accounting for paired_names custom spacing.
   *  Uses tight bounding: the last line uses glyph height only (no trailing leading)
   *  so that the gap to the next field stays visually constant regardless of font size. */
  function fieldHeightMm(field: ResolvedField): number {
    if (field.field_type === 'paired_names') {
      // One-line mode: just the glyph height (single line, no trailing leading)
      if (field.names_on_one_line) {
        return field.resolved_font_size_pt * PT_TO_MM;
      }
      // 3-line stacked: name1 + spacing + connector + spacing + name2
      // Internal lines use full line-height; last line (name2) uses glyph height only
      const nameLineH = field.resolved_font_size_pt * PT_TO_MM * field.resolved_line_height_ratio;
      const nameGlyphH = field.resolved_font_size_pt * PT_TO_MM;
      const connPt = field.connector_font_size_pt ?? field.resolved_font_size_pt;
      const connLineH = connPt * PT_TO_MM * field.resolved_line_height_ratio;
      const spacingMm = field.names_line_spacing_mm ?? 0;
      return nameLineH + spacingMm + connLineH + spacingMm + nameGlyphH;
    }
    // For repeater body fields, estimate visual wrap lines since body text
    // doesn't shrink (min_font_size_pt = max_font_size_pt) and wraps instead.
    // resolved_lines only counts explicit \n breaks, not visual wraps.
    let lineCount = field.resolved_lines.length || 1;
    if (/_body_\d+$/.test(field.field_key) && field.resolved_width_mm > 0) {
      const isUppercase = field.resolved_text_transform === 'uppercase';
      const charFactor = 0.55 + (isUppercase ? 0.12 : 0) + field.resolved_letter_spacing_em;
      const charWidthMm = field.resolved_font_size_pt * PT_TO_MM * charFactor;
      // Word-wrap efficiency: CSS breaks at word boundaries, so each line
      // uses ~80% of available width on average (trailing unused space).
      const wrapEfficiency = 0.70;
      const effectiveWidthMm = field.resolved_width_mm * wrapEfficiency;
      let totalLines = 0;
      for (const line of field.resolved_lines) {
        const displayText = isUppercase ? line.toUpperCase() : line;
        if (displayText.length === 0) {
          totalLines += 1;
        } else {
          const textWidthMm = displayText.length * charWidthMm;
          totalLines += Math.ceil(textWidthMm / effectiveWidthMm);
        }
      }
      lineCount = Math.max(totalLines, 1);
    }
    return estimateFieldHeightMm(
      field.resolved_font_size_pt,
      field.resolved_line_height_ratio,
      lineCount,
    );
  }

  /**
   * Compute the height a repeater field will occupy in the browser.
   * Returns: lineCount × fontSize × PT_TO_MM × lineHeightRatio
   *
   * Unlike fieldHeightMm (which uses tight bounding for placeRows),
   * this returns full CSS line-box heights — every line is a complete
   * line box. No trailing-leading corrections or half-leading needed.
   */
  const BODY_MAX_LINES = 8;

  /**
   * Compute height a repeater field occupies.
   * @param fixedBodyHeight When true, body fields always return the full
   *   BODY_MAX_LINES height regardless of content. Use this for stack
   *   centering so the layout doesn't jump as users type.
   */
  function repeaterFieldHeight(field: ResolvedField, widthOverrideMm?: number, fixedBodyHeight = false): number {
    const fontSize = field.resolved_font_size_pt;
    const lhRatio = field.resolved_line_height_ratio;
    const lineBoxMm = fontSize * PT_TO_MM * lhRatio;

    const isBody = /_body_\d+$/.test(field.field_key);

    // For stack centering: always reserve full body height so layout is stable
    if (isBody && fixedBodyHeight) {
      return lineBoxMm * BODY_MAX_LINES;
    }

    let lineCount = field.resolved_lines.length || 1;
    const widthMm = widthOverrideMm ?? field.resolved_width_mm;

    if (isBody && widthMm > 0) {
      const isUppercase = field.resolved_text_transform === 'uppercase';
      const charFactor = Math.max(0.55, 0.55 + (isUppercase ? 0.12 : 0) + field.resolved_letter_spacing_em);
      const charWidthMm = fontSize * PT_TO_MM * charFactor;
      const wrapEfficiency = 0.70;
      const effectiveWidthMm = widthMm * wrapEfficiency;
      let totalLines = 0;
      for (const line of field.resolved_lines) {
        const displayText = isUppercase ? line.toUpperCase() : line;
        if (displayText.length === 0) {
          totalLines += 1;
        } else {
          totalLines += Math.ceil((displayText.length * charWidthMm) / effectiveWidthMm);
        }
      }
      lineCount = Math.max(totalLines, 1);
    }

    // Cap body fields at max lines to prevent cell overflow
    if (isBody) {
      lineCount = Math.min(lineCount, BODY_MAX_LINES);
    }

    return lineBoxMm * lineCount;
  }

  const resolvedFields: ResolvedField[] = [];

  // ── Panel 1 (Cover): manual positioning ──────────────────────────────────
  // Names and date/venue are placed as a single visual unit with a fixed
  // anchor and tight gap — they bypass auto-stacking entirely.
  const panel1Fields = fieldsByPanel[PANELS[0].key];
  if (panel1Fields && panel1Fields.length > 0) {
    const p1 = getPanelSettings(PANELS[0].key);
    const p1MaxWidthMm = cardWidthMm * (p1.maxWidthPct / 100);
    const namesField = panel1Fields.find((f) => f.field_type === 'paired_names');
    const dateField = panel1Fields.find((f) => f.field_key === 'event_date');
    const otherFields = panel1Fields.filter(
      (f) => f.field_type !== 'paired_names' && f.field_key !== 'event_date',
    );

    if (namesField) {
      // Clamp width to maxWidthPct
      const namesW = Math.min(namesField.resolved_width_mm, p1MaxWidthMm);
      const namesX = (cardWidthMm - namesW) / 2;
      // Fixed anchor for names — stable position regardless of content
      const namesY = PANELS[0].safe_top_mm + 35;
      // Rendered height: use full 3-line height for stacked paired names
      const namesH = fieldHeightMm(namesField);
      resolvedFields.push({
        ...namesField,
        resolved_y_mm: namesY,
        resolved_width_mm: namesW,
        resolved_x_mm: namesX,
      });

      if (dateField) {
        // Place date directly below names with the panel's field gap
        const dateY = namesY + namesH + p1.gapMm;
        const dateW = Math.min(dateField.resolved_width_mm, p1MaxWidthMm);
        const dateX = (cardWidthMm - dateW) / 2;
        resolvedFields.push({
          ...dateField,
          resolved_y_mm: dateY,
          resolved_width_mm: dateW,
          resolved_x_mm: dateX,
        });
      }
    } else {
      // No paired_names — fall through to normal stacking for all panel 1 fields
      if (dateField) resolvedFields.push(dateField);
    }

    // Auto-stack remaining panel 1 fields below names/date with gap
    const p1OtherFields = otherFields.filter((f) => f.field_key !== 'event_date');
    if (p1OtherFields.length > 0) {
      // Find the bottom of the last placed field (names or date)
      let lastBottomMm: number;
      if (namesField) {
        const namesY = PANELS[0].safe_top_mm + 35;
        const namesH = fieldHeightMm(namesField);
        if (dateField) {
          const dateY = namesY + namesH + p1.gapMm;
          const dateH = fieldHeightMm(dateField);
          lastBottomMm = dateY + dateH;
        } else {
          lastBottomMm = namesY + namesH;
        }
      } else {
        lastBottomMm = PANELS[0].safe_top_mm + 35;
      }
      let yMm = lastBottomMm + p1.gapMm;
      for (const f of p1OtherFields) {
        const w = Math.min(f.resolved_width_mm, p1MaxWidthMm);
        const x = (cardWidthMm - w) / 2;
        const halfLeading = f.resolved_font_size_pt * PT_TO_MM
          * (f.resolved_line_height_ratio - 1) / 2;
        resolvedFields.push({
          ...f,
          resolved_y_mm: Math.round((yMm - halfLeading) * 100) / 100,
          resolved_width_mm: w,
          resolved_x_mm: x,
        });
        yMm += fieldHeightMm(f) + p1.gapMm;
      }
    }
  }

  for (const panel of PANELS) {
    // Panel 1 already handled above; Panel 3 handled in unified stack below
    // Panel 4 is entirely code-computed (RSVP) — DB fields used for typography only
    if (panel.key === PANELS[0].key) continue;
    if (panel.key === PANELS[2].key) continue;
    if (panel.key === PANELS[3].key) continue;

    const panelFields = fieldsByPanel[panel.key];
    if (!panelFields || panelFields.length === 0) continue;

    if (!autoStackPanelKeys.has(panel.key)) {
      // Keep original Y positions (e.g. panel 3 guest info below timeline)
      // Fix side-by-side columns: detect fields at same Y with < 50% width, split left/right
      const fixedPanelFields: ResolvedField[] = [];
      for (let i = 0; i < panelFields.length; i++) {
        const f = panelFields[i];
        const next = panelFields[i + 1];
        if (
          next &&
          Math.abs(f.resolved_y_mm - next.resolved_y_mm) < 1 &&
          f.resolved_width_mm < cardWidthMm * 0.5 &&
          next.resolved_width_mm < cardWidthMm * 0.5
        ) {
          // Position as left/right columns with a gap between them
          const gapMm = 4;
          const leftX = (cardWidthMm - f.resolved_width_mm - next.resolved_width_mm - gapMm) / 2;
          fixedPanelFields.push(
            { ...f, resolved_x_mm: leftX },
            { ...next, resolved_x_mm: leftX + f.resolved_width_mm + gapMm },
          );
          i++; // skip next, already processed
        } else {
          fixedPanelFields.push(f);
        }
      }
      resolvedFields.push(...fixedPanelFields);
      continue;
    }

    // Auto-stack with gap, vertically centred within maxHeight boundary.
    // Fields sharing the same base Y position form a row (e.g. side-by-side columns).
    const pSettings = getPanelSettings(panel.key);
    const pMaxWidthMm = cardWidthMm * (pSettings.maxWidthPct / 100);

    // Sort by sort_order so custom fields (1000+) always stack after template fields
    const sortedPanelFields = [...panelFields].sort((a, b) => {
      const aSort = srcFieldMap.get(a.field_key)?.sort_order ?? 0;
      const bSort = srcFieldMap.get(b.field_key)?.sort_order ?? 0;
      return aSort - bSort;
    });

    // Group into rows by original resolved_y_mm (fields at same Y form a row for side-by-side columns)
    // Use sort_order to disambiguate: fields with sort_order >= 1000 (custom) never share a row
    // with template fields even if they have the same Y position
    const rows: ResolvedField[][] = [];
    let lastRowY = -Infinity;
    let lastRowIsCustom = false;
    for (const field of sortedPanelFields) {
      const fieldSort = srcFieldMap.get(field.field_key)?.sort_order ?? 0;
      const isCustom = fieldSort >= 1000;
      const sameRow = Math.abs(field.resolved_y_mm - lastRowY) < 1
        && !isCustom && !lastRowIsCustom; // only template fields can share a row
      if (sameRow && rows.length > 0) {
        rows[rows.length - 1].push(field);
      } else {
        rows.push([field]);
        lastRowY = field.resolved_y_mm;
        lastRowIsCustom = isCustom;
      }
    }

    // Calculate row heights (tallest field in each row)
    const rowHeights = rows.map((row) =>
      Math.max(...row.map((f) => fieldHeightMm(f))),
    );

    const gapMm = pSettings.gapMm;
    const totalGap = gapMm * (rows.length - 1);
    const totalHeight = rowHeights.reduce((a, b) => a + b, 0) + totalGap;

    // Use maxHeightPct to constrain the centring area within the panel
    const safeHeight = panel.safe_bottom_mm - panel.safe_top_mm;
    const maxHeightMm = safeHeight * (pSettings.maxHeightPct / 100);
    const areaTopMm = panel.safe_top_mm + (safeHeight - maxHeightMm) / 2;
    const blockTopMm = areaTopMm + (maxHeightMm - totalHeight) / 2;

    // Assign Y positions row by row, clamping width to maxWidthPct.
    // yMm tracks glyph-top positions (tight bounding). We subtract each
    // field's CSS half-leading so the rendered glyph aligns with yMm,
    // keeping visual glyph-to-glyph gaps exactly equal to gapMm.
    let yMm = blockTopMm;
    for (let i = 0; i < rows.length; i++) {
      for (const field of rows[i]) {
        const clampedW = Math.min(field.resolved_width_mm, pMaxWidthMm);
        const clampedX = (cardWidthMm - clampedW) / 2;
        const halfLeading = field.resolved_font_size_pt * PT_TO_MM
          * (field.resolved_line_height_ratio - 1) / 2;
        resolvedFields.push({
          ...field,
          resolved_y_mm: Math.round((yMm - halfLeading) * 100) / 100,
          resolved_width_mm: clampedW,
          resolved_x_mm: clampedX,
        });
      }
      yMm += rowHeights[i] + gapMm;
    }
  }

  // =========================================================================
  // Panel 3: Unified vertical stack — above fields + timeline + below fields
  // All elements spaced with consistent gap, entire stack centred in panel.
  // =========================================================================

  const showTimeline = customerValues['show_timeline'] !== 'false';
  const timelineEvents = parseTimelineEvents(customerValues);

  let timelineBlock: ResolvedTimelineBlock | undefined;
  // Column layout is now auto-determined by merge-overrides based on item count

  {
    const p3 = PANELS[2];
    const p3Settings = getPanelSettings(p3.key);
    const gapMm = p3Settings.gapMm; // gap between segments (default 5mm)
    const timelineGapMm = gapMm; // equal gap above AND below timeline
    const p3MaxWidthMm = cardWidthMm * (p3Settings.maxWidthPct / 100);
    const safeHeight = p3.safe_bottom_mm - p3.safe_top_mm;
    const maxHeightMm = safeHeight * (p3Settings.maxHeightPct / 100);

    /** Group sorted fields into rows by Y position (fields at same Y form a side-by-side row) */
    function groupIntoRows(fields: ResolvedField[]): ResolvedField[][] {
      const rows: ResolvedField[][] = [];
      let lastY = -Infinity;
      for (const f of fields) {
        if (Math.abs(f.resolved_y_mm - lastY) < 1 && rows.length > 0) {
          rows[rows.length - 1].push(f);
        } else {
          rows.push([f]);
          lastY = f.resolved_y_mm;
        }
      }
      return rows;
    }

    /** Tight gap between header→body within a repeater item */
    const tightGapMm = 1.5;
    /** Larger gap between repeater item pairs (body→next header) */
    const betweenItemGapMm = 2.5;

    /** Determine gap between two consecutive rows based on sentinel Y values */
    function gapBetweenRows(rowA: ResolvedField[][], idxA: number, idxB: number): number {
      if (idxB >= rowA.length) return 0;
      const yA = rowA[idxA][0]?.resolved_y_mm ?? 0;
      const yB = rowA[idxB][0]?.resolved_y_mm ?? 0;
      const diff = Math.abs(yB - yA);
      if (diff > 0 && diff <= 1.5) return tightGapMm; // header→body within item
      if (diff > 1.5 && diff <= 3) return betweenItemGapMm; // body→next header (between items)
      return gapMm; // non-repeater fields
    }

    /** Calculate total height of rows with smart gaps */
    function rowsTotalHeight(rows: ResolvedField[][]): { rowHeights: number[]; totalMm: number } {
      const rowHeights = rows.map((row) => Math.max(...row.map((f) => fieldHeightMm(f))));
      let totalMm = rowHeights.reduce((a, b) => a + b, 0);
      for (let i = 0; i < rows.length - 1; i++) {
        totalMm += gapBetweenRows(rows, i, i + 1);
      }
      return { rowHeights, totalMm };
    }

    // ── Collect above-timeline fields ────────────────────────────────────
    const aboveFields = (fieldsByPanel['panel_3_above'] ?? []).sort((a, b) => {
      const aSort = srcFieldMap.get(a.field_key)?.sort_order ?? 0;
      const bSort = srcFieldMap.get(b.field_key)?.sort_order ?? 0;
      return aSort - bSort;
    });
    const aboveRows = groupIntoRows(aboveFields);
    const { rowHeights: aboveRowHeights, totalMm: aboveTotalMm } = rowsTotalHeight(aboveRows);

    // ── Collect below-timeline fields (panel_3) ──────────────────────────
    // Separate repeater fields from normal fields — repeaters use dedicated grid layout
    const allBelowFields = (fieldsByPanel[p3.key] ?? []).sort((a, b) => {
      const aSort = srcFieldMap.get(a.field_key)?.sort_order ?? 0;
      const bSort = srcFieldMap.get(b.field_key)?.sort_order ?? 0;
      return aSort - bSort;
    });
    const isRepeaterField = (f: ResolvedField) => /_(?:header|body)_\d+$/.test(f.field_key);
    const normalBelowFields = allBelowFields.filter((f) => !isRepeaterField(f));
    const repeaterFields = allBelowFields.filter((f) => isRepeaterField(f));

    // Group repeater fields into items (header + body pairs) keyed by repeater prefix
    type RepeaterGridItem = { header: ResolvedField; body: ResolvedField };
    type RepeaterGroup = { prefix: string; items: RepeaterGridItem[] };
    const repeaterGroups: RepeaterGroup[] = [];
    {
      const groupMap = new Map<string, Map<number, { header?: ResolvedField; body?: ResolvedField }>>();
      for (const f of repeaterFields) {
        const headerMatch = f.field_key.match(/^(.+)_header_(\d+)$/);
        const bodyMatch = f.field_key.match(/^(.+)_body_(\d+)$/);
        const prefix = headerMatch?.[1] ?? bodyMatch?.[1] ?? '';
        const idx = parseInt(headerMatch?.[2] ?? bodyMatch?.[2] ?? '0', 10);
        if (!groupMap.has(prefix)) groupMap.set(prefix, new Map());
        const items = groupMap.get(prefix)!;
        if (!items.has(idx)) items.set(idx, {});
        if (headerMatch) items.get(idx)!.header = f;
        if (bodyMatch) items.get(idx)!.body = f;
      }
      // Sort repeater groups by their first item's sort order
      const sortedPrefixes = [...groupMap.entries()].sort((a, b) => {
        const aFirst = a[1].get(0)?.header;
        const bFirst = b[1].get(0)?.header;
        const aSort = aFirst ? (srcFieldMap.get(aFirst.field_key)?.sort_order ?? 0) : 0;
        const bSort = bFirst ? (srcFieldMap.get(bFirst.field_key)?.sort_order ?? 0) : 0;
        return aSort - bSort;
      });
      // Merge ALL repeater items into a single group (cap at 3 total)
      // so they render as one row of columns, not stacked groups.
      const allRepeaterItems: RepeaterGridItem[] = [];
      for (const [, itemMap] of sortedPrefixes) {
        const sortedIndices = [...itemMap.keys()].sort((a, b) => a - b);
        for (const idx of sortedIndices) {
          const pair = itemMap.get(idx)!;
          if (pair.header && pair.body) allRepeaterItems.push({ header: pair.header, body: pair.body });
        }
      }
      if (allRepeaterItems.length > 0) {
        repeaterGroups.push({ prefix: 'merged', items: allRepeaterItems.slice(0, 3) });
      }
    }

    let belowFields = normalBelowFields;
    let belowRows = groupIntoRows(belowFields);
    let { rowHeights: belowRowHeights, totalMm: belowTotalMm } = rowsTotalHeight(belowRows);

    // ── Compute repeater grid height (for stack centering) ──────────────
    const repeaterGapBetweenGroups = gapMm;
    const repeaterHeaderBodyGap = 1.5; // mm between header and body within a cell
    const repeaterRowGap = 4; // mm between grid rows (unused now — always 1 row)
    const repeaterColGapMm = 4; // mm between columns

    function computeRepeaterGroupHeight(group: RepeaterGroup, scale: number, useFixedBodyH = true): number {
      const count = Math.min(group.items.length, 3); // max 3 items
      const cols = count; // always columns (1/2/3), no 2×2 grid
      const gridRows = 1; // always single row
      const totalColGaps = repeaterColGapMm * (cols - 1);
      const cellW = (p3MaxWidthMm - totalColGaps) / cols;

      let totalH = 0;
      for (let r = 0; r < gridRows; r++) {
        let maxCellH = 0;
        for (let c = 0; c < cols; c++) {
          const itemIdx = r * cols + c;
          if (itemIdx >= count) break;
          const item = group.items[itemIdx];
          const hField = scale < 1
            ? { ...item.header, resolved_font_size_pt: item.header.resolved_font_size_pt * scale }
            : item.header;
          const hH = repeaterFieldHeight(hField);
          const bH = repeaterFieldHeight(item.body, cellW, useFixedBodyH);
          maxCellH = Math.max(maxCellH, hH + repeaterHeaderBodyGap + bH);
        }
        totalH += maxCellH;
        if (r < gridRows - 1) totalH += repeaterRowGap;
      }
      return totalH;
    }

    function computeTotalRepeaterHeight(scale: number, useFixedBodyH = true): number {
      let total = 0;
      for (let g = 0; g < repeaterGroups.length; g++) {
        total += computeRepeaterGroupHeight(repeaterGroups[g], scale, useFixedBodyH);
        if (g < repeaterGroups.length - 1) total += repeaterGapBetweenGroups;
      }
      return total;
    }

    // ── Compute timeline block height (dry run) ──────────────────────────
    let timelineContentHeightMm = 0;
    const titlePreset = findPresetByName(effectiveState.typography_presets, TIMELINE_CONFIG.typography.titlePresetName);
    const timePreset = findPresetByName(effectiveState.typography_presets, TIMELINE_CONFIG.typography.timePresetName);
    const hasTimeline = showTimeline && timelineEvents.length > 0 && titlePreset && timePreset;

    if (hasTimeline) {
      // First pass: compute at Y=0 just to get contentHeightMm.
      // Use contentHeightMm (icon through time text), NOT totalHeightMm
      // which includes 9mm gap + divider (opacity 3.6%, nearly invisible).
      // The divider renders independently and must not consume stack budget.
      const dryRun = computeTimelineBlock(timelineEvents, {
        config: TIMELINE_CONFIG,
        titlePreset: titlePreset!,
        timePreset: timePreset!,
        accentHex: accentHex ?? '#1a1a1a',
        cardWidthMm,
        panelSafeTopMm: 0,
        panelSafeBottomMm: 1000,
        guestInfoTopMm: null,
        anchorYMm: 0,
      });
      timelineContentHeightMm = dryRun.contentHeightMm;
    }

    // ── Content boundary: 15% of panel height from each fold ───────────
    // Content must not enter within 15% of the fold lines. If the stack
    // exceeds this boundary, apply uniform shrink up to 10% (scale ≥ 0.90).
    const panelHeightMm = p3.y_end_mm - p3.y_start_mm; // 105mm
    const foldMarginMm = panelHeightMm * 0.15; // 15.75mm from each fold
    const contentTopMm = p3.y_start_mm + foldMarginMm;
    const contentBottomMm = p3.y_end_mm - foldMarginMm;
    const contentZoneMm = (contentBottomMm - contentTopMm) * 0.97; // ~71.3mm (3% safety margin)

    // ── Calculate total stack height ─────────────────────────────────────
    // @param useFixedBodyH - true for centering (stable), false for actual placement sizing
    function computeTotalStackMm(scale: number, useFixedBodyH = true): {
      aboveH: number; belowH: number; repeaterH: number; timelineH: number;
      aboveRH: number[]; belowRH: number[];
      totalGaps: number; totalMm: number;
    } {
      // Scale field font sizes when computing heights
      const scaleRowHeights = (rows: ResolvedField[][]) =>
        rows.map((row) => Math.max(...row.map((f) => {
          // Body fields don't shrink (min = max font size) — skip scaling for height calc
          const isNoShrink = /_body_\d+$/.test(f.field_key);
          const scaled = isNoShrink ? f : { ...f, resolved_font_size_pt: f.resolved_font_size_pt * scale };
          return fieldHeightMm(scaled);
        })));
      const aboveRH = scaleRowHeights(aboveRows);
      const belowRH = scaleRowHeights(belowRows);
      const aboveH = aboveRH.reduce((a, b) => a + b, 0)
        + aboveRows.slice(0, -1).reduce((sum, _, i) => sum + gapBetweenRows(aboveRows, i, i + 1), 0);
      const belowH = belowRH.reduce((a, b) => a + b, 0)
        + belowRows.slice(0, -1).reduce((sum, _, i) => sum + gapBetweenRows(belowRows, i, i + 1), 0);
      // Repeater uses its own grid height calculation
      const repeaterH = computeTotalRepeaterHeight(scale, useFixedBodyH);
      // Timeline doesn't scale (it has its own sizing)
      const timelineH = timelineContentHeightMm;

      let totalGaps = 0;
      const hasBelow = belowH > 0 || repeaterH > 0;
      if (aboveH > 0 && timelineH > 0) totalGaps += timelineGapMm;
      else if (aboveH > 0 && hasBelow) totalGaps += gapMm;
      if (timelineH > 0 && hasBelow) totalGaps += timelineGapMm;
      if (aboveH > 0 && hasBelow && timelineH === 0) totalGaps = gapMm;
      // Gap between normal below-fields and repeater groups
      if (belowH > 0 && repeaterH > 0) totalGaps += gapMm;
      const totalMm = aboveH + belowH + repeaterH + timelineH + totalGaps;
      return { aboveH, belowH, repeaterH, timelineH, aboveRH, belowRH, totalGaps, totalMm };
    }

    // First pass: check at full scale (fixedBodyHeight for stable centering)
    let contentScale = 1;
    let stackInfo = computeTotalStackMm(1, true);
    if (stackInfo.totalMm > contentZoneMm) {
      // Content overflows — compute needed scale (floor at 0.90 = max 10% shrink)
      contentScale = Math.max(contentZoneMm / stackInfo.totalMm, 0.90);
      stackInfo = computeTotalStackMm(contentScale, true);
    }

    const { aboveRH: scaledAboveRH, belowRH: scaledBelowRH } = stackInfo;

    // ── Compute placement total using actual body heights ─────────────────
    // Centering uses actual body heights + configured gaps so elements are
    // visually centred in the content zone. The fixedBodyHeight total is only
    // used for scale computation above (which is scale-stable since typing
    // only changes body height within the same scale bracket).
    // Configured gaps are NEVER compressed — elements may extend slightly
    // past the fold margin, which the renderer clips. This prevents overlap.
    const actualStack = computeTotalStackMm(contentScale, false);
    const effectiveGap = gapMm;
    const effectiveTimelineGap = timelineGapMm;

    // ── Compute trailing half-leading for placement accuracy ─────────────
    // placeRows uses tight bounding, but the gap before the timeline adds
    // the last above-field's trailing half-leading. Include it in the total
    // so centering is accurate.
    let trailingHalfLeadingMm = 0;
    if (aboveRows.length > 0 && hasTimeline) {
      const lastField = aboveRows[aboveRows.length - 1][0];
      const scaledFontPt = contentScale < 1 && !/_body_\d+$/.test(lastField.field_key)
        ? lastField.resolved_font_size_pt * contentScale
        : lastField.resolved_font_size_pt;
      trailingHalfLeadingMm = scaledFontPt * PT_TO_MM
        * (lastField.resolved_line_height_ratio - 1) / 2;
    }
    // Subtract the 30% reduction in above-timeline gap so centering stays accurate
    const aboveTimelineGapReduction = (aboveRows.length > 0 && hasTimeline) ? effectiveTimelineGap * 0.3 : 0;
    const truePlacementTotal = actualStack.totalMm + trailingHalfLeadingMm - aboveTimelineGapReduction;

    // ── Centre the whole stack vertically in the FULL panel ───────────────
    // Use panel fold-to-fold boundaries (not the aesthetic content zone) so
    // the top and bottom margins are visually equal. The stack may extend
    // into the fold margin when content is tall — the renderer clips overflow.
    let yMm = Math.round((p3.y_start_mm + (panelHeightMm - truePlacementTotal) / 2) * 100) / 100;

    /** Apply content scale to a field's font size (body fields skip — min=max prevents scaling) */
    function applyScale(field: ResolvedField): ResolvedField {
      if (contentScale >= 1) return field;
      if (/_body_\d+$/.test(field.field_key)) return field;
      return {
        ...field,
        resolved_font_size_pt: Math.round(field.resolved_font_size_pt * contentScale * 100) / 100,
      };
    }

    /** Place rows of fields, advancing yMm. Supports side-by-side columns and tight repeater gaps. */
    function placeRows(rows: ResolvedField[][], rHeights: number[]) {
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        if (row.length === 1) {
          // Single field — centre horizontally
          const field = applyScale(row[0]);
          const clampedW = Math.min(field.resolved_width_mm, p3MaxWidthMm);
          const clampedX = (cardWidthMm - clampedW) / 2;
          const halfLeading = field.resolved_font_size_pt * PT_TO_MM
            * (field.resolved_line_height_ratio - 1) / 2;
          resolvedFields.push({
            ...field,
            resolved_y_mm: Math.round((yMm - halfLeading) * 100) / 100,
            resolved_width_mm: clampedW,
            resolved_x_mm: clampedX,
          });
        } else {
          // Multiple fields in a row — distribute side-by-side with gap
          const colGap = 4; // mm between columns
          const totalFieldW = row.reduce((a, f) => a + Math.min(f.resolved_width_mm, p3MaxWidthMm / row.length), 0);
          const totalRowW = Math.min(totalFieldW + colGap * (row.length - 1), p3MaxWidthMm);
          let xMm = (cardWidthMm - totalRowW) / 2;
          const colW = (totalRowW - colGap * (row.length - 1)) / row.length;
          for (const field of row) {
            const scaled = applyScale(field);
            const halfLeading = scaled.resolved_font_size_pt * PT_TO_MM
              * (scaled.resolved_line_height_ratio - 1) / 2;
            resolvedFields.push({
              ...scaled,
              resolved_y_mm: Math.round((yMm - halfLeading) * 100) / 100,
              resolved_width_mm: Math.round(colW * 100) / 100,
              resolved_x_mm: Math.round(xMm * 100) / 100,
            });
            xMm += colW + colGap;
          }
        }
        // Use smart gap: tight between header→body of same repeater item, full gap otherwise
        const rowGap = gapBetweenRows(rows, r, r + 1);
        yMm += rHeights[r] + rowGap;
      }
    }

    // Track Panel 3 field start index for soft safety clamp
    const p3StartIdx = resolvedFields.length;

    // ── Place above-timeline fields ──────────────────────────────────────
    placeRows(aboveRows, scaledAboveRH);

    // Add equal gap between above-fields and timeline.
    // placeRows uses tight bounding (glyph height only), so yMm is at the glyph
    // bottom. But the CSS box extends halfLeading below the glyph. Add that
    // overhang so the VISUAL gap to the timeline icons equals effectiveTimelineGap.
    if (aboveRows.length > 0 && hasTimeline) {
      const lastAboveField = applyScale(aboveRows[aboveRows.length - 1][0]);
      const trailingHalfLeading = lastAboveField.resolved_font_size_pt * PT_TO_MM
        * (lastAboveField.resolved_line_height_ratio - 1) / 2;
      yMm += trailingHalfLeading + effectiveTimelineGap * 0.7;
    }

    // ── Place timeline block ─────────────────────────────────────────────
    if (hasTimeline) {
      timelineBlock = computeTimelineBlock(timelineEvents, {
        config: TIMELINE_CONFIG,
        titlePreset: titlePreset!,
        timePreset: timePreset!,
        accentHex: accentHex ?? '#1a1a1a',
        cardWidthMm,
        panelSafeTopMm: p3.safe_top_mm,
        panelSafeBottomMm: p3.safe_bottom_mm,
        guestInfoTopMm: null,
        anchorYMm: yMm, // externally positioned
      });
      yMm += timelineContentHeightMm + effectiveTimelineGap;
    }

    // ── Place below-timeline normal fields ───────────────────────────────
    placeRows(belowRows, scaledBelowRH);

    // Gap between normal fields and repeater
    if (belowRows.length > 0 && repeaterGroups.length > 0) {
      yMm += effectiveGap;
    }

    // ── Place repeater fields using dedicated grid layout ─────────────
    // Repeaters bypass groupIntoRows/placeRows entirely. Each group is
    // laid out as an independent grid (1-col, 2-col, 3-col, or 2×2).
    const contentLeftMm = (cardWidthMm - p3MaxWidthMm) / 2;

    for (let g = 0; g < repeaterGroups.length; g++) {
      const group = repeaterGroups[g];
      const count = Math.min(group.items.length, 3); // max 3 items
      const cols = count; // always columns (1/2/3), no 2×2 grid
      const gridRows = 1; // always single row

      // Compute cell width
      const totalColGaps = repeaterColGapMm * (cols - 1);
      const cellWidth = (p3MaxWidthMm - totalColGaps) / cols;

      // Compute row heights using repeaterFieldHeight (full CSS line-box)
      const gridRowHeights: number[] = [];
      for (let r = 0; r < gridRows; r++) {
        let maxCellH = 0;
        for (let c = 0; c < cols; c++) {
          const itemIdx = r * cols + c;
          if (itemIdx >= count) break;
          const item = group.items[itemIdx];
          const hField = contentScale < 1
            ? { ...item.header, resolved_font_size_pt: item.header.resolved_font_size_pt * contentScale }
            : item.header;
          const hH = repeaterFieldHeight(hField);
          // Use actual body height for placement (centering already reserves full space)
          const bH = repeaterFieldHeight(item.body, cellWidth);
          maxCellH = Math.max(maxCellH, hH + repeaterHeaderBodyGap + bH);
        }
        gridRowHeights.push(maxCellH);
      }

      // Place each item in the grid — no half-leading correction needed
      // because repeaterFieldHeight returns full CSS line-box heights
      for (let itemIdx = 0; itemIdx < count; itemIdx++) {
        const col = itemIdx % cols;
        const row = Math.floor(itemIdx / cols);
        const item = group.items[itemIdx];

        const cellX = contentLeftMm + col * (cellWidth + repeaterColGapMm);
        const cellTopY = yMm + gridRowHeights.slice(0, row).reduce((a, b) => a + b, 0)
          + row * repeaterRowGap;

        const headerScaled = applyScale(item.header);
        const headerH = repeaterFieldHeight(headerScaled);
        const textAlign = 'center' as const;

        resolvedFields.push({
          ...headerScaled,
          resolved_x_mm: Math.round(cellX * 100) / 100,
          resolved_y_mm: Math.round(cellTopY * 100) / 100,
          resolved_width_mm: Math.round(cellWidth * 100) / 100,
          resolved_text_align: textAlign,
        });

        const bodyY = cellTopY + headerH + repeaterHeaderBodyGap;
        resolvedFields.push({
          ...item.body,
          resolved_x_mm: Math.round(cellX * 100) / 100,
          resolved_y_mm: Math.round(bodyY * 100) / 100,
          resolved_width_mm: Math.round(cellWidth * 100) / 100,
          resolved_text_align: textAlign,
        });
      }

      // Advance yMm past this group
      yMm += gridRowHeights.reduce((a, b) => a + b, 0) + (gridRows - 1) * repeaterRowGap;

      // Gap between repeater groups
      if (g < repeaterGroups.length - 1) {
        yMm += repeaterGapBetweenGroups;
      }
    }

    // ── Soft safety clamp (Panel 3 only) ────────────────────────────────
    // Uses the panel's safe zone (fold boundary) as the hard limit, NOT
    // contentTopMm (which is an aesthetic 15% guide). This allows the
    // centred stack to extend into the fold margin when content is tall,
    // while still preventing content from crossing the actual fold line.
    const hardTopMm = p3.safe_top_mm;
    for (let i = p3StartIdx; i < resolvedFields.length; i++) {
      let f = resolvedFields[i];

      // Check if this is a repeater header followed by its matching body
      const isHeader = /_header_\d+$/.test(f.field_key);
      const nextField = i + 1 < resolvedFields.length ? resolvedFields[i + 1] : null;
      const nextIsBody = isHeader && nextField && /_body_\d+$/.test(nextField.field_key);

      if (isHeader && nextIsBody) {
        // Clamp header-body pair as a unit — hard top boundary only
        let headerY = f.resolved_y_mm;
        const bodyField = nextField!;
        let bodyY = bodyField.resolved_y_mm;

        if (headerY < hardTopMm) {
          const shift = hardTopMm - headerY;
          headerY = hardTopMm;
          bodyY += shift;
        }

        resolvedFields[i] = { ...f, resolved_y_mm: Math.round(headerY * 100) / 100 };
        resolvedFields[i + 1] = { ...bodyField, resolved_y_mm: Math.round(bodyY * 100) / 100 };
        i++; // skip body (already processed)
      } else {
        // Non-repeater field: hard top clamp only
        if (f.resolved_y_mm < hardTopMm) {
          f = { ...f, resolved_y_mm: Math.round(hardTopMm * 100) / 100 };
        }
        resolvedFields[i] = f;
      }
    }

  }

  // =========================================================================
  // Panel 4: RSVP (code-computed)
  // DB fields rsvp_heading + rsvp_date provide text values; layout is
  // entirely code-driven with stack-and-centre (online) or left/right
  // split (postcard).
  // =========================================================================

  const rsvpFields: ResolvedField[] = [];
  const rsvpAssets: ResolvedAsset[] = [];

  const rsvpState = parseRsvpState(customerValues);
  const panel4 = PANELS[3]; // panel_4
  const p4SafeHeight = panel4.safe_bottom_mm - panel4.safe_top_mm;

  // Read DB field values + resolved typography from panel_4 fields
  const p4ResolvedFields = fieldsByPanel[panel4.key] ?? [];
  const headingResolved = p4ResolvedFields.find((f) => f.field_key === 'rsvp_heading');
  const dateResolved = p4ResolvedFields.find((f) => f.field_key === 'rsvp_date');

  const rsvpHeadingText = headingResolved?.rendered_text?.trim() || 'RSVP';
  const rsvpDateText = dateResolved?.rendered_text?.trim() || '';

  // Panel 4 settings (field gap, height constraints, RSVP typography)
  const p4Settings = getPanelSettings(panel4.key);
  const p4GapMm = p4Settings.gapMm;
  const p4MaxHeightMm = p4SafeHeight * (p4Settings.maxHeightPct / 100);
  const p4MaxWidthMm = cardWidthMm * (p4Settings.maxWidthPct / 100);
  // RSVP postcard typography from panel settings (cast for extended properties)
  const p4Ext = ps[panel4.key] as unknown as Record<string, number | undefined> | undefined;

  {
    // Build typography from resolved DB fields (respects admin font overrides)
    // Fall back to named presets if DB fields aren't resolved
    function presetFromResolved(rf: ResolvedField | undefined, fallbackName: string): TypographyPresetSnapshot | undefined {
      if (rf) {
        return {
          font_family: rf.resolved_font_family,
          font_weight: rf.resolved_font_weight,
          font_style: rf.resolved_font_style,
          font_size_pt: rf.resolved_font_size_pt,
          line_height_ratio: rf.resolved_line_height_ratio,
          letter_spacing_em: rf.resolved_letter_spacing_em,
          text_transform: rf.resolved_text_transform,
          text_align: rf.resolved_text_align,
          color_hex: rf.resolved_color_hex,
        } as TypographyPresetSnapshot;
      }
      return findPresetByName(effectiveState.typography_presets, fallbackName);
    }

    const titlePreset = presetFromResolved(headingResolved, RSVP_CONFIG.typography.titlePresetName);
    const bodyPreset = presetFromResolved(dateResolved, RSVP_CONFIG.typography.bodyPresetName);
    const tickPreset = findPresetByName(effectiveState.typography_presets, RSVP_CONFIG.typography.tickPresetName);
    const returnAddrPreset = findPresetByName(effectiveState.typography_presets, RSVP_CONFIG.typography.returnAddressPresetName);

    if (!titlePreset || !bodyPreset || !tickPreset || !returnAddrPreset) {
      console.warn(
        `[resolveConcertinaLayout] Missing RSVP typography preset(s):` +
        ` title="${RSVP_CONFIG.typography.titlePresetName}" (${titlePreset ? 'ok' : 'MISSING'}),` +
        ` body="${RSVP_CONFIG.typography.bodyPresetName}" (${bodyPreset ? 'ok' : 'MISSING'}),` +
        ` tick="${RSVP_CONFIG.typography.tickPresetName}" (${tickPreset ? 'ok' : 'MISSING'}),` +
        ` returnAddr="${RSVP_CONFIG.typography.returnAddressPresetName}" (${returnAddrPreset ? 'ok' : 'MISSING'})`,
      );
    }

    /** Helper: create a resolved text field from a preset */
    function makeTextField(
      key: string, text: string, preset: TypographyPresetSnapshot,
      xMm: number, yMm: number, widthMm: number,
      overrides?: Partial<ResolvedField>,
    ): ResolvedField {
      return {
        field_key: key,
        field_type: 'text',
        raw_value: text,
        rendered_text: text,
        resolved_font_family: preset.font_family,
        resolved_font_size_pt: preset.font_size_pt,
        resolved_font_weight: preset.font_weight,
        resolved_font_style: preset.font_style,
        resolved_letter_spacing_em: preset.letter_spacing_em,
        resolved_line_height_ratio: preset.line_height_ratio,
        resolved_text_transform: preset.text_transform,
        resolved_text_align: preset.text_align,
        resolved_color_hex: preset.color_hex,
        resolved_x_mm: xMm,
        resolved_y_mm: yMm,
        resolved_width_mm: widthMm,
        resolved_lines: text.split('\n'),
        auto_fit_applied: false,
        auto_fit_scale: 1,
        resolved_stroke_weight_px: 0,
        ...overrides,
      };
    }

    /** Estimate single-line field height */
    function lineH(preset: TypographyPresetSnapshot, lines = 1): number {
      return estimateFieldHeightMm(preset.font_size_pt, preset.line_height_ratio, lines);
    }

    if (titlePreset && bodyPreset && tickPreset && returnAddrPreset) {
      // Apply accent colour to heading
      const headingColorHex = accentHex || titlePreset.color_hex;

      if (rsvpState.mode === 'online') {
        // -----------------------------------------------------------------
        // Online mode: vertically centred stack
        //   1. RSVP heading (accent colour)
        //   2. Body text (rsvp_date value)
        //   3. QR code OR URL text
        // -----------------------------------------------------------------
        const cfg = RSVP_CONFIG.online;
        const gap = p4GapMm;
        const contentW = Math.min(cfg.content_width_mm, p4MaxWidthMm);
        const contentX = (cardWidthMm - contentW) / 2;

        // Build stack elements with heights
        interface StackElement { key: string; heightMm: number; type: 'field' | 'qr' }
        const stack: StackElement[] = [];

        // 1. Heading
        const headingH = lineH(titlePreset);
        stack.push({ key: 'heading', heightMm: headingH, type: 'field' });

        // 2. Body text (if present) — estimate visual line count including word wrap
        //    Hard cap: 3 explicit lines max
        const MAX_RSVP_BODY_LINES = 3;
        const rsvpBodyLines = rsvpDateText ? rsvpDateText.split('\n').slice(0, MAX_RSVP_BODY_LINES) : [];
        const rsvpBodyText = rsvpBodyLines.join('\n');
        if (rsvpBodyText) {
          const isUppercase = bodyPreset.text_transform === 'uppercase';
          const charFactor = 0.55 + (isUppercase ? 0.12 : 0) + bodyPreset.letter_spacing_em;
          const charWidthMm = bodyPreset.font_size_pt * PT_TO_MM * charFactor;
          const wrapEfficiency = 0.80;
          const effectiveW = contentW * wrapEfficiency;
          let bodyLineCount = 0;
          for (const line of rsvpBodyLines) {
            const displayText = isUppercase ? line.toUpperCase() : line;
            if (displayText.length === 0) { bodyLineCount += 1; }
            else { bodyLineCount += Math.ceil((displayText.length * charWidthMm) / effectiveW); }
          }
          bodyLineCount = Math.max(bodyLineCount, 1);
          stack.push({ key: 'body', heightMm: lineH(bodyPreset, bodyLineCount), type: 'field' });
        }

        // 3. QR code or URL text
        const hasValidUrl = rsvpState.url && isValidQrUrl(rsvpState.url);
        if (hasValidUrl && rsvpState.showQrCode) {
          stack.push({ key: 'qr', heightMm: cfg.qrSizeMm, type: 'qr' });
        } else if (hasValidUrl) {
          // Show URL as text instead of QR
          stack.push({ key: 'url_text', heightMm: lineH(bodyPreset), type: 'field' });
        }

        // Compute total stack height
        const totalGaps = gap * (stack.length - 1);
        const totalStackH = stack.reduce((sum, el) => sum + el.heightMm, 0) + totalGaps;

        // Centre vertically within panel safe zone
        let yMm = panel4.safe_top_mm + (p4SafeHeight - totalStackH) / 2;

        // Place each element
        for (const el of stack) {
          if (el.key === 'heading') {
            const halfLeading = titlePreset.font_size_pt * PT_TO_MM
              * (titlePreset.line_height_ratio - 1) / 2;
            rsvpFields.push(makeTextField(
              'panel_4_rsvp_heading', rsvpHeadingText, titlePreset,
              contentX, Math.round((yMm - halfLeading) * 100) / 100, contentW,
              { resolved_text_align: 'center', resolved_color_hex: headingColorHex },
            ));
          } else if (el.key === 'body') {
            const halfLeading = bodyPreset.font_size_pt * PT_TO_MM
              * (bodyPreset.line_height_ratio - 1) / 2;
            rsvpFields.push(makeTextField(
              'panel_4_rsvp_body', rsvpDateText, bodyPreset,
              contentX, Math.round((yMm - halfLeading) * 100) / 100, contentW,
              { resolved_text_align: 'center', resolved_color_hex: '#000000' },
            ));
          } else if (el.key === 'qr') {
            // QR code asset
            const qrX = (cardWidthMm - cfg.qrSizeMm) / 2;
            try {
              const qrDataUrl = await generateQrDataUrl(rsvpState.url);
              rsvpAssets.push({
                slot_key: 'panel_4_qr',
                asset_url: qrDataUrl,
                resolved_x_mm: qrX,
                resolved_y_mm: yMm,
                resolved_width_mm: cfg.qrSizeMm,
                resolved_height_mm: cfg.qrSizeMm,
                resolved_opacity: 1,
                resolved_z_index: 10,
                accent_tint_hex: null,
              });
            } catch {
              // QR generation failed — skip
            }
          } else if (el.key === 'url_text') {
            const halfLeading = bodyPreset.font_size_pt * PT_TO_MM
              * (bodyPreset.line_height_ratio - 1) / 2;
            rsvpFields.push(makeTextField(
              'panel_4_rsvp_url', rsvpState.url, bodyPreset,
              contentX, Math.round((yMm - halfLeading) * 100) / 100, contentW,
              { resolved_text_align: 'center' },
            ));
          }
          yMm += el.heightMm + gap;
        }
      } else {
        // -----------------------------------------------------------------
        // Postcard mode: left/right split with vertical divider
        //
        // LEFT SIDE (vertically centred):
        //   1. "RSVP" title (accent)
        //   2. Body text (rsvp_date)
        //   3. "Name: _______________"
        //   4. "☐ Would love to attend"
        //   5. "☐ Declines with regret"
        //   6. "Song request: _______________" (optional)
        //   7. "Dietary requirements: _______________" (optional)
        //
        // RIGHT SIDE (vertically centred):
        //   - Return address in CAPS
        //
        // FIXED:
        //   - Vertical divider line (centre)
        //   - Stamp box (top-right, dashed)
        //   - Perforation line (panel top)
        // -----------------------------------------------------------------
        const pc = RSVP_CONFIG.postcard;
        const gap = p4GapMm;

        // ── Left side stack ──────────────────────────────────────────
        // Elements can be text-only, or text + horizontal line underneath.
        // For "NAME:" the label and line sit on the same row.
        // For "SONG REQUEST:" / "DIETARY REQUIREMENTS:" the label is above
        // a full-width line with generous space for guest to write.
        const LINE_THICKNESS_MM = 0.25;
        const SONG_LINE_GAP_MM = p4Ext?.rsvpSongLineGapMm ?? 4;
        const DIETARY_LINE_GAP_MM = p4Ext?.rsvpDietaryLineGapMm ?? 4;
        const NAME_LINE_OFFSET_MM = p4Ext?.rsvpNameLineOffsetMm ?? 1;

        // Accent colour for tick boxes (accentHex comes from function parameter)
        const tickAccentHex = accentHex || '#c9a84c';

        // Per-field overrides from panel settings
        const rsvpFieldOverrides = (p4Ext as unknown as Record<string, unknown>)?.rsvpFields as
          Record<string, { presetId?: string; fontSizePt?: number; strokePx?: number; letterSpacingEm?: number }> | undefined;

        /** Build an effective preset for a postcard field, applying per-field overrides */
        function postcardPreset(
          fieldKey: string,
          basePreset: TypographyPresetSnapshot,
          defaultStroke: number,
        ): { preset: TypographyPresetSnapshot; strokePx: number } {
          const ov = rsvpFieldOverrides?.[fieldKey];
          // If a preset ID is specified, look it up from the presets map
          let preset = basePreset;
          if (ov?.presetId) {
            const byId = effectiveState.typography_presets[ov.presetId];
            if (byId) {
              preset = byId;
            }
          }
          return {
            preset: {
              ...preset,
              ...(ov?.fontSizePt != null ? { font_size_pt: ov.fontSizePt } : {}),
              ...(ov?.letterSpacingEm != null ? { letter_spacing_em: ov.letterSpacingEm } : {}),
            },
            strokePx: ov?.strokePx ?? defaultStroke,
          };
        }

        // Default stroke values are halved because typoStyles applies a 2× render
        // multiplier for responsive slider feedback at small text sizes.
        const nameField = postcardPreset('name', tickPreset, 0.15);
        const tickAcceptField = postcardPreset('tick_accept', tickPreset, 0.15);
        const tickDeclineField = postcardPreset('tick_decline', tickPreset, 0.15);
        const songField = postcardPreset('song', tickPreset, 0.15);
        const dietaryField = postcardPreset('dietary', tickPreset, 0.15);
        const returnAddrField = postcardPreset('return_addr', returnAddrPreset, 0.2);

        // Tick box size: match cap-height of tick accept preset
        const tickFontMm = tickAcceptField.preset.font_size_pt * PT_TO_MM;
        const tickBoxMm = tickFontMm * 1.1;
        const tickTextIndent = tickBoxMm + 2;

        interface LeftEl {
          key: string; text: string; preset: TypographyPresetSnapshot;
          heightMm: number; align?: 'left' | 'center' | 'right';
          colorHex?: string; strokePx?: number;
          lineStyle?: 'inline' | 'below';
          lineGapMm?: number;
          tickBox?: boolean;
        }
        const leftStack: LeftEl[] = [];

        // 1. Heading (font controlled via FieldConfigRow DB field)
        leftStack.push({
          key: 'heading', text: rsvpHeadingText, preset: titlePreset,
          heightMm: lineH(titlePreset), align: 'left', colorHex: headingColorHex,
          strokePx: 0.2,
        });

        // 2. Body text (font controlled via FieldConfigRow DB field)
        if (rsvpDateText) {
          const bodyLineCount = rsvpDateText.split('\n').length;
          leftStack.push({
            key: 'body', text: rsvpDateText, preset: bodyPreset,
            heightMm: lineH(bodyPreset, bodyLineCount), align: 'left',
            strokePx: 0.15,
          });
        }

        // 3. Name line — "NAME(S):" with inline rule
        leftStack.push({
          key: 'name', text: 'NAME(S):', preset: nameField.preset,
          heightMm: lineH(nameField.preset), align: 'left', lineStyle: 'inline',
          strokePx: nameField.strokePx,
        });

        // 4-5. Tick options — accent-coloured boxes, individually configurable
        leftStack.push({
          key: 'tick_accept', text: 'Would love to attend', preset: tickAcceptField.preset,
          heightMm: lineH(tickAcceptField.preset), align: 'left', tickBox: true,
          strokePx: tickAcceptField.strokePx,
        });
        leftStack.push({
          key: 'tick_decline', text: 'Declines with regret', preset: tickDeclineField.preset,
          heightMm: lineH(tickDeclineField.preset), align: 'left', tickBox: true,
          strokePx: tickDeclineField.strokePx,
        });

        // 6. Song request (optional) — label above a full-width line
        if (rsvpState.showSongRequest) {
          leftStack.push({
            key: 'song', text: 'Song request:', preset: songField.preset,
            heightMm: lineH(songField.preset) + SONG_LINE_GAP_MM + LINE_THICKNESS_MM,
            align: 'left', lineStyle: 'below', strokePx: songField.strokePx,
            lineGapMm: SONG_LINE_GAP_MM,
          });
        }

        // 7. Dietary requirements (optional) — label above a full-width line
        if (rsvpState.showDietaryReqs) {
          leftStack.push({
            key: 'dietary', text: 'Dietary requirements:', preset: dietaryField.preset,
            heightMm: lineH(dietaryField.preset) + DIETARY_LINE_GAP_MM + LINE_THICKNESS_MM,
            align: 'left', lineStyle: 'below', strokePx: dietaryField.strokePx,
            lineGapMm: DIETARY_LINE_GAP_MM,
          });
        }

        // Compute left side total + centre vertically
        const leftTotalGaps = gap * (leftStack.length - 1);
        const leftTotalH = leftStack.reduce((sum, el) => sum + el.heightMm, 0) + leftTotalGaps;
        let leftY = panel4.safe_top_mm + (p4SafeHeight - leftTotalH) / 2;

        for (const el of leftStack) {
          const halfLeading = el.preset.font_size_pt * PT_TO_MM
            * (el.preset.line_height_ratio - 1) / 2;

          // For tick-box items, indent the text to make room for the box
          const textX = el.tickBox ? pc.left_area_x_mm + tickTextIndent : pc.left_area_x_mm;
          const textW = el.tickBox ? pc.left_area_width_mm - tickTextIndent : pc.left_area_width_mm;

          rsvpFields.push(makeTextField(
            `panel_4_rsvp_${el.key}`, el.text, el.preset,
            textX,
            Math.round((leftY - halfLeading) * 100) / 100,
            textW,
            {
              resolved_text_align: el.align || 'left',
              ...(el.colorHex ? { resolved_color_hex: el.colorHex } : {}),
              resolved_stroke_weight_px: el.strokePx ?? 0,
            },
          ));

          // Add tick box asset (accent-coloured square)
          if (el.tickBox) {
            const boxY = leftY + (lineH(el.preset) - tickBoxMm) / 2; // vertically centred on text line
            rsvpAssets.push({
              slot_key: `panel_4_rsvp_${el.key}_box`,
              asset_url: '',
              resolved_x_mm: pc.left_area_x_mm,
              resolved_y_mm: boxY,
              resolved_width_mm: tickBoxMm,
              resolved_height_mm: tickBoxMm,
              resolved_opacity: 1,
              resolved_z_index: 10,
              accent_tint_hex: tickAccentHex,
            });
          }

          // Add horizontal rule asset
          if (el.lineStyle === 'inline') {
            // Inline line: starts close after "NAME(S):" text, runs to edge
            const labelWidthMm = 18 + NAME_LINE_OFFSET_MM; // text width + configurable gap
            rsvpAssets.push({
              slot_key: `panel_4_rsvp_${el.key}_line`,
              asset_url: '',
              resolved_x_mm: pc.left_area_x_mm + labelWidthMm,
              resolved_y_mm: leftY + lineH(el.preset) - 0.5,
              resolved_width_mm: pc.left_area_width_mm - labelWidthMm,
              resolved_height_mm: LINE_THICKNESS_MM,
              resolved_opacity: 0.6,
              resolved_z_index: 10,
              accent_tint_hex: null,
            });
          } else if (el.lineStyle === 'below') {
            // Below line: full-width under the label text — gap is per-field configurable
            const belowGap = el.lineGapMm ?? 4;
            rsvpAssets.push({
              slot_key: `panel_4_rsvp_${el.key}_line`,
              asset_url: '',
              resolved_x_mm: pc.left_area_x_mm,
              resolved_y_mm: leftY + lineH(el.preset) + belowGap,
              resolved_width_mm: pc.left_area_width_mm,
              resolved_height_mm: LINE_THICKNESS_MM,
              resolved_opacity: 0.6,
              resolved_z_index: 10,
              accent_tint_hex: null,
            });
          }

          leftY += el.heightMm + gap;
        }

        // ── Right side: return address ───────────────────────────────
        // Uses per-field overrides from panel settings
        const addrPresetOverride = returnAddrField.preset;
        const addrStrokePx = returnAddrField.strokePx;
        if (rsvpState.returnAddress) {
          const addrLines = rsvpState.returnAddress.split('\n');
          const addrH = lineH(addrPresetOverride, addrLines.length);
          const addrY = panel4.safe_top_mm + (p4SafeHeight - addrH) / 2;
          const halfLeading = addrPresetOverride.font_size_pt * PT_TO_MM
            * (addrPresetOverride.line_height_ratio - 1) / 2;

          rsvpFields.push(makeTextField(
            'panel_4_rsvp_return_address', rsvpState.returnAddress, addrPresetOverride,
            pc.right_area_x_mm,
            Math.round((addrY - halfLeading) * 100) / 100,
            pc.right_area_width_mm,
            {
              resolved_text_align: 'left',
              resolved_color_hex: '#000000',
              resolved_stroke_weight_px: addrStrokePx,
            },
          ));
        }

        // ── Fixed elements ───────────────────────────────────────────

        // Vertical divider line
        rsvpAssets.push({
          slot_key: 'panel_4_divider',
          asset_url: '',
          resolved_x_mm: pc.divider_x_mm,
          resolved_y_mm: panel4.safe_top_mm + 15,
          resolved_width_mm: 0.3,
          resolved_height_mm: p4SafeHeight - 30,
          resolved_opacity: 0.4,
          resolved_z_index: 10,
          accent_tint_hex: null,
        });

        // Stamp marker (top-right, dashed outline)
        rsvpAssets.push({
          slot_key: 'panel_4_stamp_marker',
          asset_url: '',
          resolved_x_mm: pc.stamp.x_mm,
          resolved_y_mm: panel4.safe_top_mm + pc.stamp.y_mm_offset,
          resolved_width_mm: pc.stamp.width_mm,
          resolved_height_mm: pc.stamp.height_mm,
          resolved_opacity: 0.3,
          resolved_z_index: 10,
          accent_tint_hex: null,
        });

        // Perforation line at panel top boundary
        const bleedMm = effectiveState.product_template.bleed_mm;
        rsvpAssets.push({
          slot_key: 'panel_4_perforation',
          asset_url: '',
          resolved_x_mm: -bleedMm,
          resolved_y_mm: panel4.y_start_mm,
          resolved_width_mm: cardWidthMm + bleedMm * 2,
          resolved_height_mm: pc.perforation.height_mm,
          resolved_opacity: 1,
          resolved_z_index: 20,
          accent_tint_hex: null,
        });
      }
    }
  }

  // =========================================================================
  // Assets: all front-side slots
  // =========================================================================

  const resolvedAssets: ResolvedAsset[] = effectiveState.assets
    .filter((a) => a.side === 'front')
    .map((asset) => resolveAsset(asset, accentHex, effectiveState.accent_rules));

  // =========================================================================
  // Combine
  // =========================================================================

  const allFieldsRaw = [...resolvedFields, ...rsvpFields];
  const allAssetsRaw = [...resolvedAssets, ...rsvpAssets];

  // =========================================================================
  // Validation: clamp fields + panel-scoped assets to safe zones
  // Pure post-processing — does not modify upstream resolver logic.
  // Violations are informational only (collected but not returned yet).
  // =========================================================================

  const violations: ClampViolation[] = [];

  // 1. Build field_key → panel map
  const fieldPanelMap: Record<string, PanelDefinition> = {};

  // DB fields: map field_key → PANEL_MAP[field.section]
  for (const f of effectiveState.fields) {
    const panel = PANEL_MAP[f.section];
    if (panel) fieldPanelMap[f.field_key] = panel;
  }
  // RSVP fields: keys starting with "panel_4_" → panel_4
  for (const f of rsvpFields) {
    if (f.field_key.startsWith('panel_4_')) {
      fieldPanelMap[f.field_key] = PANEL_MAP['panel_4'];
    }
  }

  // 2. Validate and clamp fields (immutable — new array)
  const validatedFields: ResolvedField[] = allFieldsRaw.map((field) => {
    const panel = fieldPanelMap[field.field_key];
    if (!panel) return field;

    const fieldHeightMm = estimateFieldHeightMm(
      field.resolved_font_size_pt,
      field.resolved_line_height_ratio,
      field.resolved_lines.length,
    );

    const result = validateAndClampField(
      field.field_key,
      field.resolved_y_mm,
      fieldHeightMm,
      panel,
    );

    if (result.violation) {
      violations.push(result.violation);
    }

    if (result.y_mm !== field.resolved_y_mm) {
      return { ...field, resolved_y_mm: result.y_mm };
    }
    return field;
  });

  // 3. Validate and clamp panel-scoped assets (immutable — new array)
  // Skip: full-artboard assets (background, decoration), perforation, no panel prefix
  const validatedAssets: ResolvedAsset[] = allAssetsRaw.map((asset) => {
    // Skip full-artboard assets by slot_key content
    if (
      asset.slot_key.includes('background') ||
      asset.slot_key.includes('decoration') ||
      asset.slot_key.includes('perforation')
    ) {
      return asset;
    }

    // Skip assets without panel prefix (getPanelForAsset returns null)
    const panel = getPanelForAsset(asset.slot_key);
    if (!panel) return asset;

    const result = validateAndClampField(
      asset.slot_key,
      asset.resolved_y_mm,
      asset.resolved_height_mm,
      panel,
    );

    if (result.violation) {
      violations.push(result.violation);
    }

    if (result.y_mm !== asset.resolved_y_mm) {
      return { ...asset, resolved_y_mm: result.y_mm };
    }
    return asset;
  });

  // Violations logged for development — not returned or persisted
  if (violations.length > 0) {
    console.warn(
      `[resolveConcertinaLayout] ${violations.length} clamp violation(s):`,
      violations.map((v) => `${v.field_key} in ${v.panel_key}: ${v.reason} (${v.original_y_mm}→${v.clamped_y_mm})`),
    );
  }

  // =========================================================================
  // Sort and return
  // =========================================================================

  const sortedFields = validatedFields.sort((a, b) => a.resolved_y_mm - b.resolved_y_mm);

  return {
    front: {
      fields: sortedFields,
      assets: validatedAssets,
      timelineBlock,
    },
    autoTwoColumn: undefined,
  };
}
