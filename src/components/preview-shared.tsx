/**
 * TC3 — Shared Preview Utilities
 *
 * Extracted from live-preview.tsx for reuse in reverse-preview.tsx.
 * Contains AssetLayer, typoStyles, and fontSizeCqi.
 */

'use client';

import React from 'react';
import { PT_TO_MM } from '@/lib/engine/auto-fit';
import type {
  EffectiveAssetPlacement,
  TypographyPresetSnapshot,
} from '@/lib/types/schema';

// =============================================================================
// ASSET LAYER
// =============================================================================

export function AssetLayer({
  asset,
  cardWidth,
  cardHeight,
  bleedMm,
}: {
  asset: EffectiveAssetPlacement;
  cardWidth: number;
  cardHeight: number;
  bleedMm: number;
}) {
  // Extend full-bleed backgrounds by bleed amount on each side.
  // A "full-bleed" asset covers >= 95% of both card dimensions.
  const isFullBleed =
    asset.width_mm >= cardWidth * 0.95 && asset.height_mm >= cardHeight * 0.95;

  const xMm = isFullBleed ? asset.x_mm - bleedMm : asset.x_mm;
  const yMm = isFullBleed ? asset.y_mm - bleedMm : asset.y_mm;
  const wMm = isFullBleed ? asset.width_mm + bleedMm * 2 : asset.width_mm;
  const hMm = isFullBleed ? asset.height_mm + bleedMm * 2 : asset.height_mm;

  const left = (xMm / cardWidth) * 100;
  const top = (yMm / cardHeight) * 100;
  const width = (wMm / cardWidth) * 100;
  const height = (hMm / cardHeight) * 100;

  const isImage =
    asset.asset_url.startsWith('http') || asset.asset_url.startsWith('/');

  return (
    <div
      className="absolute"
      style={{
        left: `${left}%`,
        top: `${top}%`,
        width: `${width}%`,
        height: `${height}%`,
      }}
    >
      {isImage ? (
        <img
          src={asset.asset_url}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
          style={{ opacity: asset.opacity }}
          draggable={false}
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{ opacity: asset.opacity, background: '#faf9f7' }}
        />
      )}
    </div>
  );
}

// =============================================================================
// TYPOGRAPHY HELPERS
// =============================================================================

/**
 * Convert a font size in pt to a container-query-relative unit string.
 */
export function fontSizeCqi(fontSizePt: number, cardWidthMm: number): string {
  const fontSizeMm = fontSizePt * PT_TO_MM;
  const pctOfWidth = (fontSizeMm / cardWidthMm) * 100;
  return `${pctOfWidth}cqi`;
}

/**
 * Build CSS properties from a typography preset snapshot.
 *
 * Stroke weight is stored as a slider value and rendered via `-webkit-text-stroke`.
 * A 2× multiplier is applied so that small slider changes (0.3→0.5) produce
 * clearly visible weight changes even on small text (~8px rendered).
 */
export function typoStyles(
  typo: TypographyPresetSnapshot,
  fontSize: string,
  color: string,
  strokeWeightPx?: number,
): React.CSSProperties {
  const styles: React.CSSProperties = {
    fontFamily: typo.font_family,
    fontSize,
    fontWeight: typo.font_weight,
    fontStyle: typo.font_style,
    lineHeight: typo.line_height_ratio,
    letterSpacing: `${typo.letter_spacing_em}em`,
    textTransform: typo.text_transform as React.CSSProperties['textTransform'],
    textAlign: typo.text_align as React.CSSProperties['textAlign'],
    color,
  };
  if (strokeWeightPx && strokeWeightPx > 0) {
    const effective = strokeWeightPx * 2;
    styles.WebkitTextStroke = `${effective}px ${color}`;
  } else if (strokeWeightPx && strokeWeightPx < 0) {
    // Negative stroke → thin the letterforms using a white stroke.
    // Quadratic dampening so small values create subtle changes:
    // -0.1 → 0.02px, -0.2 → 0.08px, -0.5 → 0.5px, -1.0 → 2.0px
    const abs = Math.abs(strokeWeightPx);
    const dampened = abs * abs * 2;
    styles.WebkitTextStroke = `${dampened}px white`;
    styles.paintOrder = 'fill stroke';
  }
  return styles;
}
