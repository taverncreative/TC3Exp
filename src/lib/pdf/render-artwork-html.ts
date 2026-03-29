/**
 * TC3 — Artwork HTML Renderer
 *
 * Pure function that builds a self-contained HTML document from a ResolvedSide
 * and ProductTemplateSpec. The output is a static HTML string with inline styles
 * at exact pixel dimensions for the target DPI — ready for Puppeteer screenshot.
 *
 * This renders from Layer 3 (ResolvedLayout) only. All positions, font sizes,
 * and colours are pre-computed. No React, no hooks, no Tailwind.
 *
 * Asset URLs must already be normalised before calling this function.
 * Normalisation happens in rasterise-artwork.ts.
 */

import type {
  ResolvedSide,
  ResolvedField,
  ResolvedAsset,
  ProductTemplateSpec,
} from '../types/schema';
import path from 'path';
import { readFileSync } from 'fs';

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Renders one side of the artwork as a self-contained HTML string.
 *
 * @param side - The resolved side (front or back) to render
 * @param spec - Product template spec (dimensions, bleed, DPI)
 * @returns A complete HTML document string
 */
export function renderArtworkHtml(
  side: ResolvedSide,
  spec: ProductTemplateSpec,
): string {
  const dpi = spec.dpi || 300;

  // Page dimensions including bleed
  const pageWidthMm = spec.width_mm + spec.bleed_mm * 2;
  const pageHeightMm = spec.height_mm + spec.bleed_mm * 2;
  const pageWidthPx = mmToPx(pageWidthMm, dpi);
  const pageHeightPx = mmToPx(pageHeightMm, dpi);

  // Sort assets by z_index (lowest first = painted first)
  const sortedAssets = [...side.assets].sort(
    (a, b) => a.resolved_z_index - b.resolved_z_index,
  );

  const assetElements = sortedAssets
    .map((asset) => renderAsset(asset, spec, dpi))
    .join('\n');

  const fieldElements = side.fields
    .map((field) => renderField(field, spec, dpi))
    .join('\n');

  const fontFaces = buildFontFaces();

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
${fontFaces}
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    width: ${pageWidthPx}px;
    height: ${pageHeightPx}px;
    overflow: hidden;
    background: #ffffff;
  }
  .page {
    position: relative;
    width: ${pageWidthPx}px;
    height: ${pageHeightPx}px;
    overflow: hidden;
  }
</style>
</head>
<body>
<div class="page">
${assetElements}
${fieldElements}
</div>
</body>
</html>`;
}

// =============================================================================
// ASSET RENDERING
// =============================================================================

function renderAsset(
  asset: ResolvedAsset,
  spec: ProductTemplateSpec,
  dpi: number,
): string {
  const isImage =
    asset.asset_url.startsWith('http') ||
    asset.asset_url.startsWith('/') ||
    asset.asset_url.startsWith('data:') ||
    asset.asset_url.startsWith('file:');

  if (!isImage) return '';

  const bleedMm = spec.bleed_mm;

  // Full-bleed detection: same threshold as generate-pdf.tsx
  const isFullBleed =
    asset.resolved_width_mm >= spec.width_mm * 0.95 &&
    asset.resolved_height_mm >= spec.height_mm * 0.95;

  const xMm = isFullBleed ? asset.resolved_x_mm : asset.resolved_x_mm + bleedMm;
  const yMm = isFullBleed ? asset.resolved_y_mm : asset.resolved_y_mm + bleedMm;
  const wMm = isFullBleed ? asset.resolved_width_mm + bleedMm * 2 : asset.resolved_width_mm;
  const hMm = isFullBleed ? asset.resolved_height_mm + bleedMm * 2 : asset.resolved_height_mm;

  const left = mmToPx(xMm, dpi);
  const top = mmToPx(yMm, dpi);
  const width = mmToPx(wMm, dpi);
  const height = mmToPx(hMm, dpi);

  // Use background-image instead of <img> to avoid broken-image icons
  // when an asset fails to decode. A failed background-image is invisible
  // (shows page background), which is always safe for print output.
  return `<div style="position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px;opacity:${asset.resolved_opacity};background:url('${escapeHtml(asset.asset_url)}') center/cover no-repeat;"></div>`;
}

// =============================================================================
// FIELD RENDERING
// =============================================================================

function renderField(
  field: ResolvedField,
  spec: ProductTemplateSpec,
  dpi: number,
): string {
  // Paired names: render as 3-line block (name1, connector, name2)
  if (field.field_type === 'paired_names' && field.resolved_lines.length >= 3) {
    return renderPairedNames(field, spec, dpi);
  }

  const text = field.rendered_text;
  if (!text) return '';

  const bleedMm = spec.bleed_mm;
  const left = mmToPx(field.resolved_x_mm + bleedMm, dpi);
  const top = mmToPx(field.resolved_y_mm + bleedMm, dpi);
  const width = mmToPx(field.resolved_width_mm, dpi);
  const fontSize = ptToPx(field.resolved_font_size_pt, dpi);

  const style = [
    `position:absolute`,
    `left:${left}px`,
    `top:${top}px`,
    `width:${width}px`,
    `font-family:'${field.resolved_font_family}',serif`,
    `font-size:${fontSize}px`,
    `font-weight:${field.resolved_font_weight}`,
    `font-style:${field.resolved_font_style}`,
    `letter-spacing:${field.resolved_letter_spacing_em}em`,
    `line-height:${field.resolved_line_height_ratio}`,
    `text-align:${field.resolved_text_align}`,
    `text-transform:${field.resolved_text_transform}`,
    `color:${field.resolved_color_hex}`,
    `white-space:pre-line`,
    `overflow:visible`,
  ].join(';');

  return `<div style="${style}">${escapeHtml(text)}</div>`;
}

function renderPairedNames(
  field: ResolvedField,
  spec: ProductTemplateSpec,
  dpi: number,
): string {
  const [name1, connector, name2] = field.resolved_lines;
  const bleedMm = spec.bleed_mm;
  const left = mmToPx(field.resolved_x_mm + bleedMm, dpi);
  const top = mmToPx(field.resolved_y_mm + bleedMm, dpi);
  const width = mmToPx(field.resolved_width_mm, dpi);
  const nameFontSize = ptToPx(field.resolved_font_size_pt, dpi);

  // Connector scaled to 62.5% of names — same ratio as generate-pdf.tsx
  const connFontSize = ptToPx(field.resolved_font_size_pt * 0.625, dpi);
  // 1mm gap above and below connector — same as generate-pdf.tsx
  const connMargin = mmToPx(1, dpi);

  const baseStyle = [
    `font-family:'${field.resolved_font_family}',serif`,
    `font-weight:${field.resolved_font_weight}`,
    `font-style:${field.resolved_font_style}`,
    `letter-spacing:${field.resolved_letter_spacing_em}em`,
    `line-height:${field.resolved_line_height_ratio}`,
    `text-align:${field.resolved_text_align}`,
    `color:${field.resolved_color_hex}`,
    `text-transform:${field.resolved_text_transform}`,
  ].join(';');

  const containerStyle = [
    `position:absolute`,
    `left:${left}px`,
    `top:${top}px`,
    `width:${width}px`,
    `display:flex`,
    `flex-direction:column`,
    `align-items:center`,
  ].join(';');

  return `<div style="${containerStyle}">
  <div style="${baseStyle};font-size:${nameFontSize}px;width:100%;overflow:visible;white-space:nowrap;">${escapeHtml(name1)}</div>
  <div style="${baseStyle};font-size:${connFontSize}px;margin-top:${connMargin}px;margin-bottom:${connMargin}px;">${escapeHtml(connector)}</div>
  <div style="${baseStyle};font-size:${nameFontSize}px;width:100%;overflow:visible;white-space:nowrap;">${escapeHtml(name2)}</div>
</div>`;
}

// =============================================================================
// FONT EMBEDDING
// =============================================================================

interface FontEntry {
  family: string;
  weight: number;
  style: string;
  file: string;
}

const FONT_MANIFEST: FontEntry[] = [
  { family: 'Cormorant Garamond', weight: 400, style: 'normal', file: 'cormorant-garamond-regular.ttf' },
  { family: 'Cormorant Garamond', weight: 500, style: 'normal', file: 'cormorant-garamond-medium.ttf' },
  { family: 'Cormorant Garamond', weight: 600, style: 'normal', file: 'cormorant-garamond-semibold.ttf' },
  { family: 'Montserrat', weight: 300, style: 'normal', file: 'montserrat-light.ttf' },
  { family: 'Montserrat', weight: 400, style: 'normal', file: 'montserrat-regular.ttf' },
  { family: 'Montserrat', weight: 600, style: 'normal', file: 'montserrat-semibold.ttf' },
];

// Cache: font files are read once per process and reused
let fontFacesCache: string | null = null;

function buildFontFaces(): string {
  if (fontFacesCache) return fontFacesCache;

  const fontsDir = path.join(process.cwd(), 'public', 'fonts');
  const faces = FONT_MANIFEST.map((entry) => {
    const filePath = path.join(fontsDir, entry.file);
    const b64 = readFileSync(filePath).toString('base64');
    return `  @font-face {
    font-family: '${entry.family}';
    font-weight: ${entry.weight};
    font-style: ${entry.style};
    src: url('data:font/truetype;base64,${b64}') format('truetype');
  }`;
  });

  fontFacesCache = faces.join('\n');
  return fontFacesCache;
}

// =============================================================================
// UNIT CONVERSIONS
// =============================================================================

/** Convert millimetres to pixels at target DPI. */
function mmToPx(mm: number, dpi: number): number {
  return Math.round((mm / 25.4) * dpi);
}

/** Convert typographic points to pixels at target DPI. 1pt = 1/72 inch. */
function ptToPx(pt: number, dpi: number): number {
  return Math.round((pt / 72) * dpi);
}

// =============================================================================
// HTML ESCAPING
// =============================================================================

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
