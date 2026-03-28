-- Separate accent colour control for the connector in paired_names fields
ALTER TABLE layout_template_fields ADD COLUMN IF NOT EXISTS connector_is_accent_colored boolean NOT NULL DEFAULT false;
ALTER TABLE dpi_field_overrides ADD COLUMN IF NOT EXISTS connector_is_accent_colored boolean;
