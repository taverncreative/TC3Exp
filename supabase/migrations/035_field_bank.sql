CREATE TABLE field_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  field_type text NOT NULL CHECK (field_type IN ('short_text', 'long_text', 'repeater', 'names')),
  tags text[] NOT NULL DEFAULT '{}',
  config jsonb NOT NULL DEFAULT '{}',
  source_dpi_id uuid REFERENCES design_product_instances(id) ON DELETE SET NULL,
  source_field_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_field_templates_field_type ON field_templates(field_type);
