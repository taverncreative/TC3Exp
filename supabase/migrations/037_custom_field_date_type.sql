-- Add 'date' to the custom field type constraint
ALTER TABLE dpi_custom_fields DROP CONSTRAINT IF EXISTS dpi_custom_fields_field_type_check;
ALTER TABLE dpi_custom_fields ADD CONSTRAINT dpi_custom_fields_field_type_check
  CHECK (field_type IN ('short_text', 'long_text', 'repeater', 'names', 'date'));

-- Add display_format column for date fields (e.g. 'DD.MM.YY', 'D MMMM YYYY')
ALTER TABLE dpi_custom_fields
  ADD COLUMN IF NOT EXISTS display_format text DEFAULT NULL;
