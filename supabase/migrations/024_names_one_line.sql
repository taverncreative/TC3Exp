-- Option to render paired names on a single line instead of stacked
ALTER TABLE layout_template_fields ADD COLUMN IF NOT EXISTS names_on_one_line boolean NOT NULL DEFAULT false;
ALTER TABLE dpi_field_overrides ADD COLUMN IF NOT EXISTS names_on_one_line boolean;
