/**
 * TC3 — Auto-Fit Engine (V2)
 *
 * Uses canvas text measurement with loaded fonts for accurate font sizing
 * (client-side). Falls back to a character-count heuristic on the server.
 *
 * No arbitrary shrink caps — only a hard minimum of 4pt.
 */

import type { TypographyPresetSnapshot } from '../types/schema';

export const PT_TO_MM = 0.3528; // 1pt = 0.3528mm

const MIN_FONT_PT = 4; // Absolute floor — never go below 4pt
const PT_TO_PX = 96 / 72; // CSS px per pt
const PX_TO_MM = 25.4 / 96; // mm per CSS px

// Heuristic constants (server-side fallback)
const BASE_CHAR_WIDTH_FACTOR = 0.55;
const UPPERCASE_BUMP = 0.12;

/** True when running in a browser with FontFaceSet support */
function isBrowser(): boolean {
  return typeof document !== 'undefined' && typeof document.fonts !== 'undefined';
}

/**
 * Build the CSS font string for canvas measurement.
 * Quotes the font family to handle names with spaces/special chars.
 */
function buildFontStr(fontSizePx: number, typo: TypographyPresetSnapshot): string {
  const style = typo.font_style === 'italic' ? 'italic' : 'normal';
  return `${style} ${typo.font_weight} ${fontSizePx}px "${typo.font_family}"`;
}

/**
 * Ensure the specified font is loaded before measuring.
 * Waits for CustomFontLoader to finish registering all fonts,
 * then waits for document.fonts.ready and checks the specific font.
 */
async function ensureFontLoaded(fontSizePx: number, typo: TypographyPresetSnapshot): Promise<void> {
  if (!isBrowser()) return;

  // Wait for CustomFontLoader to finish registering all custom fonts
  const { customFontsReady } = await import('@/components/custom-font-loader');
  await customFontsReady;
  await document.fonts.ready;

  const checkStr = `${fontSizePx}px "${typo.font_family}"`;
  if (!document.fonts.check(checkStr)) {
    try {
      await document.fonts.load(checkStr);
    } catch {
      // Font may not be available — we'll measure with whatever fallback the browser uses
    }
  }
}

/**
 * Measure text width in mm using Canvas with the real loaded font.
 * Returns null if canvas is unavailable (server-side).
 */
function measureTextWidthMm(
  text: string,
  fontSizePt: number,
  typo: TypographyPresetSnapshot,
): number | null {
  // Apply text-transform before measuring
  const displayText = typo.text_transform === 'uppercase'
    ? text.toUpperCase()
    : typo.text_transform === 'lowercase'
      ? text.toLowerCase()
      : text;

  const fontSizePx = fontSizePt * PT_TO_PX;
  const fontStr = buildFontStr(fontSizePx, typo);

  let ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null = null;

  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      ctx = new OffscreenCanvas(1, 1).getContext('2d');
    } catch { /* fall through */ }
  }

  if (!ctx && typeof document !== 'undefined') {
    try {
      ctx = document.createElement('canvas').getContext('2d');
    } catch { /* fall through */ }
  }

  if (!ctx) return null;

  ctx.font = fontStr;
  const widthPx = ctx.measureText(displayText).width;

  // Add letter-spacing: em units × font size × (charCount - 1)
  const letterSpacingPx = typo.letter_spacing_em * fontSizePx * Math.max(0, displayText.length - 1);

  return (widthPx + letterSpacingPx) * PX_TO_MM;
}

/**
 * Heuristic fallback for server-side (no canvas).
 * Returns estimated text width in mm.
 */
function estimateTextWidthMm(
  text: string,
  fontSizePt: number,
  typo: TypographyPresetSnapshot,
): number {
  const displayText = typo.text_transform === 'uppercase'
    ? text.toUpperCase()
    : text;

  let charFactor = BASE_CHAR_WIDTH_FACTOR;
  if (typo.text_transform === 'uppercase') {
    charFactor += UPPERCASE_BUMP;
  }
  charFactor += typo.letter_spacing_em;

  const charWidthMm = fontSizePt * PT_TO_MM * charFactor;
  return displayText.length * charWidthMm;
}

/**
 * Synchronous version — measures with canvas using whatever fonts are
 * currently loaded. Use in render paths where async is not possible.
 * Falls back to heuristic if canvas is unavailable.
 */
export function autoFitFontSizeSync(
  text: string,
  presetPt: number,
  targetPtOverride: number | null,
  _unused: number | null,
  fieldWidthPct: number,
  cardWidthMm: number,
  typo: TypographyPresetSnapshot,
): number {
  const targetPt = targetPtOverride ?? presetPt;
  if (text.length === 0) return targetPt;

  const lines = text.split('\n');
  const longestLine = lines.reduce((a, b) => (a.length >= b.length ? a : b), '');
  const availableWidthMm = (fieldWidthPct / 100) * cardWidthMm;

  const measuredMm = measureTextWidthMm(longestLine, targetPt, typo);
  if (measuredMm !== null) {
    if (measuredMm <= availableWidthMm) return targetPt;
    return Math.max(targetPt * (availableWidthMm / measuredMm), MIN_FONT_PT);
  }

  const estimatedMm = estimateTextWidthMm(longestLine, targetPt, typo);
  if (estimatedMm <= availableWidthMm) return targetPt;
  return Math.max(targetPt * (availableWidthMm / estimatedMm), MIN_FONT_PT);
}

/**
 * Calculates the font size (in pt) needed to fit `text` within a field.
 *
 * On the client: waits for fonts to load, then measures with the real font.
 * On the server: uses a character-count heuristic.
 *
 * No arbitrary shrink caps — only capped at MIN_FONT_PT (4pt).
 */
export async function autoFitFontSize(
  text: string,
  presetPt: number,
  targetPtOverride: number | null,
  _unused: number | null,
  fieldWidthPct: number,
  cardWidthMm: number,
  typo: TypographyPresetSnapshot,
): Promise<number> {
  const targetPt = targetPtOverride ?? presetPt;

  if (text.length === 0) return targetPt;

  // For multi-line text, fit against the longest single line
  const lines = text.split('\n');
  const longestLine = lines.reduce((a, b) => (a.length >= b.length ? a : b), '');

  // Available width in mm
  const availableWidthMm = (fieldWidthPct / 100) * cardWidthMm;

  // Client path: wait for font, then measure with canvas
  if (isBrowser()) {
    const fontSizePx = targetPt * PT_TO_PX;
    await ensureFontLoaded(fontSizePx, typo);

    const measuredMm = measureTextWidthMm(longestLine, targetPt, typo);
    if (measuredMm !== null) {
      if (measuredMm <= availableWidthMm) return targetPt;
      const scaledPt = targetPt * (availableWidthMm / measuredMm);
      return Math.max(scaledPt, MIN_FONT_PT);
    }
  }

  // Server fallback: heuristic
  const estimatedMm = estimateTextWidthMm(longestLine, targetPt, typo);

  if (estimatedMm <= availableWidthMm) return targetPt;

  const scaleFactor = availableWidthMm / estimatedMm;
  const scaledPt = targetPt * scaleFactor;

  return Math.max(scaledPt, MIN_FONT_PT);
}
