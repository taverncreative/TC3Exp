-- Add repeater_columns to dpi_custom_fields and field_templates
ALTER TABLE dpi_custom_fields
  ADD COLUMN IF NOT EXISTS repeater_columns integer NOT NULL DEFAULT 1;

ALTER TABLE field_templates
  ADD COLUMN IF NOT EXISTS repeater_columns integer NOT NULL DEFAULT 1;
