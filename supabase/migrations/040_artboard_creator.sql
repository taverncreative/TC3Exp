-- 040_artboard_creator.sql
-- Adds support for dynamic artboard creation with configurable fold lines and panels.
-- All changes are additive — existing product types and templates are unaffected.

-- A. New product type for custom artboards
INSERT INTO product_types (name, slug, description, sort_order, is_active)
VALUES (
  'Custom Artboard',
  'custom-artboard',
  'Admin-defined artboard with configurable fold lines and panels',
  10,
  true
);

-- B. fold_lines JSONB column on product_templates
-- Stores an array of { id, axis, position_mm, label? } objects.
-- NULL for existing templates (no fold lines).
ALTER TABLE product_templates ADD COLUMN IF NOT EXISTS fold_lines jsonb;

-- C. panel_key column on layout_template_fields
-- Maps fields to derived panels (e.g. "r0_c1") for custom artboard layouts.
-- NULL for existing fields which use the `section` column instead.
ALTER TABLE layout_template_fields ADD COLUMN IF NOT EXISTS panel_key text;

-- D. two_sided flag on product_templates
-- Indicates whether the artboard has front + back sides.
ALTER TABLE product_templates ADD COLUMN IF NOT EXISTS two_sided boolean NOT NULL DEFAULT false;

-- E. Update field_templates CHECK constraint to include 'date' and 'timeline'
-- The TS type already includes these but the DB constraint was missing them.
ALTER TABLE field_templates DROP CONSTRAINT IF EXISTS field_templates_field_type_check;
ALTER TABLE field_templates ADD CONSTRAINT field_templates_field_type_check
  CHECK (field_type IN ('short_text', 'long_text', 'repeater', 'names', 'date', 'timeline'));
