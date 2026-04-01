-- Custom fields per DPI — admin can add short text, long text, and repeater fields
-- These are DPI-specific (not shared across template) and flow through to the
-- customer form and preview via the merge engine.

CREATE TABLE dpi_custom_fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dpi_id uuid NOT NULL REFERENCES design_product_instances(id) ON DELETE CASCADE,
  field_key text NOT NULL,
  field_type text NOT NULL CHECK (field_type IN ('short_text', 'long_text', 'repeater')),
  label text NOT NULL,
  placeholder text,
  default_value text,              -- JSON for repeater: [{"header":"...","body":"..."}]
  sort_order integer NOT NULL DEFAULT 0,
  typography_preset_id uuid REFERENCES typography_presets(id),
  max_font_size_pt numeric,
  width_pct numeric NOT NULL DEFAULT 80,
  is_accent_colored boolean NOT NULL DEFAULT false,
  -- Repeater-specific typography
  repeater_header_preset_id uuid REFERENCES typography_presets(id),
  repeater_body_preset_id uuid REFERENCES typography_presets(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(dpi_id, field_key)
);

-- Index for fast lookups
CREATE INDEX idx_dpi_custom_fields_dpi_id ON dpi_custom_fields(dpi_id);

-- RLS — allow public read so the customer-facing product page can load custom fields
ALTER TABLE dpi_custom_fields ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read access"
  ON dpi_custom_fields FOR SELECT
  USING (true);

CREATE POLICY "Allow service role full access"
  ON dpi_custom_fields FOR ALL
  USING (true)
  WITH CHECK (true);
