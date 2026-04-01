-- Design Intake V2: design_templates table, design_uploads extensions, product_templates FK fix

-- A. Add product_type_id FK to product_templates (fixes phantom field bug)
ALTER TABLE product_templates
  ADD COLUMN product_type_id uuid REFERENCES product_types(id);

-- Backfill with explicit slug mapping
UPDATE product_templates SET product_type_id = (
  SELECT id FROM product_types WHERE slug = 'concertina-invitation'
) WHERE slug = 'concertina-148x420';

UPDATE product_templates SET product_type_id = (
  SELECT id FROM product_types WHERE slug = 'invitation'
) WHERE product_type_id IS NULL;

ALTER TABLE product_templates ALTER COLUMN product_type_id SET NOT NULL;

CREATE INDEX idx_product_templates_product_type ON product_templates(product_type_id);

-- B. Extend design_uploads with slug, thumbnail, and source ZIP name
ALTER TABLE design_uploads
  ADD COLUMN slug text,
  ADD COLUMN thumbnail_url text,
  ADD COLUMN source_zip_name text;

-- C. Create design_templates (bundles product + layout + default pricing)
CREATE TABLE design_templates (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                        text NOT NULL,
  slug                        text NOT NULL UNIQUE,
  product_template_id         uuid NOT NULL REFERENCES product_templates(id),
  layout_template_id          uuid NOT NULL REFERENCES layout_templates(id),
  default_pricing_template_id uuid REFERENCES pricing_templates(id),
  is_active                   boolean NOT NULL DEFAULT true,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER set_design_templates_updated_at
  BEFORE UPDATE ON design_templates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- D. Seed design templates via SELECT (no hardcoded UUIDs)
INSERT INTO design_templates (name, slug, product_template_id, layout_template_id, default_pricing_template_id)
SELECT
  'A5 Portrait — Centred Floral',
  'a5-centred-floral',
  pt.id,
  lt.id,
  pr.id
FROM product_templates pt
CROSS JOIN layout_templates lt
CROSS JOIN pricing_templates pr
WHERE pt.slug = 'a5-portrait'
  AND lt.slug = 'centred-floral-a5-portrait'
  AND pr.name = 'Standard Invitation Pricing';

INSERT INTO design_templates (name, slug, product_template_id, layout_template_id, default_pricing_template_id)
SELECT
  'Concertina — Classic Layout',
  'concertina-classic',
  pt.id,
  lt.id,
  pr.id
FROM product_templates pt
CROSS JOIN layout_templates lt
CROSS JOIN pricing_templates pr
WHERE pt.slug = 'concertina-148x420'
  AND lt.slug = 'classic-concertina'
  AND pr.name = 'Standard Concertina Pricing';
