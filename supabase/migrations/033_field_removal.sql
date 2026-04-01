-- Allow designs to remove template fields without modifying the template.
-- is_removed = true means the field is excluded from this design entirely.
ALTER TABLE dpi_field_overrides ADD COLUMN IF NOT EXISTS is_removed boolean DEFAULT false;
