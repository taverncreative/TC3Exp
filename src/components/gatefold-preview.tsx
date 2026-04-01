/**
 * TC3 — Gatefold Invitation Preview
 *
 * Visual-only preview for the gatefold invitation (254×177.8mm).
 * Renders from ResolvedLayout — no business logic, no validation.
 *
 * Features:
 * - Side toggle (Front / Inside)
 * - 2 vertical fold lines at x=63.5mm and x=190.5mm (inside view)
 * - Panel labels + focus/dim
 * - Vertical timeline renderer (inside right)
 *
 * Reuses AssetLayer, fontSizeCqi, and typoStyles from preview-shared.
 */

'use client';

import { useState, useEffect } from 'react';
import { AssetLayer, fontSizeCqi, typoStyles } from './preview-shared';
import {
  GATEFOLD_PANELS,
  GATEFOLD_CARD_WIDTH_MM,
  GATEFOLD_CARD_HEIGHT_MM,
} from '@/lib/engine/gatefold-config';
import type {
  ResolvedLayout,
  ResolvedField,
  ResolvedAsset,
  ResolvedVerticalTimelineBlock,
  ProductTemplateSpec,
  EffectiveAssetPlacement,
  TypographyPresetSnapshot,
} from '@/lib/types/schema';

// =============================================================================
// CONSTANTS
// =============================================================================

/** Fold line x positions in mm */
const FOLD_LINES_MM = [63.5, 190.5];

/** Panel labels for overlay */
const PANEL_LABELS = ['Guest Info', 'Invitation', 'Timeline'] as const;

const Z_ASSETS = 0;
const Z_FIELDS = 2;
const Z_OVERLAYS = 4;

// =============================================================================
// PROPS
// =============================================================================

export type GatefoldSide = 'front' | 'inside';

interface GatefoldPreviewProps {
  productTemplate: ProductTemplateSpec;
  resolvedLayout: ResolvedLayout;
  /** Current side to display */
  activeSide: GatefoldSide;
  /** Callback to toggle side */
  onSideChange?: (side: GatefoldSide) => void;
  /** Show fold lines on inside view (default true) */
  showFoldLines?: boolean;
  /** Show panel labels (default true) */
  showPanelLabels?: boolean;
  /** Panel key to focus — others dimmed */
  focusPanel?: string;
  /** Callback when a panel is clicked */
  onPanelClick?: (panelKey: string) => void;
  /** Callback when a field is clicked */
  onFieldClick?: (fieldKey: string) => void;
}

// =============================================================================
// HELPER — convert resolved asset to placement format
// =============================================================================

function resolvedAssetToPlacement(asset: ResolvedAsset): EffectiveAssetPlacement {
  return {
    slot_key: asset.slot_key,
    asset_url: asset.asset_url,
    x_mm: asset.resolved_x_mm,
    y_mm: asset.resolved_y_mm,
    width_mm: asset.resolved_width_mm,
    height_mm: asset.resolved_height_mm,
    opacity: asset.resolved_opacity,
    z_index: asset.resolved_z_index,
    is_accent_tintable: false,
    side: 'front' as const,
  };
}

/** Determine which inside panel an x position falls in */
function panelKeyForX(xMm: number): string {
  if (xMm < 63.5) return 'inside_left';
  if (xMm < 190.5) return 'inside_centre';
  return 'inside_right';
}

// =============================================================================
// COMPONENT
// =============================================================================

export function GatefoldPreview({
  productTemplate,
  resolvedLayout,
  activeSide,
  onSideChange,
  showFoldLines = true,
  showPanelLabels = true,
  focusPanel,
  onPanelClick,
  onFieldClick,
}: GatefoldPreviewProps) {
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    document.fonts.ready.then(() => setFontsReady(true));
  }, []);

  const { width_mm, height_mm } = productTemplate;
  const aspectRatio = width_mm / height_mm;

  const isFront = activeSide === 'front';
  const side = isFront ? resolvedLayout.front : resolvedLayout.back;
  const fields = side?.fields ?? [];
  const assets = side?.assets ?? [];

  const sortedAssets = [...assets].sort((a, b) => a.resolved_z_index - b.resolved_z_index);

  return (
    <div className="space-y-3">
      {/* Side toggle */}
      {onSideChange && (
        <div className="flex gap-1 rounded-lg bg-neutral-100 p-0.5">
          <button
            className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              isFront ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
            }`}
            onClick={() => onSideChange('front')}
          >
            Front (Gate)
          </button>
          <button
            className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              !isFront ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500 hover:text-neutral-700'
            }`}
            onClick={() => onSideChange('inside')}
          >
            Inside
          </button>
        </div>
      )}

      {/* Preview artboard */}
      <div style={{ containerType: 'inline-size' }}>
        <div
          className="relative w-full overflow-hidden rounded-lg shadow-lg bg-white"
          style={{ aspectRatio }}
        >
          {/* Assets */}
          <div className="absolute inset-0" style={{ zIndex: Z_ASSETS }}>
            {sortedAssets.map((asset) => (
              <AssetLayer
                key={asset.slot_key}
                asset={resolvedAssetToPlacement(asset)}
                cardWidth={width_mm}
                cardHeight={height_mm}
                bleedMm={0}
              />
            ))}
          </div>

          {/* Fields */}
          <div
            className="absolute inset-0 transition-opacity duration-300"
            style={{
              opacity: fontsReady ? 1 : 0,
              zIndex: Z_FIELDS,
              pointerEvents: onFieldClick ? 'auto' : 'none',
            }}
          >
            {fields.map((field) => {
              if (field.field_type === 'paired_names') {
                return (
                  <PairedNamesFieldElement
                    key={field.field_key}
                    field={field}
                    cardWidth={width_mm}
                    cardHeight={height_mm}
                    onClick={onFieldClick}
                  />
                );
              }
              return (
                <ResolvedFieldElement
                  key={field.field_key}
                  field={field}
                  cardWidth={width_mm}
                  cardHeight={height_mm}
                  onClick={onFieldClick}
                />
              );
            })}
          </div>

          {/* Vertical timeline (inside right panel) */}
          {!isFront && resolvedLayout.back?.verticalTimelineBlock?.visible && (
            <div className="absolute inset-0 pointer-events-none" style={{ zIndex: Z_FIELDS + 1 }}>
              <VerticalTimelineRenderer
                block={resolvedLayout.back.verticalTimelineBlock}
                cardWidth={width_mm}
                cardHeight={height_mm}
              />
            </div>
          )}

          {/* Fold lines (inside view only) */}
          {!isFront && showFoldLines && FOLD_LINES_MM.map((xMm) => (
            <div
              key={`fold-${xMm}`}
              className="absolute pointer-events-none"
              style={{
                left: `${(xMm / width_mm) * 100}%`,
                top: 0,
                bottom: 0,
                width: 0,
                borderLeft: '1px dashed rgba(0,0,0,0.15)',
                zIndex: Z_OVERLAYS,
              }}
            />
          ))}

          {/* Panel labels (inside view only) */}
          {!isFront && showPanelLabels && GATEFOLD_PANELS.map((panel, i) => {
            const isDimmed = focusPanel && focusPanel !== panel.key;
            const leftPct = (panel.x_start_mm / width_mm) * 100;
            const widthPct = (panel.width_mm / width_mm) * 100;
            return (
              <div
                key={panel.key}
                className={`absolute top-0 transition-opacity ${
                  isDimmed ? 'opacity-30' : 'opacity-100'
                } ${onPanelClick ? 'cursor-pointer' : ''}`}
                style={{
                  left: `${leftPct}%`,
                  width: `${widthPct}%`,
                  height: '100%',
                  zIndex: Z_OVERLAYS - 1,
                }}
                onClick={onPanelClick ? () => onPanelClick(panel.key) : undefined}
              >
                {/* Panel label at top */}
                <div
                  className="absolute top-0 left-0 right-0 flex items-center justify-center"
                  style={{ height: '16px' }}
                >
                  <span className="text-[9px] font-medium text-neutral-400 uppercase tracking-wider">
                    {PANEL_LABELS[i]}
                  </span>
                </div>
              </div>
            );
          })}

          {/* Dim overlay for non-focused panels */}
          {!isFront && focusPanel && GATEFOLD_PANELS.map((panel) => {
            if (panel.key === focusPanel) return null;
            const leftPct = (panel.x_start_mm / width_mm) * 100;
            const widthPct = (panel.width_mm / width_mm) * 100;
            return (
              <div
                key={`dim-${panel.key}`}
                className="absolute top-0 pointer-events-none"
                style={{
                  left: `${leftPct}%`,
                  width: `${widthPct}%`,
                  height: '100%',
                  backgroundColor: 'rgba(255,255,255,0.5)',
                  zIndex: Z_OVERLAYS - 2,
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

// =============================================================================
// FIELD ELEMENTS
// =============================================================================

function ResolvedFieldElement({
  field,
  cardWidth,
  cardHeight,
  onClick,
}: {
  field: ResolvedField;
  cardWidth: number;
  cardHeight: number;
  onClick?: (fieldKey: string) => void;
}) {
  if (!field.rendered_text) return null;

  const topPct = (field.resolved_y_mm / cardHeight) * 100;
  const leftPct = (field.resolved_x_mm / cardWidth) * 100;
  const widthPct = (field.resolved_width_mm / cardWidth) * 100;

  const typo: TypographyPresetSnapshot = {
    font_family: field.resolved_font_family,
    font_weight: field.resolved_font_weight,
    font_style: field.resolved_font_style,
    line_height_ratio: field.resolved_line_height_ratio,
    letter_spacing_em: field.resolved_letter_spacing_em,
    text_transform: field.resolved_text_transform,
    text_align: field.resolved_text_align,
    color_hex: field.resolved_color_hex,
  } as TypographyPresetSnapshot;

  const fontSize = fontSizeCqi(field.resolved_font_size_pt, cardWidth);

  return (
    <div
      className={`absolute${onClick ? ' cursor-pointer hover:outline hover:outline-1 hover:outline-amber-400/50 hover:rounded-sm' : ''}`}
      style={{
        top: `${topPct}%`,
        left: `${leftPct}%`,
        width: `${widthPct}%`,
        overflow: 'hidden',
      }}
      onClick={onClick ? () => onClick(field.field_key) : undefined}
    >
      <span
        className="block w-full"
        style={{
          ...typoStyles(typo, fontSize, field.resolved_color_hex, field.resolved_stroke_weight_px),
          whiteSpace: (field.field_type === 'textarea' || field.rendered_text.includes('\n')) ? 'pre-line' : 'nowrap',
          overflowWrap: 'break-word',
        }}
      >
        {field.rendered_text}
      </span>
    </div>
  );
}

function PairedNamesFieldElement({
  field,
  cardWidth,
  cardHeight,
  onClick,
}: {
  field: ResolvedField;
  cardWidth: number;
  cardHeight: number;
  onClick?: (fieldKey: string) => void;
}) {
  const [name1, connector, name2] = field.resolved_lines;
  if (!name1 && !name2) return null;

  const topPct = (field.resolved_y_mm / cardHeight) * 100;
  const leftPct = (field.resolved_x_mm / cardWidth) * 100;
  const widthPct = (field.resolved_width_mm / cardWidth) * 100;

  const nameTypo: TypographyPresetSnapshot = {
    font_family: field.resolved_font_family,
    font_weight: field.resolved_font_weight,
    font_style: field.resolved_font_style,
    line_height_ratio: field.resolved_line_height_ratio,
    letter_spacing_em: field.resolved_letter_spacing_em,
    text_transform: field.resolved_text_transform,
    text_align: field.resolved_text_align,
    color_hex: field.resolved_color_hex,
  } as TypographyPresetSnapshot;

  const connTypo: TypographyPresetSnapshot = {
    font_family: field.connector_font_family ?? field.resolved_font_family,
    font_weight: field.connector_font_weight ?? field.resolved_font_weight,
    font_style: field.connector_font_style ?? field.resolved_font_style,
    line_height_ratio: field.resolved_line_height_ratio,
    letter_spacing_em: field.connector_letter_spacing_em ?? field.resolved_letter_spacing_em,
    text_transform: field.connector_text_transform ?? field.resolved_text_transform,
    text_align: field.resolved_text_align,
    color_hex: field.connector_color_hex ?? field.resolved_color_hex,
  } as TypographyPresetSnapshot;

  const nameFontSize = fontSizeCqi(field.resolved_font_size_pt, cardWidth);
  const connFontSize = fontSizeCqi(field.connector_font_size_pt ?? field.resolved_font_size_pt, cardWidth);
  const nameColor = field.resolved_color_hex;
  const connColor = field.connector_color_hex ?? field.resolved_color_hex;
  const sw = field.resolved_stroke_weight_px;

  const spacingMm = field.names_line_spacing_mm ?? 0;
  const spacingCqi = (spacingMm / cardWidth) * 100;

  if (field.names_on_one_line) {
    return (
      <div
        className={`absolute${onClick ? ' cursor-pointer hover:outline hover:outline-1 hover:outline-amber-400/50 hover:rounded-sm' : ''}`}
        style={{ top: `${topPct}%`, left: `${leftPct}%`, width: `${widthPct}%` }}
        onClick={onClick ? () => onClick(field.field_key) : undefined}
      >
        <span className="block w-full" style={{ ...typoStyles(nameTypo, nameFontSize, nameColor, sw), whiteSpace: 'nowrap', textAlign: 'center' }}>
          {name1} <span style={{ ...typoStyles(connTypo, connFontSize, connColor, sw) }}>{connector}</span> {name2}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`absolute${onClick ? ' cursor-pointer hover:outline hover:outline-1 hover:outline-amber-400/50 hover:rounded-sm' : ''}`}
      style={{ top: `${topPct}%`, left: `${leftPct}%`, width: `${widthPct}%` }}
      onClick={onClick ? () => onClick(field.field_key) : undefined}
    >
      <div className="flex flex-col items-center">
        <span className="block w-full" style={{ ...typoStyles(nameTypo, nameFontSize, nameColor, sw), overflowWrap: 'break-word' }}>
          {name1}
        </span>
        <span className="block" style={{ ...typoStyles(connTypo, connFontSize, connColor, sw), marginTop: `${spacingCqi}cqi`, marginBottom: `${spacingCqi}cqi` }}>
          {connector}
        </span>
        <span className="block w-full" style={{ ...typoStyles(nameTypo, nameFontSize, nameColor, sw), overflowWrap: 'break-word' }}>
          {name2}
        </span>
      </div>
    </div>
  );
}

// =============================================================================
// VERTICAL TIMELINE RENDERER
// =============================================================================

function IconFallback({ letter, size, color }: { letter: string; size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5}>
      <circle cx="12" cy="12" r="10" />
      <text x="12" y="16" textAnchor="middle" fill={color} stroke="none" fontSize="11" fontFamily="sans-serif">
        {letter}
      </text>
    </svg>
  );
}

function VerticalTimelineRenderer({
  block,
  cardWidth,
  cardHeight,
}: {
  block: ResolvedVerticalTimelineBlock;
  cardWidth: number;
  cardHeight: number;
}) {
  const pctY = (mm: number) => `${(mm / cardHeight) * 100}%`;
  const pctX = (mm: number) => `${(mm / cardWidth) * 100}%`;
  const sizePct = (mm: number, total: number) => `${(mm / total) * 100}%`;

  const labelFontSize = fontSizeCqi(block.labelFontSizePt, cardWidth);
  const timeFontSize = fontSizeCqi(block.timeFontSizePt, cardWidth);

  return (
    <>
      {/* Vertical connecting line */}
      <div
        className="absolute"
        style={{
          left: pctX(block.lineXMm),
          top: pctY(block.lineTopMm),
          width: '1px',
          height: sizePct(block.lineBottomMm - block.lineTopMm, cardHeight),
          backgroundColor: block.lineColorHex,
        }}
      />

      {/* Events */}
      {block.items.map((item) => {
        const iconTopMm = item.centerYMm - block.iconSizeMm / 2;
        const iconLeftMm = block.iconXMm;
        const iconSizePctW = sizePct(block.iconSizeMm, cardWidth);
        const iconSizePctH = sizePct(block.iconSizeMm, cardHeight);

        // Label positioned to the right of the icon
        const labelTopMm = item.centerYMm - block.iconSizeMm / 2;

        return (
          <div key={item.index}>
            {/* Icon */}
            <div
              className="absolute flex items-center justify-center"
              style={{
                left: pctX(iconLeftMm),
                top: pctY(iconTopMm),
                width: iconSizePctW,
                height: iconSizePctH,
              }}
            >
              {item.icon ? (
                <img
                  src={item.icon}
                  alt=""
                  className="w-full h-full object-contain"
                  style={{ filter: 'brightness(0)' }}
                  draggable={false}
                />
              ) : (
                <IconFallback
                  letter={item.label.charAt(0)}
                  size={20}
                  color={block.accentHex}
                />
              )}
            </div>

            {/* Label + time */}
            <div
              className="absolute"
              style={{
                left: pctX(block.labelXMm),
                top: pctY(labelTopMm),
                width: sizePct(block.labelWidthMm, cardWidth),
              }}
            >
              <span
                className="block"
                style={{
                  fontFamily: block.labelFontFamily,
                  fontSize: labelFontSize,
                  fontWeight: block.labelFontWeight,
                  letterSpacing: `${block.labelTrackingEm}em`,
                  textTransform: 'uppercase',
                  lineHeight: 1.3,
                  color: block.textColorHex,
                }}
              >
                {item.label}
              </span>
              <span
                className="block"
                style={{
                  fontFamily: block.timeFontFamily,
                  fontSize: timeFontSize,
                  fontWeight: block.timeFontWeight,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  lineHeight: 1.3,
                  color: block.textColorHex,
                  opacity: 0.7,
                }}
              >
                {item.time}
              </span>
            </div>
          </div>
        );
      })}
    </>
  );
}
