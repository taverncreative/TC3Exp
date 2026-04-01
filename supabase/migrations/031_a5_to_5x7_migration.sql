-- Migration: A5 → 5×7 standard invitation size
-- 5×7 inches = 127mm × 177.8mm (already seeded in product_templates)
-- Updates all references from a5-portrait to 5x7-portrait

-- ─── 1. Update layout template to reference 5×7 product template ──────────

UPDATE layout_templates
SET
  product_template_id = (SELECT id FROM product_templates WHERE slug = '5x7-portrait'),
  slug = 'centred-floral-5x7-portrait',
  updated_at = now()
WHERE slug = 'centred-floral-a5-portrait';

-- ─── 2. Update asset slot dimensions (148×210 → 127×177.8) ───────────────

-- Background slot: full bleed
UPDATE layout_template_asset_slots
SET width_mm = 127.00, height_mm = 177.80
WHERE layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-5x7-portrait')
  AND slot_key = 'background';

-- Top decoration slot: full width, keep proportional height
UPDATE layout_template_asset_slots
SET width_mm = 127.00
WHERE layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-5x7-portrait')
  AND slot_key = 'top_decoration';

-- Bottom decoration slot: full width, adjust y position proportionally
-- Original: y=170 on 210mm card → ratio 0.81 → 177.8 * 0.81 ≈ 144
UPDATE layout_template_asset_slots
SET width_mm = 127.00, y_mm = 144.00, height_mm = 34.00
WHERE layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-5x7-portrait')
  AND slot_key = 'bottom_decoration';

-- ─── 3. Update layout template zones ─────────────────────────────────────

-- Top floral exclusion zone: update width
UPDATE layout_template_zones
SET width_mm = 127.00
WHERE layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-5x7-portrait')
  AND name = 'Top Floral Zone';

-- Content safe area: adjust for narrower/shorter card
UPDATE layout_template_zones
SET width_mm = 103.00, height_mm = 100.00
WHERE layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-5x7-portrait')
  AND name = 'Content Safe Area';

-- ─── 4. Update design template seed (A5 → 5×7) ──────────────────────────

UPDATE design_templates
SET
  name = '5×7 Portrait — Centred Floral',
  slug = '5x7-centred-floral',
  product_template_id = (SELECT id FROM product_templates WHERE slug = '5x7-portrait'),
  updated_at = now()
WHERE slug = 'a5-centred-floral';

-- ─── 5. Update existing DPIs that reference a5-portrait ──────────────────

UPDATE design_product_instances
SET
  product_template_id = (SELECT id FROM product_templates WHERE slug = '5x7-portrait'),
  slug = REPLACE(slug, '-a5-invitation', '-5x7-invitation'),
  sku = REPLACE(sku, '-A5P-', '-57P-'),
  updated_at = now()
WHERE product_template_id = (SELECT id FROM product_templates WHERE slug = 'a5-portrait');
