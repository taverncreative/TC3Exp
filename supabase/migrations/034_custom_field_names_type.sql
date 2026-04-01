-- Add 'names' (paired_names) as a custom field type,
-- add names-specific columns, and add section column for panel assignment

-- Update the CHECK constraint to allow 'names'
ALTER TABLE dpi_custom_fields DROP CONSTRAINT IF EXISTS dpi_custom_fields_field_type_check;
ALTER TABLE dpi_custom_fields ADD CONSTRAINT dpi_custom_fields_field_type_check
  CHECK (field_type IN ('short_text', 'long_text', 'repeater', 'names'));

-- Add section column for panel assignment (which panel tab the field belongs to)
ALTER TABLE dpi_custom_fields
  ADD COLUMN IF NOT EXISTS section text NOT NULL DEFAULT 'panel_2';

-- Add names-specific columns
ALTER TABLE dpi_custom_fields
  ADD COLUMN IF NOT EXISTS connector_preset_id uuid REFERENCES typography_presets(id),
  ADD COLUMN IF NOT EXISTS names_connector text DEFAULT '&',
  ADD COLUMN IF NOT EXISTS names_on_one_line boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS names_line_spacing_mm numeric DEFAULT -4,
  ADD COLUMN IF NOT EXISTS connector_is_accent_colored boolean NOT NULL DEFAULT false;

-- Add stroke weight for custom fields
ALTER TABLE dpi_custom_fields
  ADD COLUMN IF NOT EXISTS stroke_weight_px numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS letter_spacing_em numeric,
  ADD COLUMN IF NOT EXISTS text_transform text;
