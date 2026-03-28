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

import { autoFitFontSize } from './auto-fit';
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
export function resolveLayout(
  effectiveState: EffectiveTemplateState,
  customerValues: CustomerFieldValues,
  accentHex: string | null,
): ResolvedLayout {
  const cardWidthMm = effectiveState.product_template.width_mm;

  // Build accent field lookup
  const accentFieldKeys = new Set(
    effectiveState.accent_rules
      .filter((r) => r.target_type === 'field_text')
      .map((r) => r.target_ref)
  );

  // Resolve front side
  const frontFields = effectiveState.fields
    .filter((f) => f.side === 'front')
    .flatMap((field) =>
      resolveField(field, customerValues, cardWidthMm, accentHex, accentFieldKeys)
    );

  const frontAssets = effectiveState.assets
    .filter((a) => a.side === 'front')
    .map((asset) => resolveAsset(asset, accentHex, effectiveState.accent_rules));

  const front: ResolvedSide = {
    fields: frontFields,
    assets: frontAssets,
  };

  return { front };
}

// =============================================================================
// FIELD RESOLUTION
// =============================================================================

function resolveField(
  field: EffectiveFieldDefinition,
  customerValues: CustomerFieldValues,
  cardWidthMm: number,
  accentHex: string | null,
  accentFieldKeys: Set<string>,
): ResolvedField[] {
  const color = accentFieldKeys.has(field.field_key) && accentHex
    ? accentHex
    : field.typography.color_hex;

  const fieldWidthMm = (field.width_pct / 100) * cardWidthMm;
  const fieldXMm = (cardWidthMm - fieldWidthMm) / 2; // centred

  if (field.field_type === 'paired_names') {
    return resolvePairedNames(field, customerValues, cardWidthMm, color, fieldXMm, fieldWidthMm);
  }

  const rawValue = customerValues[field.field_key] ?? field.default_value ?? '';
  const renderedText = resolveDisplayText(field, customerValues[field.field_key]);
  const typo = field.typography;

  const fittedPt = autoFitFontSize(
    renderedText,
    typo.font_size_pt,
    field.max_font_size_pt, // font size override
    null, // unused
    field.width_pct,
    cardWidthMm,
    typo,
  );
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
  }];
}

function resolvePairedNames(
  field: EffectiveFieldDefinition,
  customerValues: CustomerFieldValues,
  cardWidthMm: number,
  color: string,
  fieldXMm: number,
  fieldWidthMm: number,
): ResolvedField[] {
  const pv = customerValues[field.field_key] as PairedNamesValue | undefined;
  const name1 = pv?.name1 || '';
  const name2 = pv?.name2 || '';
  const connector = pv?.connector ?? field.names_connector ?? '&';

  const nameTypo = field.typography;
  const connTypo = field.connector_typography ?? nameTypo;

  // Auto-fit based on the longer name
  const longerName = name1.length >= name2.length ? name1 : name2;
  const fittedNamePt = autoFitFontSize(
    longerName,
    nameTypo.font_size_pt,
    field.max_font_size_pt, // font size override
    null, // unused
    field.width_pct,
    cardWidthMm,
    nameTypo,
  );
  const nameScale = fittedNamePt / nameTypo.font_size_pt;
  const fittedConnPt = connTypo.font_size_pt * nameScale;

  const rawValue: PairedNamesValue = { name1, name2, connector };
  const renderedText = `${name1} ${connector} ${name2}`;
  const autoFitApplied = fittedNamePt < nameTypo.font_size_pt;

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
    auto_fit_scale: fittedNamePt / nameTypo.font_size_pt,
  }];
}

// =============================================================================
// ASSET RESOLUTION
// =============================================================================

function resolveAsset(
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
    return `${dayOfWeek} ${day} ${month} ${year}`;
  } catch { return iso; }
}
