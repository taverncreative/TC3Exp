/**
 * Panel Derivation Engine
 *
 * Computes panels from fold lines and card dimensions.
 * Supports mixed-axis folds (both vertical and horizontal)
 * which produce a grid of panels.
 */

import type { FoldLineSpec, DerivedPanel } from '@/lib/types/artboard';

const DEFAULT_SAFETY_MARGIN_MM = 5;
const MIN_PANEL_DIMENSION_MM = 10;

/** Row labels: A, B, C, ... Z, AA, AB, ... */
function rowLabel(index: number): string {
  let label = '';
  let n = index;
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return label;
}

/** Column labels: 1, 2, 3, ... */
function colLabel(index: number): string {
  return String(index + 1);
}

/**
 * Derive panels from fold lines and card dimensions.
 *
 * For vertical folds (axis='x'), the artboard is split into columns.
 * For horizontal folds (axis='y'), the artboard is split into rows.
 * Mixed-axis folds produce a grid (rows × columns).
 * No folds → single panel covering the full artboard.
 *
 * @param width_mm   Card width in mm
 * @param height_mm  Card height in mm
 * @param foldLines  Fold line specifications
 * @param safetyMargin  Margin from card edges and fold lines (default 5mm)
 * @returns Array of derived panels, ordered row-major (r0_c0, r0_c1, ..., r1_c0, ...)
 */
export function derivePanels(
  width_mm: number,
  height_mm: number,
  foldLines: FoldLineSpec[],
  safetyMargin: number = DEFAULT_SAFETY_MARGIN_MM,
): DerivedPanel[] {
  // Separate folds by axis and sort by position
  const xFolds = foldLines
    .filter((f) => f.axis === 'x')
    .map((f) => f.position_mm)
    .filter((p) => p > 0 && p < width_mm)
    .sort((a, b) => a - b);

  const yFolds = foldLines
    .filter((f) => f.axis === 'y')
    .map((f) => f.position_mm)
    .filter((p) => p > 0 && p < height_mm)
    .sort((a, b) => a - b);

  // Build boundaries (deduplicated)
  const colBounds = dedup([0, ...xFolds, width_mm]);
  const rowBounds = dedup([0, ...yFolds, height_mm]);

  const panels: DerivedPanel[] = [];

  for (let r = 0; r < rowBounds.length - 1; r++) {
    for (let c = 0; c < colBounds.length - 1; c++) {
      const x_start = colBounds[c];
      const x_end = colBounds[c + 1];
      const y_start = rowBounds[r];
      const y_end = rowBounds[r + 1];
      const w = x_end - x_start;
      const h = y_end - y_start;

      // Skip panels that are too small
      if (w < MIN_PANEL_DIMENSION_MM || h < MIN_PANEL_DIMENSION_MM) continue;

      // Safe zone: margin from card edges AND fold lines
      const safe_x_start = x_start + safetyMargin;
      const safe_x_end = x_end - safetyMargin;
      const safe_y_start = y_start + safetyMargin;
      const safe_y_end = y_end - safetyMargin;

      // Label: single-axis → just row or col label; grid → "A1", "B2", etc.
      const isGrid = rowBounds.length > 2 && colBounds.length > 2;
      const isSingleRow = rowBounds.length === 2;
      let label: string;
      if (isGrid) {
        label = `${rowLabel(r)}${colLabel(c)}`;
      } else if (isSingleRow) {
        label = `Panel ${colLabel(c)}`;
      } else {
        label = `Panel ${rowLabel(r)}`;
      }

      panels.push({
        key: `r${r}_c${c}`,
        row: r,
        col: c,
        label,
        x_start_mm: x_start,
        x_end_mm: x_end,
        y_start_mm: y_start,
        y_end_mm: y_end,
        width_mm: w,
        height_mm: h,
        safe_x_start_mm: Math.min(safe_x_start, safe_x_end),
        safe_x_end_mm: Math.max(safe_x_start, safe_x_end),
        safe_y_start_mm: Math.min(safe_y_start, safe_y_end),
        safe_y_end_mm: Math.max(safe_y_start, safe_y_end),
      });
    }
  }

  return panels;
}

/** Deduplicate sorted numbers */
function dedup(arr: number[]): number[] {
  const result: number[] = [];
  for (const v of arr) {
    if (result.length === 0 || Math.abs(v - result[result.length - 1]) > 0.01) {
      result.push(v);
    }
  }
  return result;
}

/**
 * Find the panel that contains a given point.
 * Useful for hit-testing clicks on the artboard preview.
 */
export function panelAtPoint(
  panels: DerivedPanel[],
  x_mm: number,
  y_mm: number,
): DerivedPanel | undefined {
  return panels.find(
    (p) =>
      x_mm >= p.x_start_mm &&
      x_mm <= p.x_end_mm &&
      y_mm >= p.y_start_mm &&
      y_mm <= p.y_end_mm,
  );
}

/**
 * Validate fold lines against card dimensions.
 * Returns an array of validation error messages (empty = valid).
 */
export function validateFoldLines(
  width_mm: number,
  height_mm: number,
  foldLines: FoldLineSpec[],
): string[] {
  const errors: string[] = [];

  for (const fold of foldLines) {
    const max = fold.axis === 'x' ? width_mm : height_mm;
    const axisLabel = fold.axis === 'x' ? 'vertical' : 'horizontal';

    if (fold.position_mm <= 0) {
      errors.push(`${axisLabel} fold at ${fold.position_mm}mm must be > 0`);
    } else if (fold.position_mm >= max) {
      errors.push(`${axisLabel} fold at ${fold.position_mm}mm must be < ${max}mm`);
    }
  }

  // Check for folds too close together (would create panels smaller than minimum)
  const xPositions = [0, ...foldLines.filter((f) => f.axis === 'x').map((f) => f.position_mm).sort((a, b) => a - b), width_mm];
  const yPositions = [0, ...foldLines.filter((f) => f.axis === 'y').map((f) => f.position_mm).sort((a, b) => a - b), height_mm];

  for (let i = 0; i < xPositions.length - 1; i++) {
    const gap = xPositions[i + 1] - xPositions[i];
    if (gap > 0 && gap < MIN_PANEL_DIMENSION_MM) {
      errors.push(`Column between ${xPositions[i]}mm and ${xPositions[i + 1]}mm is too narrow (${gap.toFixed(1)}mm, minimum ${MIN_PANEL_DIMENSION_MM}mm)`);
    }
  }

  for (let i = 0; i < yPositions.length - 1; i++) {
    const gap = yPositions[i + 1] - yPositions[i];
    if (gap > 0 && gap < MIN_PANEL_DIMENSION_MM) {
      errors.push(`Row between ${yPositions[i]}mm and ${yPositions[i + 1]}mm is too short (${gap.toFixed(1)}mm, minimum ${MIN_PANEL_DIMENSION_MM}mm)`);
    }
  }

  return errors;
}
