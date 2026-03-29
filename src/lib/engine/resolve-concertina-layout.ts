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
  resolveTimelineLayout,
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
export async function resolveConcertinaLayout(
  effectiveState: EffectiveTemplateState,
  customerValues: CustomerFieldValues,
  accentHex: string | null,
): Promise<ResolvedLayout> {
  const cardWidthMm = effectiveState.product_template.width_mm;

  // Build accent field lookup from accent rules
  const accentFieldKeys = new Set(
    effectiveState.accent_rules
      .filter((r) => r.target_type === 'field_text')
      .map((r) => r.target_ref),
  );

  // =========================================================================
  // Panels 1 + 2: DB-defined fields
  // =========================================================================

  // Panels 1, 2 & 4: auto-stack DB fields with gap, vertically centred
  // Panel 3: mixed (timeline code-computed + guest info DB) — keep original Y positions
  const autoStackPanelKeys = new Set([PANELS[0].key, PANELS[1].key, PANELS[3].key]);
  const allDbPanelKeys = new Set([
    PANELS[0].key, PANELS[1].key, PANELS[2].key, PANELS[3].key,
  ]);

  // Resolve all front-side DB fields
  let rawResolvedFields: ResolvedField[] = effectiveState.fields
    .filter((f) => f.side === 'front' && allDbPanelKeys.has(f.section))
    .flatMap((field) =>
      resolveField(field, customerValues, cardWidthMm, accentHex, accentFieldKeys),
    );

  // ── Panel 1: combine date + venue into "DD.MM.YY | Venue Name" ──
  const dateField = rawResolvedFields.find((f) => f.field_key === 'event_date');
  const venueField = rawResolvedFields.find((f) => f.field_key === 'venue_name');
  if (dateField && venueField && venueField.rendered_text) {
    // Merge venue into date line with pipe separator
    const combined = `${dateField.rendered_text}  |  ${venueField.rendered_text}`;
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

  // Auto-stack: panels 1, 2 & 4 get vertical stacking with 5mm gap, centred
  const fieldGapMm = 5;

  // Build source-field lookup for section + metadata access
  const srcFieldMap = new Map(
    effectiveState.fields
      .filter((f) => f.side === 'front')
      .map((f) => [f.field_key, f]),
  );

  // Group resolved fields by panel section
  const fieldsByPanel: Record<string, ResolvedField[]> = {};
  for (const rf of rawResolvedFields) {
    const section = srcFieldMap.get(rf.field_key)?.section ?? 'panel_1';
    if (!fieldsByPanel[section]) fieldsByPanel[section] = [];
    fieldsByPanel[section].push(rf);
  }

  /** Estimate rendered height of a resolved field, accounting for paired_names custom spacing */
  function fieldHeightMm(field: ResolvedField): number {
    const src = srcFieldMap.get(field.field_key);
    if (field.field_type === 'paired_names' && src) {
      // Paired names: 3 lines with custom spacing (typically negative)
      const lineH = field.resolved_font_size_pt * PT_TO_MM * field.resolved_line_height_ratio;
      const spacingMm = src.names_line_spacing_mm ?? 0;
      // name1 line + spacing + connector line + spacing + name2 line
      return lineH + (spacingMm + lineH) * 2;
    }
    return estimateFieldHeightMm(
      field.resolved_font_size_pt,
      field.resolved_line_height_ratio,
      field.resolved_lines.length || 1,
    );
  }

  const resolvedFields: ResolvedField[] = [];

  for (const panel of PANELS) {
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

    // Auto-stack with gap, vertically centred in panel safe zone.
    // Fields sharing the same base Y position form a row (e.g. side-by-side columns).

    // Group into rows by original resolved_y_mm
    const rows: ResolvedField[][] = [];
    let lastRowY = -Infinity;
    for (const field of panelFields) {
      if (Math.abs(field.resolved_y_mm - lastRowY) < 1) {
        // Same row as previous field (within 1mm)
        rows[rows.length - 1].push(field);
      } else {
        rows.push([field]);
        lastRowY = field.resolved_y_mm;
      }
    }

    // Calculate row heights (tallest field in each row)
    const rowHeights = rows.map((row) =>
      Math.max(...row.map((f) => fieldHeightMm(f))),
    );

    const totalGap = fieldGapMm * (rows.length - 1);
    const totalHeight = rowHeights.reduce((a, b) => a + b, 0) + totalGap;
    const safeHeight = panel.safe_bottom_mm - panel.safe_top_mm;
    const blockTopMm = panel.safe_top_mm + (safeHeight - totalHeight) / 2;

    // Assign Y positions row by row
    let yMm = blockTopMm;
    for (let i = 0; i < rows.length; i++) {
      for (const field of rows[i]) {
        resolvedFields.push({
          ...field,
          resolved_y_mm: Math.round(yMm * 100) / 100,
        });
      }
      yMm += rowHeights[i] + fieldGapMm;
    }
  }

  // =========================================================================
  // Panel 3: Timeline (code-computed, horizontal layout)
  // =========================================================================

  const timelineFields: ResolvedField[] = [];
  const timelineAssets: ResolvedAsset[] = [];

  const timelineEvents = parseTimelineEvents(customerValues);

  if (timelineEvents.length > 0) {
    const layout = resolveTimelineLayout(timelineEvents, TIMELINE_CONFIG);

    // Resolve typography presets for title and time — must exist
    const titlePreset = findPresetByName(effectiveState.typography_presets, TIMELINE_CONFIG.typography.titlePresetName);
    const timePreset = findPresetByName(effectiveState.typography_presets, TIMELINE_CONFIG.typography.timePresetName);

    if (!titlePreset || !timePreset) {
      console.warn(
        `[resolveConcertinaLayout] Missing timeline typography preset(s):` +
        ` title="${TIMELINE_CONFIG.typography.titlePresetName}" (${titlePreset ? 'ok' : 'MISSING'}),` +
        ` time="${TIMELINE_CONFIG.typography.timePresetName}" (${timePreset ? 'ok' : 'MISSING'})`,
      );
    }

    if (titlePreset && timePreset) {
      for (const item of layout.items) {
        // A. Icon asset — positioned per-cell horizontally
        timelineAssets.push({
          slot_key: `panel_3_timeline_icon_${item.index}`,
          asset_url: '', // placeholder — icon loading deferred
          resolved_x_mm: item.icon_x_mm,
          resolved_y_mm: item.icon_y_mm,
          resolved_width_mm: item.icon_size_mm,
          resolved_height_mm: item.icon_size_mm,
          resolved_opacity: 1,
          resolved_z_index: 10,
          accent_tint_hex: null,
        });

        // B. Title field — horizontally positioned, centre-aligned
        // Apply 0.85 opacity via hex alpha for lighter visual weight
        timelineFields.push({
          field_key: `timeline_title_${item.index}`,
          field_type: 'text',
          raw_value: item.title,
          rendered_text: item.title,
          resolved_font_family: titlePreset.font_family,
          resolved_font_size_pt: item.title_font_size_pt,
          resolved_font_weight: titlePreset.font_weight,
          resolved_font_style: titlePreset.font_style,
          resolved_letter_spacing_em: item.tracking_em,
          resolved_line_height_ratio: titlePreset.line_height_ratio,
          resolved_text_transform: titlePreset.text_transform,
          resolved_text_align: 'center',
          resolved_color_hex: applyHexAlpha(titlePreset.color_hex, 0.85),
          resolved_x_mm: item.title_x_mm,
          resolved_y_mm: item.title_y_mm,
          resolved_width_mm: item.title_width_mm,
          resolved_lines: [item.title],
          auto_fit_applied: item.scale < 1,
          auto_fit_scale: item.scale,
        });

        // C. Time field — horizontally positioned, centre-aligned
        // Apply 0.65 opacity via hex alpha — time is secondary information
        timelineFields.push({
          field_key: `timeline_time_${item.index}`,
          field_type: 'text',
          raw_value: item.time,
          rendered_text: item.time,
          resolved_font_family: timePreset.font_family,
          resolved_font_size_pt: item.time_font_size_pt,
          resolved_font_weight: timePreset.font_weight,
          resolved_font_style: timePreset.font_style,
          resolved_letter_spacing_em: TIMELINE_CONFIG.timeTrackingEm,
          resolved_line_height_ratio: timePreset.line_height_ratio,
          resolved_text_transform: timePreset.text_transform,
          resolved_text_align: 'center',
          resolved_color_hex: applyHexAlpha(timePreset.color_hex, 0.65),
          resolved_x_mm: item.time_x_mm,
          resolved_y_mm: item.time_y_mm,
          resolved_width_mm: item.time_width_mm,
          resolved_lines: [item.time],
          auto_fit_applied: item.scale < 1,
          auto_fit_scale: item.scale,
        });
      }

      // D. Divider line between timeline and guest info
      const divCfg = TIMELINE_CONFIG.divider;
      const divWidthMm = cardWidthMm * divCfg.widthFraction;
      timelineAssets.push({
        slot_key: 'panel_3_divider',
        asset_url: '',
        resolved_x_mm: (cardWidthMm - divWidthMm) / 2,
        resolved_y_mm: layout.dividerYMm,
        resolved_width_mm: divWidthMm,
        resolved_height_mm: divCfg.heightMm,
        resolved_opacity: divCfg.opacity,
        resolved_z_index: divCfg.zIndex,
        accent_tint_hex: null,
      });
    }
  }

  // =========================================================================
  // Panel 4: RSVP (code-computed)
  // =========================================================================

  const rsvpFields: ResolvedField[] = [];
  const rsvpAssets: ResolvedAsset[] = [];

  const rsvpState = parseRsvpState(customerValues);
  const panel4 = PANELS[3]; // panel_4

  // Only render RSVP content if there's meaningful state
  const hasRsvpContent =
    (rsvpState.mode === 'online' && rsvpState.url && isValidQrUrl(rsvpState.url)) ||
    (rsvpState.mode === 'postcard' && rsvpState.options.some((o) => o.length > 0));

  if (hasRsvpContent) {
    const bodyPreset = findPresetByName(effectiveState.typography_presets, RSVP_CONFIG.typography.bodyPresetName);
    const tickPreset = findPresetByName(effectiveState.typography_presets, RSVP_CONFIG.typography.tickPresetName);
    const returnAddrPreset = findPresetByName(effectiveState.typography_presets, RSVP_CONFIG.typography.returnAddressPresetName);

    if (!bodyPreset || !tickPreset || !returnAddrPreset) {
      console.warn(
        `[resolveConcertinaLayout] Missing RSVP typography preset(s):` +
        ` body="${RSVP_CONFIG.typography.bodyPresetName}" (${bodyPreset ? 'ok' : 'MISSING'}),` +
        ` tick="${RSVP_CONFIG.typography.tickPresetName}" (${tickPreset ? 'ok' : 'MISSING'}),` +
        ` returnAddr="${RSVP_CONFIG.typography.returnAddressPresetName}" (${returnAddrPreset ? 'ok' : 'MISSING'})`,
      );
    }

    if (bodyPreset && tickPreset && returnAddrPreset) {
      if (rsvpState.mode === 'online') {
        // -----------------------------------------------------------------
        // Online mode: QR code + label
        // -----------------------------------------------------------------
        const qrCfg = RSVP_CONFIG.online;
        const qrYMm = panel4.safe_bottom_mm - qrCfg.placement.bottom_offset_mm - qrCfg.qrSizeMm;
        const qrXMm = (cardWidthMm - qrCfg.qrSizeMm) / 2;

        // Guard: QR must fit within panel safe zone
        if (qrYMm >= panel4.safe_top_mm) {
          // Generate QR data URL
          try {
            const qrDataUrl = await generateQrDataUrl(rsvpState.url);
            rsvpAssets.push({
              slot_key: 'panel_4_qr',
              asset_url: qrDataUrl,
              resolved_x_mm: qrXMm,
              resolved_y_mm: qrYMm,
              resolved_width_mm: qrCfg.qrSizeMm,
              resolved_height_mm: qrCfg.qrSizeMm,
              resolved_opacity: 1,
              resolved_z_index: 10,
              accent_tint_hex: null,
            });
          } catch {
            // QR generation failed — skip QR asset only, label still renders
          }

          // Label above QR — skip if it would cross safe zone top
          const labelHeightMm = estimateFieldHeightMm(
            bodyPreset.font_size_pt, bodyPreset.line_height_ratio, 1,
          );
          const labelYMm = qrYMm - qrCfg.qrGapAboveMm - labelHeightMm;
          const labelWidthMm = qrCfg.label_width_mm;

          if (labelYMm >= panel4.safe_top_mm) {
            rsvpFields.push({
              field_key: 'panel_4_rsvp_label',
              field_type: 'text',
              raw_value: rsvpState.url,
              rendered_text: 'Scan to RSVP',
              resolved_font_family: bodyPreset.font_family,
              resolved_font_size_pt: bodyPreset.font_size_pt,
              resolved_font_weight: bodyPreset.font_weight,
              resolved_font_style: bodyPreset.font_style,
              resolved_letter_spacing_em: bodyPreset.letter_spacing_em,
              resolved_line_height_ratio: bodyPreset.line_height_ratio,
              resolved_text_transform: bodyPreset.text_transform,
              resolved_text_align: 'center',
              resolved_color_hex: bodyPreset.color_hex,
              resolved_x_mm: (cardWidthMm - labelWidthMm) / 2,
              resolved_y_mm: labelYMm,
              resolved_width_mm: labelWidthMm,
              resolved_lines: ['Scan to RSVP'],
              auto_fit_applied: false,
              auto_fit_scale: 1,
            });
          }
        }
      } else {
        // -----------------------------------------------------------------
        // Postcard mode: options, name line, return address, stamp, perforation
        // -----------------------------------------------------------------
        const pc = RSVP_CONFIG.postcard;

        // Tick-box options
        let optionYMm = panel4.safe_top_mm + pc.options_top_offset_mm;
        const nonEmptyOptions = rsvpState.options.filter((o) => o.length > 0);

        const optionHeightMm = estimateFieldHeightMm(
          tickPreset.font_size_pt, tickPreset.line_height_ratio, 1,
        );

        // Compute bottom boundary: return address is bottom-anchored,
        // so top-down content (options + name) must not collide.
        // Reserve space for return address if present.
        const returnAddrReserveMm = rsvpState.returnAddress
          ? pc.return_address_bottom_offset_mm + estimateFieldHeightMm(
              returnAddrPreset.font_size_pt,
              returnAddrPreset.line_height_ratio,
              rsvpState.returnAddress.split('\n').length,
            ) + 4 // 4mm buffer between name line and return address
          : 0;
        const contentBottomLimit = panel4.safe_bottom_mm - returnAddrReserveMm;

        for (let i = 0; i < nonEmptyOptions.length; i++) {
          // Skip if this option would overflow into reserved space
          if (optionYMm + optionHeightMm > contentBottomLimit) break;

          rsvpFields.push({
            field_key: `panel_4_rsvp_option_${i}`,
            field_type: 'text',
            raw_value: nonEmptyOptions[i],
            rendered_text: `☐ ${nonEmptyOptions[i]}`,
            resolved_font_family: tickPreset.font_family,
            resolved_font_size_pt: tickPreset.font_size_pt,
            resolved_font_weight: tickPreset.font_weight,
            resolved_font_style: tickPreset.font_style,
            resolved_letter_spacing_em: tickPreset.letter_spacing_em,
            resolved_line_height_ratio: tickPreset.line_height_ratio,
            resolved_text_transform: tickPreset.text_transform,
            resolved_text_align: tickPreset.text_align,
            resolved_color_hex: tickPreset.color_hex,
            resolved_x_mm: pc.option_x_mm,
            resolved_y_mm: optionYMm,
            resolved_width_mm: pc.option_width_mm,
            resolved_lines: [`☐ ${nonEmptyOptions[i]}`],
            auto_fit_applied: false,
            auto_fit_scale: 1,
          });

          optionYMm += optionHeightMm + pc.option_gap_mm;
        }

        // Name line (below last option) — skip if would overflow
        const nameYMm = optionYMm + pc.name_line_gap_mm;
        if (nameYMm + optionHeightMm <= contentBottomLimit) {
          rsvpFields.push({
            field_key: 'panel_4_rsvp_name_line',
            field_type: 'text',
            raw_value: '',
            rendered_text: 'Name: ___________________________',
            resolved_font_family: tickPreset.font_family,
            resolved_font_size_pt: tickPreset.font_size_pt,
            resolved_font_weight: tickPreset.font_weight,
            resolved_font_style: tickPreset.font_style,
            resolved_letter_spacing_em: tickPreset.letter_spacing_em,
            resolved_line_height_ratio: tickPreset.line_height_ratio,
            resolved_text_transform: 'none',
            resolved_text_align: tickPreset.text_align,
            resolved_color_hex: tickPreset.color_hex,
            resolved_x_mm: pc.option_x_mm,
            resolved_y_mm: nameYMm,
            resolved_width_mm: pc.option_width_mm,
            resolved_lines: ['Name: ___________________________'],
            auto_fit_applied: false,
            auto_fit_scale: 1,
          });
        }

        // Return address (bottom of safe zone)
        if (rsvpState.returnAddress) {
          const returnAddrLines = rsvpState.returnAddress.split('\n');
          const returnAddrHeightMm = estimateFieldHeightMm(
            returnAddrPreset.font_size_pt, returnAddrPreset.line_height_ratio, returnAddrLines.length,
          );
          const returnAddrYMm = panel4.safe_bottom_mm - pc.return_address_bottom_offset_mm - returnAddrHeightMm;
          const returnAddrWidthMm = pc.return_address_width_mm;

          rsvpFields.push({
            field_key: 'panel_4_rsvp_return_address',
            field_type: 'text',
            raw_value: rsvpState.returnAddress,
            rendered_text: rsvpState.returnAddress,
            resolved_font_family: returnAddrPreset.font_family,
            resolved_font_size_pt: returnAddrPreset.font_size_pt,
            resolved_font_weight: returnAddrPreset.font_weight,
            resolved_font_style: returnAddrPreset.font_style,
            resolved_letter_spacing_em: returnAddrPreset.letter_spacing_em,
            resolved_line_height_ratio: returnAddrPreset.line_height_ratio,
            resolved_text_transform: returnAddrPreset.text_transform,
            resolved_text_align: 'center',
            resolved_color_hex: returnAddrPreset.color_hex,
            resolved_x_mm: (cardWidthMm - returnAddrWidthMm) / 2,
            resolved_y_mm: returnAddrYMm,
            resolved_width_mm: returnAddrWidthMm,
            resolved_lines: returnAddrLines,
            auto_fit_applied: false,
            auto_fit_scale: 1,
          });
        }

        // Stamp marker asset (top-right inside safe zone)
        rsvpAssets.push({
          slot_key: 'panel_4_stamp_marker',
          asset_url: '', // placeholder — stamp artwork deferred
          resolved_x_mm: pc.stamp.x_mm,
          resolved_y_mm: panel4.safe_top_mm + pc.stamp.y_mm_offset,
          resolved_width_mm: pc.stamp.width_mm,
          resolved_height_mm: pc.stamp.height_mm,
          resolved_opacity: 0.3,
          resolved_z_index: 10,
          accent_tint_hex: null,
        });

        // Perforation line at panel top boundary — spans full width including bleed
        const bleedMm = effectiveState.product_template.bleed_mm;
        rsvpAssets.push({
          slot_key: 'panel_4_perforation',
          asset_url: '', // style handled in renderer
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

  const allFieldsRaw = [...resolvedFields, ...timelineFields, ...rsvpFields];
  const allAssetsRaw = [...resolvedAssets, ...timelineAssets, ...rsvpAssets];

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
  // Timeline fields: keys starting with "timeline_" → panel_3
  for (const f of timelineFields) {
    if (f.field_key.startsWith('timeline_')) {
      fieldPanelMap[f.field_key] = PANEL_MAP['panel_3'];
    }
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
    },
  };
}
