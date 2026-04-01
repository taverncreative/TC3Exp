/**
 * TC3 — Concertina Invitation Preview
 *
 * Visual-only preview for the 4-panel concertina invitation (148x420mm).
 * Renders from ResolvedLayout — no business logic, no validation.
 *
 * Reuses AssetLayer, fontSizeCqi, and typoStyles from preview-shared.
 */

'use client';

import { useState, useEffect } from 'react';
import { AssetLayer, fontSizeCqi, typoStyles } from './preview-shared';
import { PANELS } from '@/lib/engine/concertina-config';
import type {
  ResolvedLayout,
  ResolvedField,
  ResolvedAsset,
  ResolvedTimelineBlock,
  ProductTemplateSpec,
  EffectiveAssetPlacement,
  TypographyPresetSnapshot,
} from '@/lib/types/schema';

// =============================================================================
// CONSTANTS
// =============================================================================

/** Panel boundary y positions in mm (fold lines) */
const FOLD_LINES_MM = [105, 210, 315];

/** Panel labels for overlay */
const PANEL_LABELS = ['Cover', 'Invitation', 'Timeline', 'RSVP'] as const;

/** Explicit z-index layers — ensures correct stacking regardless of DOM quirks */
const Z_ASSETS = 0;
const Z_DATA_URI = 1;
const Z_FIELDS = 2;
const Z_PERFORATION = 3;
const Z_OVERLAYS = 4;
const Z_SAFE_ZONES = 5;

// =============================================================================
// PROPS
// =============================================================================

interface PanelBoundary {
  maxHeightPct: number;
  maxWidthPct: number;
}

interface ConcertinaPreviewProps {
  productTemplate: ProductTemplateSpec;
  resolvedLayout: ResolvedLayout;
  /** Show panel boundary lines and labels (default true) */
  showPanelOverlays?: boolean;
  /** Show panel labels — only relevant when showPanelOverlays is true (default true) */
  showPanelLabels?: boolean;
  /** Show safe zone guides per panel (default false) */
  showSafeZones?: boolean;
  /** Show realistic fold crease lines between panels (default false) */
  showFoldLines?: boolean;
  /** Field keys to highlight with a subtle outline (e.g. clamped fields) */
  highlightFieldKeys?: Set<string>;
  /** Per-panel Y offset in mm — shifts all fields/assets on that panel */
  panelYOffsets?: Record<string, number>;
  /** Active panel key — boundary box shown only for this panel */
  activePanel?: string;
  /** Per-panel boundary settings for the visual boundary box */
  panelBoundaries?: Record<string, PanelBoundary>;
  /** Callback when a field is clicked on the artboard */
  onFieldClick?: (fieldKey: string) => void;
  /** Panel key to visually focus — non-focused panels are dimmed */
  focusPanel?: string;
  /** Callback when a panel area is clicked (returns panel number 1-4) */
  onPanelClick?: (panelNumber: number) => void;
}

// =============================================================================
// COMPONENT
// =============================================================================

/** Determine which panel a Y position falls in */
function panelKeyForY(yMm: number): string {
  if (yMm < 105) return 'panel_1';
  if (yMm < 210) return 'panel_2';
  if (yMm < 315) return 'panel_3';
  return 'panel_4';
}

export function ConcertinaPreview({
  productTemplate,
  resolvedLayout,
  showPanelOverlays = true,
  showPanelLabels = true,
  showSafeZones = false,
  showFoldLines = false,
  highlightFieldKeys,
  panelYOffsets,
  activePanel,
  panelBoundaries,
  onFieldClick,
  focusPanel,
  onPanelClick,
}: ConcertinaPreviewProps) {
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    document.fonts.ready.then(() => setFontsReady(true));
  }, []);

  const { width_mm, height_mm, bleed_mm } = productTemplate;
  const aspectRatio = width_mm / height_mm;

  const frontFields = resolvedLayout.front.fields;
  const frontAssets = resolvedLayout.front.assets;

  // Separate asset types for rendering order
  const regularAssets: ResolvedAsset[] = [];
  const dataUriAssets: ResolvedAsset[] = [];
  let perforationAsset: ResolvedAsset | null = null;
  let p4DividerAsset: ResolvedAsset | null = null;
  let p4StampAsset: ResolvedAsset | null = null;
  const p4RuleAssets: ResolvedAsset[] = [];

  for (const asset of frontAssets) {
    if (asset.slot_key.includes('perforation')) {
      perforationAsset = asset;
    } else if (asset.slot_key === 'panel_4_divider') {
      p4DividerAsset = asset;
    } else if (asset.slot_key === 'panel_4_stamp_marker') {
      p4StampAsset = asset;
    } else if (asset.slot_key.startsWith('panel_4_rsvp_') && asset.slot_key.endsWith('_line')) {
      p4RuleAssets.push(asset);
    } else if (asset.slot_key.startsWith('panel_4_rsvp_') && asset.slot_key.endsWith('_box')) {
      p4RuleAssets.push(asset); // tick box assets rendered alongside rule lines
    } else if (asset.slot_key.includes('divider') || asset.slot_key.includes('timeline_icon')) {
      // Skip legacy timeline assets — handled by TimelineBlockRenderer
      continue;
    } else if (asset.asset_url.startsWith('data:')) {
      dataUriAssets.push(asset);
    } else {
      regularAssets.push(asset);
    }
  }

  // Sort regular assets by z_index for correct stacking
  const sortedRegularAssets = [...regularAssets].sort(
    (a, b) => a.resolved_z_index - b.resolved_z_index,
  );

  return (
    <div style={{ containerType: 'inline-size' }}>
      <div
        className="relative w-full overflow-hidden rounded-lg shadow-lg bg-white"
        style={{ aspectRatio }}
      >
        {/* Regular assets via AssetLayer (backgrounds, decorations) */}
        <div className="absolute inset-0" style={{ zIndex: Z_ASSETS }}>
          {sortedRegularAssets.map((asset) => (
            <AssetLayer
              key={asset.slot_key}
              asset={resolvedAssetToPlacement(asset)}
              cardWidth={width_mm}
              cardHeight={height_mm}
              bleedMm={0} // resolver already handled bleed
            />
          ))}
        </div>

        {/* Data URI assets (QR codes) — rendered directly */}
        <div className="absolute inset-0 pointer-events-none" style={{ zIndex: Z_DATA_URI }}>
          {dataUriAssets.map((asset) => {
            const yOffset = panelYOffsets?.[panelKeyForY(asset.resolved_y_mm)] ?? 0;
            return (
              <DataUriAsset
                key={asset.slot_key}
                asset={asset}
                cardWidth={width_mm}
                cardHeight={height_mm}
                yOffsetMm={yOffset}
              />
            );
          })}
        </div>

        {/* Resolved fields */}
        <div
          className={`absolute inset-0 transition-opacity duration-300`}
          style={{ opacity: fontsReady ? 1 : 0, zIndex: Z_FIELDS, pointerEvents: onFieldClick ? 'auto' : 'none' }}
        >
          {frontFields.map((field) => {
            const yOffset = panelYOffsets?.[panelKeyForY(field.resolved_y_mm)] ?? 0;
            if (field.field_type === 'paired_names') {
              return (
                <PairedNamesFieldElement
                  key={field.field_key}
                  field={field}
                  cardWidth={width_mm}
                  cardHeight={height_mm}
                  highlight={highlightFieldKeys?.has(field.field_key)}
                  onClick={onFieldClick}
                  yOffsetMm={yOffset}
                  accentHex={null}
                />
              );
            }
            return (
              <ResolvedFieldElement
                key={field.field_key}
                field={field}
                cardWidth={width_mm}
                cardHeight={height_mm}
                highlight={highlightFieldKeys?.has(field.field_key)}
                onClick={onFieldClick}
                yOffsetMm={yOffset}
              />
            );
          })}
        </div>

        {/* Perforation is now handled by the fold line at 315mm — see fold lines loop */}

        {/* Panel 4 vertical divider (postcard mode) */}
        {p4DividerAsset && (
          <div
            className="absolute pointer-events-none"
            style={{
              top: `${(p4DividerAsset.resolved_y_mm / height_mm) * 100}%`,
              left: `${(p4DividerAsset.resolved_x_mm / width_mm) * 100}%`,
              width: 0,
              height: `${(p4DividerAsset.resolved_height_mm / height_mm) * 100}%`,
              borderLeft: `1px solid rgba(100, 100, 100, ${p4DividerAsset.resolved_opacity})`,
              zIndex: Z_FIELDS,
            }}
          />
        )}

        {/* Panel 4 horizontal rules + tick boxes */}
        {p4RuleAssets.map((rule) => {
          const isBox = rule.slot_key.endsWith('_box');
          if (isBox) {
            // Tick box: accent-coloured square outline
            const boxColor = rule.accent_tint_hex || '#c9a84c';
            return (
              <div
                key={rule.slot_key}
                className="absolute pointer-events-none"
                style={{
                  top: `${(rule.resolved_y_mm / height_mm) * 100}%`,
                  left: `${(rule.resolved_x_mm / width_mm) * 100}%`,
                  width: `${(rule.resolved_width_mm / width_mm) * 100}%`,
                  height: `${(rule.resolved_height_mm / height_mm) * 100}%`,
                  border: `1px solid ${boxColor}`,
                  zIndex: Z_FIELDS,
                }}
              />
            );
          }
          // Horizontal rule line
          return (
            <div
              key={rule.slot_key}
              className="absolute pointer-events-none"
              style={{
                top: `${(rule.resolved_y_mm / height_mm) * 100}%`,
                left: `${(rule.resolved_x_mm / width_mm) * 100}%`,
                width: `${(rule.resolved_width_mm / width_mm) * 100}%`,
                height: 0,
                borderTop: `0.75px solid rgba(60, 50, 40, ${rule.resolved_opacity})`,
                zIndex: Z_FIELDS,
              }}
            />
          );
        })}

        {/* Panel 4 stamp marker (postcard mode) — dashed rectangle */}
        {p4StampAsset && (
          <div
            className="absolute pointer-events-none"
            style={{
              top: `${(p4StampAsset.resolved_y_mm / height_mm) * 100}%`,
              left: `${(p4StampAsset.resolved_x_mm / width_mm) * 100}%`,
              width: `${(p4StampAsset.resolved_width_mm / width_mm) * 100}%`,
              height: `${(p4StampAsset.resolved_height_mm / height_mm) * 100}%`,
              border: `1px dashed rgba(150, 150, 150, ${p4StampAsset.resolved_opacity})`,
              zIndex: Z_FIELDS,
            }}
          />
        )}

        {/* Timeline block */}
        {resolvedLayout.front.timelineBlock?.visible && (
          <div className="absolute inset-0 pointer-events-none" style={{ zIndex: Z_FIELDS + 1 }}>
            <TimelineBlockRenderer
              block={resolvedLayout.front.timelineBlock}
              cardWidth={width_mm}
              cardHeight={height_mm}
              yOffsetMm={panelYOffsets?.['panel_3'] ?? 0}
            />
          </div>
        )}

        {/* Panel overlays — fold lines and labels */}
        {showPanelOverlays && (
          <>
            {/* Fold lines — solid by default; dotted at Panel 4 boundary when postcard (perforated) */}
            {FOLD_LINES_MM.map((yMm) => {
              const isPanel4Fold = yMm === 315;
              const isPerforated = isPanel4Fold && !!perforationAsset;
              return (
                <div
                  key={`fold-${yMm}`}
                  className="absolute pointer-events-none"
                  style={{
                    zIndex: Z_OVERLAYS,
                    top: `${(yMm / height_mm) * 100}%`,
                    left: 0,
                    width: '100%',
                    height: 0,
                    borderTop: isPerforated
                      ? '1.5px dotted rgba(180, 160, 140, 0.5)'
                      : '1px solid rgba(120, 100, 80, 0.35)',
                  }}
                />
              );
            })}

            {/* Panel labels (optional) */}
            {showPanelLabels && PANELS.map((panel, i) => {
              const centrePct =
                ((panel.y_start_mm + panel.y_end_mm) / 2 / height_mm) * 100;
              return (
                <div
                  key={panel.key}
                  className="absolute pointer-events-none flex items-center justify-center"
                  style={{
                    zIndex: Z_OVERLAYS,
                    top: `${centrePct}%`,
                    right: '4px',
                    transform: 'translateY(-50%)',
                  }}
                >
                  <span
                    className="text-[9px] font-medium tracking-wider uppercase px-1.5 py-0.5 rounded"
                    style={{
                      color: 'rgba(120, 100, 80, 0.5)',
                      backgroundColor: 'rgba(255, 255, 255, 0.7)',
                      fontSize: '0.55rem',
                      letterSpacing: '0.08em',
                    }}
                  >
                    {PANEL_LABELS[i]}
                  </span>
                </div>
              );
            })}
          </>
        )}

        {/* Realistic fold crease lines */}
        {showFoldLines && FOLD_LINES_MM.map((yMm) => {
          const topPct = (yMm / height_mm) * 100;
          return (
            <div
              key={`crease-${yMm}`}
              className="absolute pointer-events-none"
              style={{
                zIndex: Z_OVERLAYS,
                top: `${topPct}%`,
                left: 0,
                width: '100%',
                height: '3px',
                transform: 'translateY(-50%)',
                background: `linear-gradient(to bottom,
                  transparent 0%,
                  rgba(0, 0, 0, 0.02) 20%,
                  rgba(0, 0, 0, 0.04) 45%,
                  rgba(255, 255, 255, 0.06) 50%,
                  rgba(0, 0, 0, 0.03) 55%,
                  rgba(0, 0, 0, 0.01) 80%,
                  transparent 100%
                )`,
              }}
            />
          );
        })}

        {/* Focus panel — subtle marker line next to the active panel */}
        {focusPanel && PANELS.map((panel) => {
          if (panel.key !== focusPanel) return null;
          const topPct = (panel.y_start_mm / height_mm) * 100;
          const heightPct = ((panel.y_end_mm - panel.y_start_mm) / height_mm) * 100;
          return (
            <div
              key={`marker-${panel.key}`}
              className="absolute pointer-events-none transition-all duration-400"
              style={{
                zIndex: Z_OVERLAYS + 1,
                top: `${topPct}%`,
                left: 0,
                width: '3px',
                height: `${heightPct}%`,
                backgroundColor: 'rgba(0, 0, 0, 0.12)',
                borderRadius: '0 2px 2px 0',
              }}
            />
          );
        })}

        {/* Clickable panel zones */}
        {onPanelClick && PANELS.map((panel, i) => {
          const topPct = (panel.y_start_mm / height_mm) * 100;
          const heightPct = ((panel.y_end_mm - panel.y_start_mm) / height_mm) * 100;
          return (
            <div
              key={`click-${panel.key}`}
              className="absolute cursor-pointer"
              style={{
                zIndex: Z_OVERLAYS + 2,
                top: `${topPct}%`,
                left: 0,
                width: '100%',
                height: `${heightPct}%`,
              }}
              onClick={() => onPanelClick(i + 1)}
            />
          );
        })}

        {/* Safe zone guides */}
        {showSafeZones &&
          PANELS.map((panel) => {
            const topPct = (panel.safe_top_mm / height_mm) * 100;
            const bottomPct = (panel.safe_bottom_mm / height_mm) * 100;
            const heightPct = bottomPct - topPct;
            return (
              <div
                key={`safe-${panel.key}`}
                className="absolute pointer-events-none"
                style={{
                  zIndex: Z_SAFE_ZONES,
                  top: `${topPct}%`,
                  left: '3%',
                  width: '94%',
                  height: `${heightPct}%`,
                  border: '1px dashed rgba(59, 130, 246, 0.2)',
                  borderRadius: '2px',
                }}
              />
            );
          })}

        {/* Boundary box — shows maxHeight/maxWidth area for active panel */}
        {activePanel && panelBoundaries?.[activePanel] && (() => {
          const panel = PANELS.find((p) => p.key === activePanel);
          if (!panel) return null;
          const b = panelBoundaries[activePanel];
          const safeH = panel.safe_bottom_mm - panel.safe_top_mm;
          const safeW = width_mm; // full card width as reference
          const bHeightMm = safeH * (b.maxHeightPct / 100);
          const bWidthMm = safeW * (b.maxWidthPct / 100);
          const bTopMm = panel.safe_top_mm + (safeH - bHeightMm) / 2;
          const bLeftMm = (safeW - bWidthMm) / 2;
          return (
            <div
              className="absolute pointer-events-none transition-all duration-200"
              style={{
                zIndex: Z_SAFE_ZONES,
                top: `${(bTopMm / height_mm) * 100}%`,
                left: `${(bLeftMm / width_mm) * 100}%`,
                width: `${(bWidthMm / width_mm) * 100}%`,
                height: `${(bHeightMm / height_mm) * 100}%`,
                border: '1px dashed rgba(217, 119, 6, 0.35)',
                borderRadius: '3px',
                backgroundColor: 'rgba(217, 119, 6, 0.03)',
              }}
            />
          );
        })()}
      </div>
    </div>
  );
}

// =============================================================================
// RESOLVED FIELD ELEMENT — positioned from resolved layout data
// =============================================================================

function ResolvedFieldElement({
  field,
  cardWidth,
  cardHeight,
  highlight,
  yOffsetMm = 0,
  onClick,
}: {
  field: ResolvedField;
  cardWidth: number;
  cardHeight: number;
  highlight?: boolean;
  yOffsetMm?: number;
  onClick?: (fieldKey: string) => void;
}) {
  if (!field.rendered_text) return null;

  const topPct = ((field.resolved_y_mm + yOffsetMm) / cardHeight) * 100;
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

  // For panel 3 fields, clip at the fold line to prevent visual overflow
  const fieldYMm = field.resolved_y_mm + yOffsetMm;
  const panelEndMm = fieldYMm < 105 ? 105 : fieldYMm < 210 ? 210 : fieldYMm < 315 ? 315 : cardHeight;
  let remainingPct = ((panelEndMm - fieldYMm) / cardHeight) * 100;

  // Repeater body fields: clip at 6 visual lines to prevent overflow into other fields
  // Use em-based maxHeight (relative to own font size) — immune to parent height issues
  const isRepeaterBody = /_body_\d+$/.test(field.field_key);
  const bodyMaxHeightEm = isRepeaterBody
    ? 8 * field.resolved_line_height_ratio // 8 lines × line-height ratio in em
    : undefined;

  return (
    <div
      className={`absolute${onClick ? ' cursor-pointer hover:outline hover:outline-1 hover:outline-amber-400/50 hover:rounded-sm' : ''}`}
      style={{
        top: `${topPct}%`,
        left: `${leftPct}%`,
        width: `${widthPct}%`,
        ...(bodyMaxHeightEm
          ? { fontSize, maxHeight: `${bodyMaxHeightEm}em` }
          : { maxHeight: `${remainingPct}%` }),
        overflow: 'hidden',
        ...(highlight
          ? { outline: '1px solid rgba(217, 119, 6, 0.5)', borderRadius: '2px' }
          : undefined),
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

// =============================================================================
// PAIRED NAMES FIELD — 3-line stacked with independent connector styling
// =============================================================================

function PairedNamesFieldElement({
  field,
  cardWidth,
  cardHeight,
  highlight,
  yOffsetMm = 0,
  onClick,
  accentHex,
}: {
  field: ResolvedField;
  cardWidth: number;
  cardHeight: number;
  highlight?: boolean;
  yOffsetMm?: number;
  onClick?: (fieldKey: string) => void;
  accentHex: string | null;
}) {
  const [name1, connector, name2] = field.resolved_lines;
  if (!name1 && !name2) return null;

  const topPct = ((field.resolved_y_mm + yOffsetMm) / cardHeight) * 100;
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

  // One-line mode
  if (field.names_on_one_line) {
    return (
      <div
        className={`absolute${onClick ? ' cursor-pointer hover:outline hover:outline-1 hover:outline-amber-400/50 hover:rounded-sm' : ''}`}
        style={{
          top: `${topPct}%`,
          left: `${leftPct}%`,
          width: `${widthPct}%`,
          ...(highlight
            ? { outline: '1px solid rgba(217, 119, 6, 0.5)', borderRadius: '2px' }
            : undefined),
        }}
        onClick={onClick ? () => onClick(field.field_key) : undefined}
      >
        <span
          className="block w-full"
          style={{
            ...typoStyles(nameTypo, nameFontSize, nameColor, sw),
            whiteSpace: 'nowrap',
            overflow: 'visible',
            textAlign: 'center',
          }}
        >
          {name1}
          {' '}
          <span style={{ ...typoStyles(connTypo, connFontSize, connColor, sw) }}>
            {connector}
          </span>
          {' '}
          {name2}
        </span>
      </div>
    );
  }

  // 3-line stacked mode (default)
  return (
    <div
      className={`absolute${onClick ? ' cursor-pointer hover:outline hover:outline-1 hover:outline-amber-400/50 hover:rounded-sm' : ''}`}
      style={{
        top: `${topPct}%`,
        left: `${leftPct}%`,
        width: `${widthPct}%`,
        ...(highlight
          ? { outline: '1px solid rgba(217, 119, 6, 0.5)', borderRadius: '2px' }
          : undefined),
      }}
      onClick={onClick ? () => onClick(field.field_key) : undefined}
    >
      <div className="flex flex-col items-center">
        <span
          className={`block ${field.names_on_two_lines ? '' : 'w-full'}`}
          style={{
            ...typoStyles(nameTypo, nameFontSize, nameColor, sw),
            overflow: 'visible',
            overflowWrap: 'break-word',
            ...(field.names_on_two_lines ? { maxWidth: '60%' } : {}),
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
          className={`block ${field.names_on_two_lines ? '' : 'w-full'}`}
          style={{
            ...typoStyles(nameTypo, nameFontSize, nameColor, sw),
            overflow: 'visible',
            overflowWrap: 'break-word',
            ...(field.names_on_two_lines ? { maxWidth: '60%' } : {}),
          }}
        >
          {name2}
        </span>
      </div>
    </div>
  );
}

// =============================================================================
// TIMELINE BLOCK RENDERER — horizontal timeline with icons, dots, line
// =============================================================================

/** Fallback icon — circle with first letter */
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

function TimelineBlockRenderer({
  block,
  cardWidth,
  cardHeight,
  yOffsetMm,
}: {
  block: ResolvedTimelineBlock;
  cardWidth: number;
  cardHeight: number;
  yOffsetMm: number;
}) {
  const pctY = (mm: number) => `${((mm + yOffsetMm) / cardHeight) * 100}%`;
  const pctX = (mm: number) => `${(mm / cardWidth) * 100}%`;

  const iconSizePct = (block.iconSizeMm / cardWidth) * 100;
  const dotDiameter = block.dotRadiusMm * 2;
  const dotDiameterXPct = (dotDiameter / cardWidth) * 100;
  const dotDiameterYPct = (dotDiameter / cardHeight) * 100;
  const cellWidthPct = (block.cellWidthMm / cardWidth) * 100;

  const labelFontSize = fontSizeCqi(block.labelFontSizePt, cardWidth);
  const timeFontSize = fontSizeCqi(block.timeFontSizePt, cardWidth);

  return (
    <>
      {/* Horizontal timeline line — bold */}
      <div
        className="absolute"
        style={{
          top: pctY(block.lineYMm),
          left: pctX(block.lineLeftMm),
          width: pctX(block.lineRightMm - block.lineLeftMm),
          height: `${(0.4 / cardHeight) * 100}%`,
          backgroundColor: block.lineColorHex,
          transform: 'translateY(-50%)',
        }}
      />

      {/* Vertical end caps */}
      {[block.lineLeftMm, block.lineRightMm].map((xMm, i) => (
        <div
          key={`endcap-${i}`}
          className="absolute"
          style={{
            top: `${((block.lineYMm - 1.5 + yOffsetMm) / cardHeight) * 100}%`,
            left: pctX(xMm),
            width: `${(0.4 / cardWidth) * 100}%`,
            height: `${(3 / cardHeight) * 100}%`,
            backgroundColor: block.lineColorHex,
            transform: 'translateX(-50%)',
          }}
        />
      ))}

      {/* Per-item rendering */}
      {block.items.map((item) => {
        const cxPct = (item.centerXMm / cardWidth) * 100;
        const isUrl = item.icon.startsWith('http') || item.icon.startsWith('/');

        return (
          <div key={item.index}>
            {/* Icon — img from URL or letter fallback */}
            <div
              className="absolute flex items-center justify-center"
              style={{
                top: pctY(block.iconYMm),
                left: `${cxPct - iconSizePct / 2}%`,
                width: `${iconSizePct}%`,
                aspectRatio: '1',
              }}
            >
              {isUrl ? (
                <img
                  src={item.icon}
                  alt=""
                  draggable={false}
                  className="w-full h-full object-contain"
                  style={{ opacity: 0.7 }}
                />
              ) : (
                <IconFallback
                  letter={item.icon ? item.icon.charAt(0).toUpperCase() : '?'}
                  size={20}
                  color={block.accentHex}
                />
              )}
            </div>

            {/* Connector line (icon bottom → dot top) */}
            <div
              className="absolute"
              style={{
                top: pctY(block.iconYMm + block.iconSizeMm),
                left: `${cxPct}%`,
                width: '1px',
                height: `${((block.lineYMm - block.dotRadiusMm - (block.iconYMm + block.iconSizeMm)) / cardHeight) * 100}%`,
                backgroundColor: block.lineColorHex,
                transform: 'translateX(-50%)',
              }}
            />

            {/* Accent dot — centred ON the line */}
            <div
              className="absolute rounded-full"
              style={{
                top: `${((block.lineYMm - block.dotRadiusMm + yOffsetMm) / cardHeight) * 100}%`,
                left: `${cxPct - dotDiameterXPct / 2}%`,
                width: `${dotDiameterXPct}%`,
                height: `${dotDiameterYPct}%`,
                backgroundColor: block.accentHex,
              }}
            />

            {/* Label — wraps to 2 lines if needed, NEVER clipped */}
            <div
              className="absolute"
              style={{
                top: pctY(block.labelYMm),
                left: `${cxPct - cellWidthPct / 2}%`,
                width: `${cellWidthPct}%`,
              }}
            >
              <span
                className="block w-full"
                style={{
                  fontSize: labelFontSize,
                  fontFamily: block.labelFontFamily,
                  fontWeight: block.labelFontWeight,
                  letterSpacing: `${block.labelTrackingEm}em`,
                  textTransform: 'uppercase',
                  textAlign: 'center',
                  color: block.textColorHex,
                  opacity: 1,
                  lineHeight: 1.2,
                  WebkitTextStroke: '0.15px currentColor',
                  wordBreak: 'break-word',
                  overflowWrap: 'break-word',
                  hyphens: 'none',
                }}
              >
                {item.label}
              </span>
            </div>

            {/* Time */}
            <div
              className="absolute"
              style={{
                top: pctY(block.timeYMm),
                left: `${cxPct - cellWidthPct / 2}%`,
                width: `${cellWidthPct}%`,
              }}
            >
              <span
                className="block w-full"
                style={{
                  fontSize: timeFontSize,
                  fontFamily: block.timeFontFamily,
                  fontWeight: block.timeFontWeight,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  textAlign: 'center',
                  color: block.textColorHex,
                  opacity: 1,
                  lineHeight: 1.2,
                  WebkitTextStroke: '0.15px currentColor',
                }}
              >
                {item.time}
              </span>
            </div>
          </div>
        );
      })}

      {/* Divider line — very subtle */}
      <div
        className="absolute"
        style={{
          top: pctY(block.dividerYMm),
          left: pctX(block.dividerXMm),
          width: pctX(block.dividerWidthMm),
          height: `${(0.15 / cardHeight) * 100}%`,
          backgroundColor: `rgba(26, 26, 26, ${block.dividerOpacity})`,
        }}
      />
    </>
  );
}

// =============================================================================
// DATA URI ASSET — renders data: URL images (QR codes etc.)
// =============================================================================

function DataUriAsset({
  asset,
  cardWidth,
  cardHeight,
  yOffsetMm = 0,
}: {
  asset: ResolvedAsset;
  cardWidth: number;
  cardHeight: number;
  yOffsetMm?: number;
}) {
  const leftPct = (asset.resolved_x_mm / cardWidth) * 100;
  const topPct = ((asset.resolved_y_mm + yOffsetMm) / cardHeight) * 100;
  const widthPct = (asset.resolved_width_mm / cardWidth) * 100;
  const heightPct = (asset.resolved_height_mm / cardHeight) * 100;

  return (
    <img
      src={asset.asset_url}
      alt=""
      className="absolute block"
      style={{
        left: `${leftPct}%`,
        top: `${topPct}%`,
        width: `${widthPct}%`,
        height: `${heightPct}%`,
        opacity: asset.resolved_opacity,
        objectFit: 'contain',
      }}
      draggable={false}
    />
  );
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Adapt a ResolvedAsset to EffectiveAssetPlacement shape for AssetLayer.
 * bleedMm is passed as 0 to AssetLayer since the resolver already handled bleed.
 */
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
    side: 'front',
    is_accent_tintable: !!asset.accent_tint_hex,
  };
}
