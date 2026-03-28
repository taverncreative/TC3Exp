-- Add stroke weight to field overrides for text stroke effect
ALTER TABLE dpi_field_overrides ADD COLUMN IF NOT EXISTS stroke_weight_px numeric;
ALTER TABLE layout_template_fields ADD COLUMN IF NOT EXISTS stroke_weight_px numeric DEFAULT 0;
