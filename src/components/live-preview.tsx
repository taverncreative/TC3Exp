'use client';

import { useState, useEffect } from 'react';
import { autoFitFontSizeSync, PT_TO_MM } from '@/lib/engine/auto-fit';
import { AssetLayer, fontSizeCqi, typoStyles } from './preview-shared';
import type {
  EffectiveFieldDefinition,
  EffectiveAssetPlacement,
  EffectiveAccentRule,
  EffectiveZone,
  ProductTemplateSpec,
  CustomerFieldValues,
  PairedNamesValue,
  TypographyPresetSnapshot,
} from '@/lib/types/schema';

interface LivePreviewProps {
  productTemplate: ProductTemplateSpec;
  fields: EffectiveFieldDefinition[];
  assets: EffectiveAssetPlacement[];
  accentRules: EffectiveAccentRule[];
  zones: EffectiveZone[];
  customerValues: CustomerFieldValues;
  accentHex: string;
  onFieldClick?: (fieldKey: string) => void;
  showBoundsField?: string | null;
  maxContentHeightPct?: number;
  maxContentWidthPct?: number;
  contentGapMm?: number;
  showContentBounds?: boolean;
  isAdminPreview?: boolean;
  disabledFields?: Set<string>;
  namesYOffsetMm?: number;
}

export function LivePreview({
  productTemplate,
  fields,
  assets,
  accentRules,
  zones,
  customerValues,
  accentHex,
  onFieldClick,
  showBoundsField,
  maxContentHeightPct,
  maxContentWidthPct,
  contentGapMm,
  showContentBounds,
  isAdminPreview,
  disabledFields,
  namesYOffsetMm,
}: LivePreviewProps) {
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    document.fonts.ready.then(() => setFontsReady(true));
  }, []);

  const { width_mm, height_mm } = productTemplate;
  const aspectRatio = width_mm / height_mm;

  // Build accent lookup from field-level is_accent_colored flag
  const accentFieldKeys = new Set(
    fields
      .filter((f) => f.is_accent_colored)
      .map((f) => f.field_key)
  );
  // Exclusion zones for collision detection
  const exclusionZones = zones.filter(
    (z) => z.zone_type === 'exclusion' && z.side === 'front'
  );

  // Max content dimensions — from DPI setting or fallback
  const safeZone = zones.find(
    (z) => z.zone_type === 'safe' && z.side === 'front'
  );
  const safeHeightPct = maxContentHeightPct
    ?? (safeZone ? (safeZone.height_mm / height_mm) * 100 : 70);
  const safeWidthPct = maxContentWidthPct ?? 90;

  const frontFields = [...fields]
    .filter((f) => f.side === 'front' && !f.is_hidden && !disabledFields?.has(f.field_key))
    .sort((a, b) => a.y_position_mm - b.y_position_mm);

  const sortedAssets = [...assets]
    .filter((a) => a.side === 'front')
    .sort((a, b) => a.z_index - b.z_index);

  // Split into two groups:
  // 1. Overline (families_line) — absolutely positioned above names
  // 2. Main content (names + supporting fields) — single flex column with consistent gap
  const overlineField = frontFields.find((f) => f.field_key === 'families_line');
  const namesField = frontFields.find((f) => f.field_type === 'paired_names');
  const supportingFields = frontFields.filter(
    (f) => f.field_key !== 'families_line' && f.field_type !== 'paired_names'
  );

  // One consistent gap for everything — configurable per design, defaults to 5mm
  const GAP_MM = contentGapMm ?? 5;
  const gapCqi = (GAP_MM / width_mm) * 100;

  // The Y position is the CENTER anchor of the content block.
  // The block expands equally up and down from this point.
  const contentCenterMm = namesField?.y_position_mm ?? 57;
  const contentCenterPct = (contentCenterMm / height_mm) * 100;

  return (
    <div style={{ containerType: 'inline-size' }}>
      <div
        className="relative w-full overflow-hidden rounded-lg shadow-lg bg-white"
        style={{ aspectRatio }}
      >
        {/* Asset layers — full-bleed backgrounds extend by bleed_mm on each side */}
        {sortedAssets.map((asset) => (
          <AssetLayer
            key={asset.slot_key}
            asset={asset}
            cardWidth={width_mm}
            cardHeight={height_mm}
            bleedMm={productTemplate.bleed_mm}
          />
        ))}

        {/* Content bounds overlay — shown when adjusting max content dimensions */}
        {showContentBounds && (
          <div
            className="absolute pointer-events-none"
            style={{
              top: `${contentCenterPct - safeHeightPct / 2}%`,
              left: `${(100 - safeWidthPct) / 2}%`,
              width: `${safeWidthPct}%`,
              height: `${safeHeightPct}%`,
              border: '2px dashed rgba(59,130,246,0.4)',
              borderRadius: '4px',
              backgroundColor: 'rgba(59,130,246,0.04)',
            }}
          />
        )}

        {/* Main content: overline + names + supporting fields in one flex column.
            Y position is the CENTER of this block — it expands equally up and down. */}
        <div
          className={`absolute transition-opacity duration-300 ${onFieldClick ? 'pointer-events-auto' : 'pointer-events-none'}`}
          style={{
            opacity: fontsReady ? 1 : 0,
            top: `${contentCenterPct}%`,
            left: '0',
            width: '100%',
            transform: 'translateY(-50%)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: `${gapCqi}cqi`,
            maxHeight: `${safeHeightPct}%`,
          }}
        >
          {/* Overline */}
          {overlineField && (
            <StackTextField
              key={overlineField.field_key}
              field={overlineField}
              value={customerValues[overlineField.field_key]}
              cardWidth={width_mm}
              maxContentWidthPct={safeWidthPct}
              accentHex={accentFieldKeys.has(overlineField.field_key) ? accentHex : null}
              onFieldClick={onFieldClick}
              showBounds={showBoundsField === overlineField.field_key}
              gapMm={GAP_MM}
            />
          )}

          {/* Names block */}
          {namesField && (
            <div style={{ width: '100%', ...(namesYOffsetMm ? { marginTop: `${(namesYOffsetMm / width_mm) * 100}cqi` } : {}) }}>
              <StackPairedNamesField
                field={namesField}
                value={customerValues[namesField.field_key] as import('@/lib/types/schema').PairedNamesValue | undefined}
                cardWidth={width_mm}
                maxContentWidthPct={safeWidthPct}
                accentHex={accentFieldKeys.has(namesField.field_key) ? accentHex : null}
                globalAccentHex={accentHex}
                onFieldClick={onFieldClick}
                showBounds={showBoundsField === namesField.field_key}
              />
            </div>
          )}

          {/* Supporting fields */}
          {supportingFields.map((field) => (
            <StackTextField
              key={field.field_key}
              field={field}
              value={customerValues[field.field_key]}
              cardWidth={width_mm}
              maxContentWidthPct={safeWidthPct}
              accentHex={accentFieldKeys.has(field.field_key) ? accentHex : null}
              onFieldClick={onFieldClick}
              showBounds={showBoundsField === field.field_key}
              gapMm={GAP_MM}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// ASSET LAYER
// =============================================================================

// =============================================================================
// TEXT FIELD — with auto-fit and zone awareness
// =============================================================================

function TextField({
  field,
  value,
  cardWidth,
  cardHeight,
  accentHex,
  exclusionZones,
  onFieldClick,
}: {
  field: EffectiveFieldDefinition;
  value: string | PairedNamesValue | undefined;
  cardWidth: number;
  cardHeight: number;
  accentHex: string | null;
  exclusionZones: EffectiveZone[];
  onFieldClick?: (fieldKey: string) => void;
}) {
  // paired_names gets its own composed renderer
  if (field.field_type === 'paired_names') {
    return (
      <PairedNamesField
        field={field}
        value={value as PairedNamesValue | undefined}
        cardWidth={cardWidth}
        cardHeight={cardHeight}
        accentHex={accentHex}
        exclusionZones={exclusionZones}
      />
    );
  }

  const displayText = resolveDisplayText(field, value);
  if (!displayText) return null;

  const top = (field.y_position_mm / cardHeight) * 100;
  const widthPct = field.width_pct;
  const leftPct = (100 - widthPct) / 2;

  const typo = field.typography;
  const color = accentHex ?? typo.color_hex;
  const sw = field.stroke_weight_px;

  // Body text uses preset size — no auto-shrink (names handle their own sizing)
  const targetPt = field.max_font_size_pt ?? typo.font_size_pt;
  const fontSize = fontSizeCqi(targetPt, cardWidth);

  // Zone collision check
  const inExclusion = isInExclusionZone(field.y_position_mm, exclusionZones);

  return (
    <div
      className={`absolute ${onFieldClick ? 'cursor-pointer hover:outline hover:outline-2 hover:outline-blue-400/40 hover:outline-offset-1 rounded' : 'pointer-events-none'}`}
      onClick={onFieldClick ? () => onFieldClick(field.field_key) : undefined}
      style={{
        top: `${top}%`,
        left: `${leftPct}%`,
        width: `${widthPct}%`,
        ...(inExclusion
          ? { outline: '1px dashed rgba(220,50,50,0.4)', outlineOffset: '2px' }
          : {}),
      }}
    >
      <span
        className="block w-full"
        style={{
          ...typoStyles(typo, fontSize, color, sw),
          whiteSpace: field.field_type === 'textarea' ? 'pre-line' : 'nowrap',
          overflow: 'visible',
          overflowWrap: 'break-word',
        }}
      >
        {renderWithOrdinals(displayText)}
      </span>
    </div>
  );
}

// =============================================================================
// PAIRED NAMES — composed multi-part block with auto-fit
// =============================================================================

function PairedNamesField({
  field,
  value,
  cardWidth,
  cardHeight,
  accentHex,
  exclusionZones,
}: {
  field: EffectiveFieldDefinition;
  value: PairedNamesValue | undefined;
  cardWidth: number;
  cardHeight: number;
  accentHex: string | null;
  exclusionZones: EffectiveZone[];
}) {
  // Parse placeholder/default — may be stored as "Name1 & Name2" combined string
  const rawDefault = field.default_value ?? field.placeholder ?? '';
  const defaultParts = rawDefault.split(/\s*&\s*/);
  const placeholder1 = defaultParts[0] || 'Your Name';
  const placeholder2 = defaultParts[1] || 'Partner Name';
  const name1 = value?.name1 || placeholder1;
  const name2 = value?.name2 || placeholder2;
  const connector = value?.connector ?? field.names_connector ?? '&';

  const top = (field.y_position_mm / cardHeight) * 100;
  const widthPct = field.width_pct;
  const leftPct = (100 - widthPct) / 2;

  const nameTypo = field.typography;
  const connTypo = field.connector_typography ?? nameTypo;
  const nameColor = accentHex ?? nameTypo.color_hex;
  const connColor = accentHex ?? connTypo.color_hex;
  const sw = field.stroke_weight_px;

  // Auto-fit: use the longer name to determine the shared scale
  // Cap shrink at 20% — beyond that, CSS word-wrap handles overflow
  const longerName = name1.length >= name2.length ? name1 : name2;
  const targetNamePt = field.max_font_size_pt ?? nameTypo.font_size_pt;
  const rawFittedNamePt = autoFitFontSizeSync(
    longerName,
    nameTypo.font_size_pt,
    field.max_font_size_pt,
    null,
    field.width_pct,
    cardWidth,
    nameTypo,
  );
  const fittedNamePt = Math.max(rawFittedNamePt, targetNamePt * 0.8);
  const nameFontSize = fontSizeCqi(fittedNamePt, cardWidth);

  // Connector font size: use explicit override if set, otherwise scale proportionally
  const nameScale = fittedNamePt / nameTypo.font_size_pt;
  const connPt = field.connector_font_size_pt ?? connTypo.font_size_pt * nameScale;
  const connFontSize = fontSizeCqi(connPt, cardWidth);

  const spacingMm = field.names_line_spacing_mm ?? 1.5;
  const spacingCqi = (spacingMm / cardWidth) * 100;

  const inExclusion = isInExclusionZone(field.y_position_mm, exclusionZones);

  return (
    <div
      className="absolute pointer-events-none"
      style={{
        top: `${top}%`,
        left: `${leftPct}%`,
        width: `${widthPct}%`,
        ...(inExclusion
          ? { outline: '1px dashed rgba(220,50,50,0.4)', outlineOffset: '2px' }
          : {}),
      }}
    >
      <div className="flex flex-col items-center">
        <span
          className={`block ${value?.names_on_two_lines ? '' : 'w-full'}`}
          style={{
            ...typoStyles(nameTypo, nameFontSize, nameColor, sw),
            overflow: 'visible',
            overflowWrap: 'break-word',
            ...(value?.names_on_two_lines ? { maxWidth: '60%' } : {}),
          }}
        >
          {name1}
        </span>

        <span
          className="block"
          style={{
            ...typoStyles(connTypo, connFontSize, connColor, sw),
            marginTop: `${spacingCqi}cqi`,
            marginBottom: `${spacingCqi}cqi`,
          }}
        >
          {connector}
        </span>

        <span
          className={`block ${value?.names_on_two_lines ? '' : 'w-full'}`}
          style={{
            ...typoStyles(nameTypo, nameFontSize, nameColor, sw),
            overflow: 'visible',
            overflowWrap: 'break-word',
            ...(value?.names_on_two_lines ? { maxWidth: '60%' } : {}),
          }}
        >
          {name2}
        </span>
      </div>
    </div>
  );
}

// =============================================================================
// STACK PAIRED NAMES — flows in flex container, no absolute positioning
// =============================================================================

function StackPairedNamesField({
  field,
  value,
  cardWidth,
  maxContentWidthPct,
  accentHex,
  globalAccentHex,
  onFieldClick,
  showBounds,
}: {
  field: EffectiveFieldDefinition;
  globalAccentHex: string;
  value: PairedNamesValue | undefined;
  cardWidth: number;
  maxContentWidthPct?: number;
  accentHex: string | null;
  onFieldClick?: (fieldKey: string) => void;
  showBounds?: boolean;
}) {
  // Parse placeholder/default — may be stored as "Name1 & Name2" combined string
  const rawDefault = field.default_value ?? field.placeholder ?? '';
  const defaultParts = rawDefault.split(/\s*&\s*/);
  const placeholder1 = defaultParts[0] || 'Your Name';
  const placeholder2 = defaultParts[1] || 'Partner Name';
  const name1 = value?.name1 || placeholder1;
  const name2 = value?.name2 || placeholder2;
  const connector = value?.connector ?? field.names_connector ?? '&';

  // Effective width: the narrower of the field's own width and the max content width
  const widthPct = maxContentWidthPct
    ? Math.min(field.width_pct, maxContentWidthPct)
    : field.width_pct;
  const nameTypo = field.typography;
  const connTypo = field.connector_typography ?? nameTypo;
  const nameColor = accentHex ?? nameTypo.color_hex;
  // Connector gets its own accent control independent of names
  const connColor = field.connector_is_accent_colored ? globalAccentHex : connTypo.color_hex;
  const sw = field.stroke_weight_px;

  const longerName = name1.length >= name2.length ? name1 : name2;
  const targetNamePt = field.max_font_size_pt ?? nameTypo.font_size_pt;
  const rawFittedNamePt = autoFitFontSizeSync(
    longerName, nameTypo.font_size_pt,
    field.max_font_size_pt, // font size override (single target)
    null, // unused
    widthPct, cardWidth, nameTypo,
  );
  // Cap shrink at 20% — beyond that, CSS word-wrap handles overflow
  const fittedNamePt = Math.max(rawFittedNamePt, targetNamePt * 0.8);
  const nameFontSize = fontSizeCqi(fittedNamePt, cardWidth);
  const nameScale = fittedNamePt / targetNamePt;
  const connPt = field.connector_font_size_pt ?? connTypo.font_size_pt * nameScale;
  const connFontSize = fontSizeCqi(connPt, cardWidth);

  const spacingMm = field.names_line_spacing_mm ?? -5;
  const spacingCqi = (spacingMm / cardWidth) * 100;

  // Auto-stack: when names_on_one_line is set, try one line first but
  // fall back to stacked if text would exceed the safe print area (85% of card width).
  const hasNames = !!(value?.name1 || value?.name2);
  const oneLineText = `${name1} ${connector} ${name2}`;
  const oneLinePt = autoFitFontSizeSync(
    oneLineText, nameTypo.font_size_pt,
    field.max_font_size_pt, null,
    widthPct, cardWidth, nameTypo,
  );

  let renderOnOneLine = field.names_on_one_line;
  if (field.names_on_one_line && hasNames) {
    // Calculate unclamped scale factor: what font size would actually be
    // needed to fit the one-line text within the effective width?
    // Only allow one-line if shrink is within 20% (scale >= 0.8).
    // Beyond that, fall back to 3-line stacked layout.
    const oneLineScale = oneLinePt / targetNamePt;
    renderOnOneLine = oneLineScale >= 0.8;
  }

  // One-line mode: "Name1 & Name2" on a single line
  if (renderOnOneLine) {
    const oneLineFontSize = fontSizeCqi(oneLinePt, cardWidth);

    return (
      <div
        className={onFieldClick ? 'cursor-pointer hover:outline hover:outline-2 hover:outline-blue-400/40 hover:outline-offset-1 rounded' : ''}
        onClick={onFieldClick ? () => onFieldClick(field.field_key) : undefined}
        style={{
          width: `${widthPct}%`,
          margin: '0 auto',
          ...(showBounds ? { outline: '2px dashed rgba(59,130,246,0.5)', outlineOffset: '4px', borderRadius: '2px' } : {}),
        }}
      >
        <span
          className="block w-full"
          style={{
            ...typoStyles(nameTypo, oneLineFontSize, nameColor, sw),
            lineHeight: 1.2,
            whiteSpace: 'nowrap',
            overflow: 'visible',
            textAlign: 'center' as const,
          }}
        >
          {name1}
          {' '}
          <span style={{ ...typoStyles(connTypo, fontSizeCqi(field.connector_font_size_pt ?? connTypo.font_size_pt * (oneLinePt / (field.max_font_size_pt ?? nameTypo.font_size_pt)), cardWidth), connColor, sw) }}>
            {connector}
          </span>
          {' '}
          {name2}
        </span>
      </div>
    );
  }

  return (
    <div
      className={onFieldClick ? 'cursor-pointer hover:outline hover:outline-2 hover:outline-blue-400/40 hover:outline-offset-1 rounded' : ''}
      onClick={onFieldClick ? () => onFieldClick(field.field_key) : undefined}
      style={{
        width: `${widthPct}%`,
        margin: '0 auto',
        ...(showBounds ? { outline: '2px dashed rgba(59,130,246,0.5)', outlineOffset: '4px', borderRadius: '2px' } : {}),
      }}
    >
      <div className="flex flex-col items-center">
        <span
          className={`block ${value?.names_on_two_lines ? '' : 'w-full'}`}
          style={{
            ...typoStyles(nameTypo, nameFontSize, nameColor, sw),
            lineHeight: 1.2,
            overflow: 'visible',
            overflowWrap: 'break-word',
            ...(value?.names_on_two_lines ? { maxWidth: '60%' } : {}),
          }}
        >
          {name1}
        </span>
        <span
          className="block"
          style={{
            ...typoStyles(connTypo, connFontSize, connColor, sw),
            lineHeight: 1.2,
            marginTop: `${spacingCqi}cqi`,
            marginBottom: `${spacingCqi}cqi`,
          }}
        >
          {connector}
        </span>
        <span
          className={`block ${value?.names_on_two_lines ? '' : 'w-full'}`}
          style={{
            ...typoStyles(nameTypo, nameFontSize, nameColor, sw),
            lineHeight: 1.2,
            overflow: 'visible',
            overflowWrap: 'break-word',
            ...(value?.names_on_two_lines ? { maxWidth: '60%' } : {}),
          }}
        >
          {name2}
        </span>
      </div>
    </div>
  );
}

// =============================================================================
// STACK TEXT FIELD — flows in flex container, no absolute positioning
// =============================================================================

function StackTextField({
  field,
  value,
  cardWidth,
  maxContentWidthPct,
  accentHex,
  onFieldClick,
  showBounds,
  gapMm,
}: {
  field: EffectiveFieldDefinition;
  value: string | PairedNamesValue | undefined;
  cardWidth: number;
  maxContentWidthPct?: number;
  accentHex: string | null;
  onFieldClick?: (fieldKey: string) => void;
  showBounds?: boolean;
  gapMm?: number;
}) {
  const displayText = resolveDisplayText(field, value);
  if (!displayText) return null;

  const widthPct = maxContentWidthPct
    ? Math.min(field.width_pct, maxContentWidthPct)
    : field.width_pct;
  const typo = field.typography;
  const color = accentHex ?? typo.color_hex;
  const sw = field.stroke_weight_px;

  // Body text uses the preset size directly — no auto-shrink.
  // Text wraps or is capped by max_characters instead.
  const targetPt = field.max_font_size_pt ?? typo.font_size_pt;
  const fontSize = fontSizeCqi(targetPt, cardWidth);

  // All stack fields use lineHeight: 1 so the flex gap is the ONLY
  // source of vertical spacing. For multi-line fields, we add explicit
  // padding between lines equal to the flex gap (5mm) using a wrapper.
  const isMultiLine = field.field_type === 'textarea' && displayText.includes('\n');

  const clickableClass = onFieldClick ? 'cursor-pointer hover:outline hover:outline-2 hover:outline-blue-400/40 hover:outline-offset-1 rounded' : '';
  const boundsStyle: React.CSSProperties = showBounds ? { outline: '2px dashed rgba(59,130,246,0.5)', outlineOffset: '4px', borderRadius: '2px' } : {};

  if (isMultiLine) {
    const lines = displayText.split('\n');
    const gapCqi = ((gapMm ?? 5) / cardWidth) * 100;
    return (
      <div
        className={clickableClass}
        onClick={onFieldClick ? () => onFieldClick(field.field_key) : undefined}
        style={{ width: `${widthPct}%`, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: `${gapCqi}cqi`, ...boundsStyle }}
      >
        {lines.map((line, i) => (
          <span
            key={i}
            className="block w-full"
            style={{
              ...typoStyles(typo, fontSize, color, sw),
              lineHeight: 1.2,
              whiteSpace: 'nowrap',
              overflow: 'visible',
            }}
          >
            {renderWithOrdinals(line)}
          </span>
        ))}
      </div>
    );
  }

  // RSVP header gets extra space above and tighter space below
  const extraMargin: React.CSSProperties = {};
  if (field.field_key === 'rsvp_header') {
    const extraTopCqi = (3 / cardWidth) * 100; // 3mm extra above
    extraMargin.marginTop = `${extraTopCqi}cqi`;
    const reduceCqi = (3 / cardWidth) * 100; // 3mm less below
    extraMargin.marginBottom = `-${reduceCqi}cqi`;
  }

  return (
    <div
      className={clickableClass}
      onClick={onFieldClick ? () => onFieldClick(field.field_key) : undefined}
      style={{ width: `${widthPct}%`, margin: '0 auto', ...extraMargin, ...boundsStyle }}
    >
      <span
        className="block w-full"
        style={{
          ...typoStyles(typo, fontSize, color, sw),
          lineHeight: 1.2,
          whiteSpace: field.field_type === 'textarea' ? 'normal' : 'nowrap',
          overflow: 'visible',
          overflowWrap: 'break-word',
        }}
      >
        {renderWithOrdinals(displayText)}
      </span>
    </div>
  );
}

// =============================================================================
// ZONE ENFORCEMENT (V1)
// =============================================================================

/**
 * Checks if a field's y-position falls within any exclusion zone.
 * Returns true if the field origin is inside an exclusion zone.
 */
function isInExclusionZone(
  fieldYMm: number,
  exclusionZones: EffectiveZone[],
): boolean {
  for (const zone of exclusionZones) {
    const zoneBottom = zone.top_mm + zone.height_mm;
    if (fieldYMm >= zone.top_mm && fieldYMm < zoneBottom) {
      return true;
    }
  }
  return false;
}

// =============================================================================
// HELPERS
// =============================================================================

// fontSizeCqi and typoStyles imported from preview-shared.tsx

function resolveDisplayText(
  field: EffectiveFieldDefinition,
  value: string | PairedNamesValue | undefined,
): string {
  if (field.field_type === 'static_copy') {
    return field.default_value ?? '';
  }

  if (field.field_type === 'paired_names') {
    return '';
  }

  if (field.field_type === 'date') {
    const dateStr = value as string | undefined;
    if (!dateStr) return field.placeholder ?? 'Date';
    // If it's an ISO date (YYYY-MM-DD), format it. Otherwise pass through as-is (already display-formatted).
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return formatDate(dateStr, field.display_format);
    }
    return dateStr;
  }

  if (field.field_type === 'time') {
    const timeStr = value as string | undefined;
    if (!timeStr) return field.placeholder ?? 'Time';
    return formatTime(timeStr, field.display_format);
  }

  const textValue = value as string | undefined;
  return textValue || field.placeholder || field.label;
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Renders text with ordinal suffixes (st, nd, rd, th) as superscript */
function renderWithOrdinals(text: string): React.ReactNode {
  const parts = text.split(/(\d+(?:st|nd|rd|th))/gi);
  if (parts.length === 1) return text;
  return parts.map((part, i) => {
    const match = part.match(/^(\d+)(st|nd|rd|th)$/i);
    if (match) {
      return (
        <span key={i}>
          {match[1]}<span style={{ fontSize: '0.7em', position: 'relative', top: '-0.4em' }}>{match[2]}</span>
        </span>
      );
    }
    return part;
  });
}

function formatDate(isoDate: string, format: string | null): string {
  try {
    const d = new Date(isoDate + 'T00:00:00');
    const days = [
      'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
    ];
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    const dayOfWeek = days[d.getDay()];
    const day = ordinal(d.getDate());
    const month = months[d.getMonth()];
    const year = d.getFullYear();

    if (format === 'dddd D MMMM YYYY') return `${dayOfWeek} ${day} ${month} ${year}`;
    if (format === 'D MMMM YYYY') return `${day} ${month} ${year}`;
    if (format === 'MMMM D, YYYY') return `${month} ${day}, ${year}`;
    return `${dayOfWeek} ${day} ${month} ${year}`;
  } catch {
    return isoDate;
  }
}

function formatTime(timeStr: string, format: string | null): string {
  try {
    const [h, m] = timeStr.split(':').map(Number);
    if (format === 'h:mm a') {
      const ampm = h >= 12 ? 'pm' : 'am';
      const h12 = h % 12 || 12;
      return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
    }
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  } catch {
    return timeStr;
  }
}

