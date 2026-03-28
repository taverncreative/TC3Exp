-- Per-design field visibility: hide a template field on a specific design
-- without removing it from the template (which would affect all designs)
ALTER TABLE dpi_field_overrides ADD COLUMN IF NOT EXISTS is_hidden boolean DEFAULT false;
