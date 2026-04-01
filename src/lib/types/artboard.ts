/**
 * Artboard Creator Types
 *
 * Types for the dynamic artboard system — fold lines, derived panels,
 * and field placement on custom artboards.
 */

/** Fold line specification stored in product_templates.fold_lines JSONB */
export interface FoldLineSpec {
  id: string;
  axis: 'x' | 'y';        // 'x' = vertical fold line, 'y' = horizontal fold line
  position_mm: number;     // absolute position on the artboard
  label?: string;          // optional human-readable label
}

/**
 * A panel derived at runtime from fold lines + card dimensions.
 * Not stored in the database — computed by `derivePanels()`.
 *
 * For a grid created by mixed-axis folds, panels are keyed as "r{row}_c{col}".
 * For single-axis folds this degenerates to a 1D array:
 *   - Vertical folds only → r0_c0, r0_c1, r0_c2, ...
 *   - Horizontal folds only → r0_c0, r1_c0, r2_c0, ...
 * No folds → single panel r0_c0 covering the full artboard.
 */
export interface DerivedPanel {
  key: string;              // "r0_c0", "r0_c1", "r1_c0", etc.
  row: number;
  col: number;
  label: string;            // human-readable: "A1", "A2", "B1", etc.
  x_start_mm: number;
  x_end_mm: number;
  y_start_mm: number;
  y_end_mm: number;
  width_mm: number;
  height_mm: number;
  safe_x_start_mm: number;
  safe_x_end_mm: number;
  safe_y_start_mm: number;
  safe_y_end_mm: number;
}

/** Field placement within a panel (used during artboard creation UI) */
export interface ArtboardFieldPlacement {
  field_template_id: string;
  panel_key: string;
  side: 'front' | 'back';
  sort_order: number;
}
