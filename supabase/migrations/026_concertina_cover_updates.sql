-- =============================================================================
-- 026: Concertina Cover & Field Updates
--
-- 1. Set stroke_weight_px = 0.2 on all concertina body fields (not couple_names)
-- 2. Change event_date display_format to 'DD.MM.YY'
-- 3. Hide venue_name and venue_address on panel 1 (via dpi_field_overrides)
-- 4. Set x_center_mm for guest_info_col1 (42mm) and guest_info_col2 (106mm)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Stroke weight 0.2 on all concertina body fields (excluding couple_names)
-- ---------------------------------------------------------------------------

UPDATE layout_template_fields
SET stroke_weight_px = 0.2
WHERE layout_template_id = (
  SELECT id FROM layout_templates WHERE slug = 'classic-concertina'
)
AND field_key != 'couple_names';

-- ---------------------------------------------------------------------------
-- 2. Date format DD.MM.YY
-- ---------------------------------------------------------------------------

UPDATE layout_template_fields
SET display_format = 'DD.MM.YY'
WHERE layout_template_id = (
  SELECT id FROM layout_templates WHERE slug = 'classic-concertina'
)
AND field_key = 'event_date';

-- ---------------------------------------------------------------------------
-- 3. Hide venue_name and venue_address on the Botanical Garden concertina
--    (per-design override via dpi_field_overrides)
-- ---------------------------------------------------------------------------

INSERT INTO dpi_field_overrides (dpi_id, layout_field_id, is_hidden)
SELECT dpi.id, ltf.id, true
FROM design_product_instances dpi
CROSS JOIN layout_template_fields ltf
WHERE dpi.slug = 'botanical-garden-concertina'
  AND ltf.layout_template_id = dpi.layout_template_id
  AND ltf.field_key IN ('venue_name', 'venue_address')
ON CONFLICT (dpi_id, layout_field_id) DO UPDATE SET is_hidden = true;

-- ---------------------------------------------------------------------------
-- 4. Guest info column x_center_mm positioning
-- ---------------------------------------------------------------------------

UPDATE layout_template_fields
SET x_center_mm = 42
WHERE layout_template_id = (
  SELECT id FROM layout_templates WHERE slug = 'classic-concertina'
)
AND field_key = 'guest_info_col1';

UPDATE layout_template_fields
SET x_center_mm = 106
WHERE layout_template_id = (
  SELECT id FROM layout_templates WHERE slug = 'classic-concertina'
)
AND field_key = 'guest_info_col2';
