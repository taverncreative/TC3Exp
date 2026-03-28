/**
 * TC3 — Auto-Fit Engine (V1)
 *
 * Character-count heuristic for estimating font size needed to fit text
 * within a field width. Auto-shrinks up to 20% from the target size.
 *
 * Pure function — no DOM, no side effects.
 */

import type { TypographyPresetSnapshot } from '../types/schema';

export const PT_TO_MM = 0.3528; // 1pt = 0.3528mm

const BASE_CHAR_WIDTH_FACTOR = 0.55;
const UPPERCASE_BUMP = 0.12;
const MAX_SHRINK_RATIO = 0.8; // Never shrink below 80% of target size

/**
 * Estimates the font size (in pt) needed to fit `text` within a field.
 * Starts at the target size and auto-shrinks up to 20% if text is too long.
 *
 * @param text - The display text to fit
 * @param presetPt - The typography preset's font size (used as default target)
 * @param targetPtOverride - Explicit font size override (null = use preset)
 * @param fieldWidthPct - Field width as percentage of card width
 * @param cardWidthMm - Card width in mm
 * @param typo - Typography preset (for text_transform and letter_spacing)
 * @returns The fitted font size in pt
 */
export function autoFitFontSize(
  text: string,
  presetPt: number,
  targetPtOverride: number | null,
  _unused: number | null, // kept for API compat, ignored
  fieldWidthPct: number,
  cardWidthMm: number,
  typo: TypographyPresetSnapshot,
): number {
  const targetPt = targetPtOverride ?? presetPt;
  const floor = targetPt * MAX_SHRINK_RATIO; // Never below 80% of target

  if (text.length === 0) return targetPt;

  // For multi-line text, fit against the longest single line
  const lines = text.split('\n');
  const longestLine = lines.reduce((a, b) => (a.length >= b.length ? a : b), '');
  const fitText = longestLine;

  // Adjust char width factor for uppercase and letter-spacing
  let charFactor = BASE_CHAR_WIDTH_FACTOR;
  if (typo.text_transform === 'uppercase') {
    charFactor += UPPERCASE_BUMP;
  }
  charFactor += typo.letter_spacing_em;

  // Available width in mm
  const availableWidthMm = (fieldWidthPct / 100) * cardWidthMm;

  // Estimated text width in mm at the target font size
  const charWidthMm = targetPt * PT_TO_MM * charFactor;
  const estimatedTextWidthMm = fitText.length * charWidthMm;

  if (estimatedTextWidthMm <= availableWidthMm) {
    return targetPt;
  }

  // Scale down proportionally, capped at 20% reduction
  const scaleFactor = availableWidthMm / estimatedTextWidthMm;
  const scaledPt = targetPt * scaleFactor;

  return Math.max(scaledPt, floor);
}
