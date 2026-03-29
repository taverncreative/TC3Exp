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

interface ConcertinaPreviewProps {
  productTemplate: ProductTemplateSpec;
  resolvedLayout: ResolvedLayout;
  /** Show panel boundary lines and labels (default true) */
  showPanelOverlays?: boolean;
  /** Show safe zone guides per panel (default false) */
  showSafeZones?: boolean;
  /** Field keys to highlight with a subtle outline (e.g. clamped fields) */
  highlightFieldKeys?: Set<string>;
  /** Per-panel Y offset in mm — shifts all fields/assets on that panel */
  panelYOffsets?: Record<string, number>;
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
  showSafeZones = false,
  highlightFieldKeys,
  panelYOffsets,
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
  let dividerAsset: ResolvedAsset | null = null;

  for (const asset of frontAssets) {
    if (asset.slot_key.includes('perforation')) {
      perforationAsset = asset;
    } else if (asset.slot_key.includes('divider')) {
      dividerAsset = asset;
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
          className={`absolute inset-0 pointer-events-none transition-opacity duration-300`}
          style={{ opacity: fontsReady ? 1 : 0, zIndex: Z_FIELDS }}
        >
          {frontFields.map((field) => {
            const yOffset = panelYOffsets?.[panelKeyForY(field.resolved_y_mm)] ?? 0;
            return (
              <ResolvedFieldElement
                key={field.field_key}
                field={field}
                cardWidth={width_mm}
                cardHeight={height_mm}
                highlight={highlightFieldKeys?.has(field.field_key)}
                yOffsetMm={yOffset}
              />
            );
          })}
        </div>

        {/* Perforation line — dotted, lighter than fold lines */}
        {perforationAsset && (
          <div
            className="absolute pointer-events-none"
            style={{
              top: `${(perforationAsset.resolved_y_mm / height_mm) * 100}%`,
              left: 0,
              width: '100%',
              height: 0,
              borderTop: '1.5px dotted rgba(180, 160, 140, 0.5)',
              zIndex: Z_PERFORATION,
            }}
          />
        )}

        {/* Divider line — subtle hairline between timeline and guest info */}
        {dividerAsset && (
          <div
            className="absolute pointer-events-none"
            style={{
              top: `${((dividerAsset.resolved_y_mm + (panelYOffsets?.['panel_3'] ?? 0)) / height_mm) * 100}%`,
              left: `${(dividerAsset.resolved_x_mm / width_mm) * 100}%`,
              width: `${(dividerAsset.resolved_width_mm / width_mm) * 100}%`,
              height: `${(dividerAsset.resolved_height_mm / height_mm) * 100}%`,
              backgroundColor: `rgba(26, 26, 26, ${dividerAsset.resolved_opacity})`,
              zIndex: dividerAsset.resolved_z_index,
            }}
          />
        )}

        {/* Panel overlays — fold lines and labels */}
        {showPanelOverlays && (
          <>
            {/* Fold lines */}
            {FOLD_LINES_MM.map((yMm) => (
              <div
                key={`fold-${yMm}`}
                className="absolute pointer-events-none"
                style={{
                  zIndex: Z_OVERLAYS,
                  top: `${(yMm / height_mm) * 100}%`,
                  left: 0,
                  width: '100%',
                  height: 0,
                  borderTop: '1px dashed rgba(120, 100, 80, 0.35)',
                }}
              />
            ))}

            {/* Panel labels */}
            {PANELS.map((panel, i) => {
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
}: {
  field: ResolvedField;
  cardWidth: number;
  cardHeight: number;
  highlight?: boolean;
  yOffsetMm?: number;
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

  return (
    <div
      className="absolute"
      style={{
        top: `${topPct}%`,
        left: `${leftPct}%`,
        width: `${widthPct}%`,
        ...(highlight
          ? { outline: '1px solid rgba(217, 119, 6, 0.5)', borderRadius: '2px' }
          : undefined),
      }}
    >
      <span
        className="block w-full"
        style={{
          ...typoStyles(typo, fontSize, field.resolved_color_hex),
          whiteSpace: field.field_type === 'textarea' ? 'pre-line' : 'nowrap',
          overflow: 'hidden',
          overflowWrap: 'break-word',
        }}
      >
        {field.rendered_text}
      </span>
    </div>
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
