/**
 * TC3 — Resolved Layout Builder
 *
 * Computes the final rendering state (Layer 3) from the effective template
 * state (Layer 2) and customer field values (Layer 1).
 *
 * This output is frozen into the personalisation snapshot and is sufficient
 * to reproduce the exact print output without any other data.
 *
 * Pure function — no DOM, no side effects, no database access.
 */

import { autoFitFontSize, PT_TO_MM } from './auto-fit';
import {
  parseRepeaterItems,
  parseQrState,
  generateQrDataUrl,
  DEFAULT_REVERSE_CONFIG,
  clampOffset,
  type ReverseContentConfig,
} from './reverse-config';
import type {
  EffectiveTemplateState,
  EffectiveFieldDefinition,
  EffectiveAccentRule,
  CustomerFieldValues,
  PairedNamesValue,
  ResolvedLayout,
  ResolvedSide,
  ResolvedField,
  ResolvedAsset,
} from '../types/schema';

/**
 * Computes the resolved layout from effective state and customer values.
 *
 * @param effectiveState - Layer 2: merged template state
 * @param customerValues - Layer 1: customer field values
 * @param accentHex - The customer's selected accent colour (resolved hex)
 * @returns ResolvedLayout with front (and optionally back) sides
 */
export async function resolveLayout(
  effectiveState: EffectiveTemplateState,
  customerValues: CustomerFieldValues,
  accentHex: string | null,
): Promise<ResolvedLayout> {
  const cardWidthMm = effectiveState.product_template.width_mm;

  // Resolve front side (skip hidden/removed fields)
  const frontFieldArrays = await Promise.all(
    effectiveState.fields
      .filter((f) => f.side === 'front' && !f.is_hidden && !f.is_removed)
      .map((field) =>
        resolveField(field, customerValues, cardWidthMm, accentHex)
      )
  );
  const frontFields = frontFieldArrays.flat();

  const frontAssets = effectiveState.assets
    .filter((a) => a.side === 'front')
    .map((asset) => resolveAsset(asset, accentHex, effectiveState.accent_rules));

  const front: ResolvedSide = {
    fields: frontFields,
    assets: frontAssets,
  };

  // Resolve back side when reverse content (repeater items or valid QR) exists
  const reverseItems = parseRepeaterItems(customerValues);
  const qrState = parseQrState(customerValues);
  if (reverseItems.length > 0 || (qrState.enabled && !!qrState.url)) {
    const back = await resolveReverseSide(
      customerValues,
      effectiveState,
      accentHex,
      frontAssets,
    );
    if (back.fields.length > 0 || back.assets.length > 0) {
      return { front, back };
    }
  }

  return { front };
}

// =============================================================================
// FIELD RESOLUTION
// =============================================================================

export async function resolveField(
  field: EffectiveFieldDefinition,
  customerValues: CustomerFieldValues,
  cardWidthMm: number,
  accentHex: string | null,
): Promise<ResolvedField[]> {
  const isAccented = field.is_accent_colored && accentHex;
  const color = isAccented ? accentHex : field.typography.color_hex;

  const fieldWidthMm = (field.width_pct / 100) * cardWidthMm;
  const fieldXMm = field.x_center_mm != null
    ? field.x_center_mm - fieldWidthMm / 2
    : (cardWidthMm - fieldWidthMm) / 2;

  if (field.field_type === 'paired_names') {
    return resolvePairedNames(field, customerValues, cardWidthMm, color, fieldXMm, fieldWidthMm, accentHex);
  }

  const rawValue = customerValues[field.field_key] ?? field.default_value ?? '';
  const renderedText = resolveDisplayText(field, customerValues[field.field_key]);
  const typo = field.typography;

  const rawFittedPt = await autoFitFontSize(
    renderedText,
    typo.font_size_pt,
    field.max_font_size_pt, // font size override
    null, // unused
    field.width_pct,
    cardWidthMm,
    typo,
  );
  // Respect min_font_size_pt: when set, prevent auto-fit from shrinking below it
  const fittedPt = field.min_font_size_pt != null
    ? Math.max(rawFittedPt, field.min_font_size_pt)
    : rawFittedPt;
  const targetPt = field.max_font_size_pt ?? typo.font_size_pt;
  const autoFitApplied = fittedPt < targetPt;
  const autoFitScale = fittedPt / typo.font_size_pt;

  return [{
    field_key: field.field_key,
    field_type: field.field_type,
    raw_value: rawValue as string | PairedNamesValue,
    rendered_text: renderedText,
    resolved_font_family: typo.font_family,
    resolved_font_size_pt: fittedPt,
    resolved_font_weight: typo.font_weight,
    resolved_font_style: typo.font_style,
    resolved_letter_spacing_em: typo.letter_spacing_em,
    resolved_line_height_ratio: typo.line_height_ratio,
    resolved_text_transform: typo.text_transform,
    resolved_text_align: typo.text_align,
    resolved_color_hex: color,
    resolved_x_mm: fieldXMm,
    resolved_y_mm: field.y_position_mm,
    resolved_width_mm: fieldWidthMm,
    resolved_lines: renderedText.split('\n'),
    auto_fit_applied: autoFitApplied,
    auto_fit_scale: autoFitScale,
    resolved_stroke_weight_px: field.stroke_weight_px,
  }];
}

async function resolvePairedNames(
  field: EffectiveFieldDefinition,
  customerValues: CustomerFieldValues,
  cardWidthMm: number,
  color: string,
  fieldXMm: number,
  fieldWidthMm: number,
  accentHex: string | null,
): Promise<ResolvedField[]> {
  const pv = customerValues[field.field_key] as PairedNamesValue | undefined;
  const name1 = pv?.name1 || '';
  const name2 = pv?.name2 || '';
  const connector = pv?.connector ?? field.names_connector ?? '&';

  const nameTypo = field.typography;
  const connTypo = field.connector_typography ?? nameTypo;
  const targetNamePt = field.max_font_size_pt ?? nameTypo.font_size_pt;

  // Auto-fit against longest individual name (for 3-line stacked layout)
  // Cap shrink at 20% — beyond that, CSS word-wrap handles overflow
  const longerName = name1.length >= name2.length ? name1 : name2;
  const rawFittedStackedPt = await autoFitFontSize(
    longerName, nameTypo.font_size_pt, field.max_font_size_pt, null,
    field.width_pct, cardWidthMm, nameTypo,
  );
  const fittedStackedPt = Math.max(rawFittedStackedPt, targetNamePt * 0.8);

  // Determine one-line vs 3-line rendering
  let renderOnOneLine = field.names_on_one_line;
  let fittedNamePt = fittedStackedPt;

  if (field.names_on_one_line) {
    // Try one-line: measure the full combined text
    const fullText = `${name1} ${connector} ${name2}`;
    const fittedOneLinePt = await autoFitFontSize(
      fullText, nameTypo.font_size_pt, field.max_font_size_pt, null,
      field.width_pct, cardWidthMm, nameTypo,
    );
    const oneLineScale = fittedOneLinePt / targetNamePt;

    // Only allow one-line if shrink is within 20% (scale >= 0.8)
    if (oneLineScale >= 0.8) {
      fittedNamePt = fittedOneLinePt;
      renderOnOneLine = true;
    } else {
      // Names too long — fall back to 3-line stacked
      renderOnOneLine = false;
    }
  }

  const nameScale = fittedNamePt / targetNamePt;
  const fittedConnPt = field.connector_font_size_pt ?? connTypo.font_size_pt * nameScale;

  const rawValue: PairedNamesValue = { name1, name2, connector };
  const renderedText = `${name1} ${connector} ${name2}`;
  const autoFitApplied = fittedNamePt < targetNamePt;

  return [{
    field_key: field.field_key,
    field_type: field.field_type,
    raw_value: rawValue,
    rendered_text: renderedText,
    resolved_font_family: nameTypo.font_family,
    resolved_font_size_pt: fittedNamePt,
    resolved_font_weight: nameTypo.font_weight,
    resolved_font_style: nameTypo.font_style,
    resolved_letter_spacing_em: nameTypo.letter_spacing_em,
    resolved_line_height_ratio: nameTypo.line_height_ratio,
    resolved_text_transform: nameTypo.text_transform,
    resolved_text_align: nameTypo.text_align,
    resolved_color_hex: color,
    resolved_x_mm: fieldXMm,
    resolved_y_mm: field.y_position_mm,
    resolved_width_mm: fieldWidthMm,
    resolved_lines: [name1, connector, name2],
    auto_fit_applied: autoFitApplied,
    auto_fit_scale: fittedNamePt / targetNamePt,
    resolved_stroke_weight_px: field.stroke_weight_px,
    // Connector typography
    connector_font_family: connTypo.font_family,
    connector_font_size_pt: fittedConnPt,
    connector_font_weight: connTypo.font_weight,
    connector_font_style: connTypo.font_style,
    connector_letter_spacing_em: connTypo.letter_spacing_em,
    connector_text_transform: connTypo.text_transform,
    connector_color_hex: field.connector_is_accent_colored && accentHex ? accentHex : connTypo.color_hex,
    connector_is_accent_colored: field.connector_is_accent_colored,
    names_line_spacing_mm: field.names_line_spacing_mm ?? undefined,
    names_on_one_line: renderOnOneLine,
    names_on_two_lines: pv?.names_on_two_lines ?? false,
  }];
}

// =============================================================================
// ASSET RESOLUTION
// =============================================================================

export function resolveAsset(
  asset: { slot_key: string; asset_url: string; x_mm: number; y_mm: number; width_mm: number; height_mm: number; opacity: number; z_index: number; is_accent_tintable: boolean },
  accentHex: string | null,
  accentRules: EffectiveAccentRule[],
): ResolvedAsset {
  const tintRule = accentRules.find(
    (r) => r.target_type === 'asset_region' && r.target_ref === asset.slot_key
  );
  const tintHex = asset.is_accent_tintable && tintRule && accentHex
    ? accentHex
    : null;

  return {
    slot_key: asset.slot_key,
    asset_url: asset.asset_url,
    resolved_x_mm: asset.x_mm,
    resolved_y_mm: asset.y_mm,
    resolved_width_mm: asset.width_mm,
    resolved_height_mm: asset.height_mm,
    resolved_opacity: asset.opacity,
    resolved_z_index: asset.z_index,
    accent_tint_hex: tintHex,
  };
}

// =============================================================================
// REVERSE SIDE RESOLUTION
// =============================================================================

async function resolveReverseSide(
  customerValues: CustomerFieldValues,
  effectiveState: EffectiveTemplateState,
  accentHex: string | null,
  frontAssets: ResolvedAsset[],
  config: ReverseContentConfig = DEFAULT_REVERSE_CONFIG,
): Promise<ResolvedSide> {
  const spec = effectiveState.product_template;
  const cardWidthMm = spec.width_mm;
  const cardHeightMm = spec.height_mm;

  // Parse reverse content — repeater items and QR state
  const items = parseRepeaterItems(customerValues);
  const qr = parseQrState(customerValues);
  // QR only counts as content when enabled AND has a URL to encode
  const hasQr = qr.enabled && !!qr.url;

  // Return early only when no items AND no valid QR
  if (items.length === 0 && !hasQr) {
    return { fields: [], assets: [] };
  }

  // Background toggle: default ON
  const bgRaw = customerValues['reverse_background_enabled'];
  const backgroundEnabled = bgRaw !== 'false';
  const assets: ResolvedAsset[] = backgroundEnabled ? [...frontAssets] : [];

  // When QR has content, shrink effective safe zone bottom for repeater
  const qrHeightMm = hasQr ? (config.qrConfig.sizeMm + config.qrConfig.gapAboveMm) : 0;
  const effectiveBottomPct = config.safeZoneBottomPct - (qrHeightMm / cardHeightMm) * 100;

  // Build resolved fields from repeater items (if any)
  const fields: ResolvedField[] = [];

  if (items.length > 0) {
    // Read vertical offset
    const offsetRaw = customerValues['reverse_vertical_offset_mm'];
    const userOffsetMm = typeof offsetRaw === 'string' ? parseFloat(offsetRaw) || 0 : 0;

    // Compute block dimensions
    const blockWidthMm = (config.blockWidthPct / 100) * cardWidthMm;
    const blockXMm = (cardWidthMm - blockWidthMm) / 2;

    // Estimate block height to position it
    const headerHeightMm = config.headerTypography.fontSizePt * PT_TO_MM * config.headerTypography.lineHeightRatio;
    const bodyHeightMm = config.bodyTypography.fontSizePt * PT_TO_MM * config.bodyTypography.lineHeightRatio;
    const itemHeightMm = headerHeightMm + config.headerBodyGapMm + bodyHeightMm;
    const totalBlockHeightMm = items.length * itemHeightMm + (items.length - 1) * config.itemGapMm;

    // Centre in effective safe zone + user offset, clamped
    const safeTopMm = (config.safeZoneTopPct / 100) * cardHeightMm;
    const effectiveBottomMm = (effectiveBottomPct / 100) * cardHeightMm;
    const safeCentreMm = (safeTopMm + effectiveBottomMm) / 2;
    const blockHeightPct = (totalBlockHeightMm / cardHeightMm) * 100;

    // Clamp using effective bottom (accounts for QR space)
    const effectiveConfig = { ...config, safeZoneBottomPct: effectiveBottomPct };
    const clampedOffset = clampOffset(userOffsetMm, blockHeightPct, cardHeightMm, effectiveConfig);

    const blockCentreMm = safeCentreMm + clampedOffset;
    const blockTopMm = blockCentreMm - totalBlockHeightMm / 2;

    let yMm = blockTopMm;

    const headerColor = config.headerTypography.useAccentColour && accentHex
      ? accentHex
      : config.bodyTypography.colorHex;

    items.forEach((item, idx) => {
      // Header field
      fields.push({
        field_key: `reverse_header_${idx}`,
        field_type: 'text',
        raw_value: item.header,
        rendered_text: item.header,
        resolved_font_family: config.headerTypography.fontFamily,
        resolved_font_size_pt: config.headerTypography.fontSizePt,
        resolved_font_weight: config.headerTypography.fontWeight,
        resolved_font_style: config.headerTypography.fontStyle,
        resolved_letter_spacing_em: config.headerTypography.letterSpacingEm,
        resolved_line_height_ratio: config.headerTypography.lineHeightRatio,
        resolved_text_transform: config.headerTypography.textTransform,
        resolved_text_align: config.headerTypography.textAlign,
        resolved_color_hex: headerColor,
        resolved_x_mm: blockXMm,
        resolved_y_mm: yMm,
        resolved_width_mm: blockWidthMm,
        resolved_lines: [item.header],
        auto_fit_applied: false,
        auto_fit_scale: 1,
        resolved_stroke_weight_px: 0,
      });
      yMm += headerHeightMm + config.headerBodyGapMm;

      // Body field
      fields.push({
        field_key: `reverse_body_${idx}`,
        field_type: 'text',
        raw_value: item.body,
        rendered_text: item.body,
        resolved_font_family: config.bodyTypography.fontFamily,
        resolved_font_size_pt: config.bodyTypography.fontSizePt,
        resolved_font_weight: config.bodyTypography.fontWeight,
        resolved_font_style: config.bodyTypography.fontStyle,
        resolved_letter_spacing_em: config.bodyTypography.letterSpacingEm,
        resolved_line_height_ratio: config.bodyTypography.lineHeightRatio,
        resolved_text_transform: config.bodyTypography.textTransform,
        resolved_text_align: config.bodyTypography.textAlign,
        resolved_color_hex: config.bodyTypography.colorHex,
        resolved_x_mm: blockXMm,
        resolved_y_mm: yMm,
        resolved_width_mm: blockWidthMm,
        resolved_lines: item.body.split('\n'),
        auto_fit_applied: false,
        auto_fit_scale: 1,
        resolved_stroke_weight_px: 0,
      });
      yMm += bodyHeightMm + config.itemGapMm;
    });
  }

  // Generate QR asset if enabled and URL is valid
  if (qr.enabled && qr.url) {
    try {
      const qrDataUrl = await generateQrDataUrl(qr.url);
      const qrSizeMm = config.qrConfig.sizeMm;
      assets.push({
        slot_key: 'reverse_qr',
        asset_url: qrDataUrl,
        resolved_x_mm: (cardWidthMm - qrSizeMm) / 2,
        resolved_y_mm: (config.safeZoneBottomPct / 100) * cardHeightMm - qrSizeMm,
        resolved_width_mm: qrSizeMm,
        resolved_height_mm: qrSizeMm,
        resolved_opacity: 1,
        resolved_z_index: 100,
        accent_tint_hex: null,
      });
    } catch {
      // QR generation failed — skip silently, content still renders
    }
  }

  return { fields, assets };
}

// =============================================================================
// TEXT HELPERS (shared with live-preview.tsx display logic)
// =============================================================================

function resolveDisplayText(
  field: EffectiveFieldDefinition,
  value: string | PairedNamesValue | undefined,
): string {
  if (field.field_type === 'static_copy') return field.default_value ?? '';
  if (field.field_type === 'paired_names') return '';

  if (field.field_type === 'date') {
    const s = value as string | undefined;
    if (!s) return field.placeholder ?? '';
    return formatDate(s, field.display_format);
  }
  // Time is now a plain text field — no special formatting needed
  const textValue = value as string | undefined;
  return textValue || field.placeholder || '';
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function formatDate(iso: string, format: string | null): string {
  try {
    const d = new Date(iso + 'T00:00:00');
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'];
    const dayOfWeek = days[d.getDay()];
    const day = ordinal(d.getDate());
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    if (format === 'dddd D MMMM YYYY') return `${dayOfWeek} ${day} ${month} ${year}`;
    if (format === 'D MMMM YYYY') return `${day} ${month} ${year}`;
    if (format === 'DD.MM.YY') {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yy = String(d.getFullYear()).slice(-2);
      return `${dd}.${mm}.${yy}`;
    }
    if (format === 'MM/DD/YY') {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yy = String(d.getFullYear()).slice(-2);
      return `${mm}/${dd}/${yy}`;
    }
    return `${dayOfWeek} ${day} ${month} ${year}`;
  } catch { return iso; }
}
