'use client';

/**
 * Artboard Preview — Data-driven preview for custom artboard layouts.
 *
 * Renders:
 * - Scaled artboard at the specified dimensions
 * - Dynamic fold lines (vertical and horizontal)
 * - Panel labels and focus/dim overlays
 * - Resolved fields within their panels
 * - Vertical timeline blocks if present
 * - Front/back side toggle if two-sided
 */

import type {
  ResolvedLayout,
  ResolvedField,
  ResolvedVerticalTimelineBlock,
  TypographyPresetSnapshot,
} from '@/lib/types/schema';
import type { FoldLineSpec, DerivedPanel } from '@/lib/types/artboard';
import { fontSizeCqi, typoStyles } from './preview-shared';

// =============================================================================
// MAIN COMPONENT
// =============================================================================

export type ArtboardSide = 'front' | 'back';

interface ArtboardPreviewProps {
  widthMm: number;
  heightMm: number;
  foldLines: FoldLineSpec[];
  panels: DerivedPanel[];
  resolvedLayout?: ResolvedLayout;
  activeSide?: ArtboardSide;
  focusedPanel?: string | null;
  showPanelLabels?: boolean;
  onPanelClick?: (panelKey: string) => void;
  onFieldClick?: (fieldKey: string) => void;
  /** When true, renders in compact design-time mode (no resolved data) */
  designMode?: boolean;
}

export function ArtboardPreview({
  widthMm,
  heightMm,
  foldLines,
  panels,
  resolvedLayout,
  activeSide = 'front',
  focusedPanel,
  showPanelLabels = true,
  onPanelClick,
  onFieldClick,
  designMode = false,
}: ArtboardPreviewProps) {
  const side = activeSide === 'back' && resolvedLayout?.back
    ? resolvedLayout.back
    : resolvedLayout?.front;

  const aspectRatio = widthMm / heightMm;

  return (
    <div
      className="relative bg-white shadow-sm border border-neutral-200 overflow-hidden"
      style={{
        containerType: 'inline-size',
        aspectRatio: `${aspectRatio}`,
        width: '100%',
      }}
    >
      {/* Asset layers */}
      {side?.assets.map((asset) => (
        <div
          key={asset.slot_key}
          className="absolute"
          style={{
            left: `${(asset.resolved_x_mm / widthMm) * 100}%`,
            top: `${(asset.resolved_y_mm / heightMm) * 100}%`,
            width: `${(asset.resolved_width_mm / widthMm) * 100}%`,
            height: `${(asset.resolved_height_mm / heightMm) * 100}%`,
            opacity: asset.resolved_opacity,
            zIndex: asset.resolved_z_index,
          }}
        >
          {asset.asset_url && (
            <img
              src={asset.asset_url}
              alt=""
              className="w-full h-full object-cover"
              draggable={false}
              style={asset.accent_tint_hex ? { filter: `opacity(0.5)` } : undefined}
            />
          )}
        </div>
      ))}

      {/* Panel overlays (focus/dim + labels) */}
      {panels.map((panel) => {
        const isFocused = focusedPanel === panel.key;
        const isDimmed = focusedPanel != null && !isFocused;

        return (
          <div
            key={panel.key}
            className="absolute transition-opacity cursor-pointer"
            style={{
              left: `${(panel.x_start_mm / widthMm) * 100}%`,
              top: `${(panel.y_start_mm / heightMm) * 100}%`,
              width: `${(panel.width_mm / widthMm) * 100}%`,
              height: `${(panel.height_mm / heightMm) * 100}%`,
              opacity: isDimmed ? 0.4 : 1,
              backgroundColor: isDimmed ? 'rgba(0,0,0,0.03)' : 'transparent',
            }}
            onClick={() => onPanelClick?.(panel.key)}
          >
            {/* Panel label */}
            {showPanelLabels && (
              <div className="absolute top-0 left-0 px-1 py-0.5">
                <span
                  className="text-[8px] font-medium uppercase tracking-wider"
                  style={{ color: 'rgba(0,0,0,0.3)' }}
                >
                  {panel.label}
                </span>
              </div>
            )}
          </div>
        );
      })}

      {/* Fold lines */}
      {foldLines.map((fold) => {
        if (fold.axis === 'x') {
          // Vertical fold line
          const leftPct = (fold.position_mm / widthMm) * 100;
          return (
            <div
              key={fold.id}
              className="absolute top-0 h-full pointer-events-none"
              style={{
                left: `${leftPct}%`,
                borderLeft: '1px dashed rgba(0,0,0,0.15)',
              }}
            />
          );
        } else {
          // Horizontal fold line
          const topPct = (fold.position_mm / heightMm) * 100;
          return (
            <div
              key={fold.id}
              className="absolute left-0 w-full pointer-events-none"
              style={{
                top: `${topPct}%`,
                borderTop: '1px dashed rgba(0,0,0,0.15)',
              }}
            />
          );
        }
      })}

      {/* Resolved fields */}
      {!designMode && side?.fields.map((field) => {
        if (field.field_type === 'paired_names') {
          return (
            <PairedNamesFieldElement
              key={field.field_key}
              field={field}
              cardWidth={widthMm}
              cardHeight={heightMm}
              onClick={onFieldClick}
            />
          );
        }
        return (
          <ResolvedFieldElement
            key={field.field_key}
            field={field}
            cardWidth={widthMm}
            cardHeight={heightMm}
            onClick={onFieldClick}
          />
        );
      })}

      {/* Vertical timeline block */}
      {!designMode && side?.verticalTimelineBlock && side.verticalTimelineBlock.visible !== false && (
        <VerticalTimelineRenderer
          block={side.verticalTimelineBlock}
          cardWidth={widthMm}
          cardHeight={heightMm}
        />
      )}
    </div>
  );
}

// =============================================================================
// FIELD RENDERERS (adapted from gatefold-preview.tsx)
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
      style={{ top: `${topPct}%`, left: `${leftPct}%`, width: `${widthPct}%` }}
      onClick={onClick ? () => onClick(field.field_key) : undefined}
    >
      <span
        className="block w-full"
        style={{
          ...typoStyles(typo, fontSize, field.resolved_color_hex, field.resolved_stroke_weight_px),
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
        className="absolute pointer-events-none"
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
        const labelTopMm = item.centerYMm - block.iconSizeMm / 2;

        return (
          <div key={item.index}>
            {/* Icon */}
            <div
              className="absolute flex items-center justify-center pointer-events-none"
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
              className="absolute pointer-events-none"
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
                  fontFamily: block.labelFontFamily,
                  fontSize: timeFontSize,
                  fontWeight: 400,
                  letterSpacing: `${block.labelTrackingEm}em`,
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
