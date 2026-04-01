-- =============================================================================
-- 039: Gatefold Invitation Product Type + Template Setup
--
-- Adds the gatefold-invitation product type and a base layout template
-- with 3 inside panels (Guest Info, Wording, Timeline) + front gate.
--
-- No schema changes (no ALTER TABLE). Data inserts only.
-- All IDs are auto-generated UUIDs; rows referenced by slug/name.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PRODUCT TYPE
-- ---------------------------------------------------------------------------

INSERT INTO product_types (name, slug, description, sort_order, is_active)
VALUES (
  'Gatefold Invitation',
  'gatefold-invitation',
  'Gatefold invitation — 3 inside panels, 2 folds, 254×177.8mm flat (10×7")',
  3,
  true
);

-- ---------------------------------------------------------------------------
-- PRODUCT TEMPLATE — 254×177.8mm landscape, 3mm bleed, 300 DPI
-- ---------------------------------------------------------------------------

INSERT INTO product_templates (name, slug, width_mm, height_mm, bleed_mm, dpi, orientation, description, is_active)
VALUES (
  'Gatefold 254×178',
  'gatefold-254x178',
  254,
  177.8,
  3,
  300,
  'landscape',
  'Gatefold invitation, 254×177.8mm flat (10×7"), folds to 127×177.8mm (5×7")',
  true
);

-- ---------------------------------------------------------------------------
-- TYPOGRAPHY PRESETS — gatefold-specific
-- ---------------------------------------------------------------------------

INSERT INTO typography_presets (name, font_family, font_weight, font_style, font_size_pt, line_height_ratio, letter_spacing_em, text_transform, text_align, color_hex)
VALUES
  -- Front: display fonts
  ('Gatefold Names Display', 'Cormorant Garamond', 600, 'normal', 28, 1.2, 0.04, 'none', 'center', '#1a1a1a'),
  ('Gatefold Connector', 'Cormorant Garamond', 400, 'italic', 16, 1.2, 0, 'none', 'center', '#1a1a1a'),
  ('Gatefold Flap Text', 'Montserrat', 400, 'normal', 7.5, 1.89, 0.1, 'uppercase', 'center', '#1a1a1a'),

  -- Inside Centre: invitation wording
  ('Gatefold Wording Heading', 'Montserrat', 400, 'normal', 7.5, 1.89, 0.1, 'uppercase', 'center', '#1a1a1a'),
  ('Gatefold Wording Body', 'Montserrat', 400, 'normal', 7.5, 1.89, 0.1, 'uppercase', 'center', '#1a1a1a'),

  -- Inside Left: guest info
  ('Gatefold Guest Info Heading', 'Montserrat', 400, 'normal', 7, 1.89, 0.1, 'uppercase', 'center', '#1a1a1a'),
  ('Gatefold Guest Info Body', 'Montserrat', 400, 'normal', 7, 1.89, 0.1, 'uppercase', 'center', '#1a1a1a'),

  -- Inside Right: vertical timeline
  ('Gatefold Timeline Title', 'Montserrat', 400, 'normal', 6, 1.3, 0.08, 'uppercase', 'left', '#1a1a1a'),
  ('Gatefold Timeline Time', 'Montserrat', 400, 'normal', 5.5, 1.3, 0.04, 'uppercase', 'left', '#1a1a1a');

-- ---------------------------------------------------------------------------
-- LAYOUT TEMPLATE
-- ---------------------------------------------------------------------------

INSERT INTO layout_templates (product_template_id, name, slug, description, current_version, is_active)
SELECT
  pt.id,
  'Classic Gatefold Layout',
  'classic-gatefold',
  'Gatefold: Front gate → Inside left (guest info) + Centre (wording) + Right (timeline)',
  1,
  true
FROM product_templates pt
WHERE pt.slug = 'gatefold-254x178';

-- ---------------------------------------------------------------------------
-- LAYOUT TEMPLATE VERSION (immutable snapshot)
-- ---------------------------------------------------------------------------

INSERT INTO layout_template_versions (layout_template_id, version_number, snapshot_data, change_notes)
SELECT
  lt.id,
  1,
  '{}'::jsonb,
  'Initial version'
FROM layout_templates lt
WHERE lt.slug = 'classic-gatefold';

-- ---------------------------------------------------------------------------
-- LAYOUT TEMPLATE FIELDS
--
-- Front: couple names + flap text (date, tagline, venue)
-- Inside Centre: invitation wording fields
-- Inside Left: guest info section heading (repeater entries are code-computed)
-- Inside Right: timeline is fully code-computed
-- ---------------------------------------------------------------------------

-- Front: Couple names (centred on full 254mm artboard)
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  max_characters, is_required, sort_order, typography_preset_id,
  y_position_mm, x_center_mm, width_pct, is_accent_colored, connector_is_accent_colored,
  min_font_size_pt, names_connector, connector_preset_id,
  names_on_one_line, names_line_spacing_mm
)
SELECT
  lt.id, 'couple_names', 'Names', 'front', 'front', 'paired_names',
  30, true, 1, tp_names.id,
  55, 127, 50, true, false,
  18, '&', tp_conn.id,
  false, -4
FROM layout_templates lt
CROSS JOIN typography_presets tp_names
CROSS JOIN typography_presets tp_conn
WHERE lt.slug = 'classic-gatefold'
  AND tp_names.name = 'Gatefold Names Display'
  AND tp_conn.name = 'Gatefold Connector';

-- Front: Date (left flap)
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  is_required, sort_order, typography_preset_id,
  y_position_mm, x_center_mm, width_pct, is_accent_colored,
  min_font_size_pt, display_format, stroke_weight_px
)
SELECT
  lt.id, 'event_date', 'Date', 'front', 'front', 'date',
  true, 2, tp.id,
  120, 31.75, 20, false,
  6, 'DD.MM.YY', 0.2
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-gatefold'
  AND tp.name = 'Gatefold Flap Text';

-- Front: Tagline (right flap)
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, x_center_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters, stroke_weight_px
)
SELECT
  lt.id, 'tagline', 'Tagline', 'front', 'front', 'text',
  'We''re getting married!', false, 3, tp.id,
  120, 222.25, 20, false,
  6, 40, 0.2
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-gatefold'
  AND tp.name = 'Gatefold Flap Text';

-- Front: Venue (bottom centre)
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, x_center_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters, stroke_weight_px
)
SELECT
  lt.id, 'venue_name', 'Venue', 'front', 'front', 'text',
  'Kent, UK', false, 4, tp.id,
  140, 127, 40, false,
  6, 50, 0.2
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-gatefold'
  AND tp.name = 'Gatefold Flap Text';

-- Inside Centre: Invitation heading
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, x_center_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters, stroke_weight_px
)
SELECT
  lt.id, 'wording_heading', 'Invitation Heading', 'back', 'inside_centre', 'text',
  'Together with their families', false, 10, tp.id,
  30, 127, 80, false,
  6, 80, 0.2
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-gatefold'
  AND tp.name = 'Gatefold Wording Heading';

-- Inside Centre: Names (wording)
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  max_characters, is_required, sort_order, typography_preset_id,
  y_position_mm, x_center_mm, width_pct, is_accent_colored, connector_is_accent_colored,
  min_font_size_pt, names_connector, connector_preset_id,
  names_on_one_line, names_line_spacing_mm
)
SELECT
  lt.id, 'wording_names', 'Names (Wording)', 'back', 'inside_centre', 'paired_names',
  30, true, 11, tp_names.id,
  45, 127, 85, true, false,
  14, '&', tp_conn.id,
  false, -4
FROM layout_templates lt
CROSS JOIN typography_presets tp_names
CROSS JOIN typography_presets tp_conn
WHERE lt.slug = 'classic-gatefold'
  AND tp_names.name = 'Gatefold Names Display'
  AND tp_conn.name = 'Gatefold Connector';

-- Inside Centre: Invitation wording body
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, x_center_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters, max_lines, stroke_weight_px
)
SELECT
  lt.id, 'wording_body', 'Invitation Wording', 'back', 'inside_centre', 'textarea',
  'Request the pleasure of your company...', true, 12, tp.id,
  90, 127, 75, false,
  6, 400, 8, 0.2
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-gatefold'
  AND tp.name = 'Gatefold Wording Body';

-- Inside Left: Guest info section heading
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, x_center_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters, stroke_weight_px
)
SELECT
  lt.id, 'guest_section_heading', 'Guest Info Section Title', 'back', 'inside_left', 'text',
  'Guest Information', false, 20, tp.id,
  10, 31.75, 80, true,
  5, 40, 0.2
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-gatefold'
  AND tp.name = 'Gatefold Guest Info Heading';

-- ---------------------------------------------------------------------------
-- LAYOUT TEMPLATE ZONES
-- ---------------------------------------------------------------------------

INSERT INTO layout_template_zones (layout_template_id, zone_type, name, side, top_mm, left_mm, width_mm, height_mm, notes)
SELECT lt.id, 'safe', 'Front Safe Zone', 'front', 5, 5, 244, 167.8, 'Full front gate safe zone — 5mm from edges'
FROM layout_templates lt WHERE lt.slug = 'classic-gatefold';

INSERT INTO layout_template_zones (layout_template_id, zone_type, name, side, top_mm, left_mm, width_mm, height_mm, notes)
SELECT lt.id, 'safe', 'Inside Left Safe Zone', 'back', 5, 5, 53.5, 167.8, 'Inside left panel — 5mm from edges and fold'
FROM layout_templates lt WHERE lt.slug = 'classic-gatefold';

INSERT INTO layout_template_zones (layout_template_id, zone_type, name, side, top_mm, left_mm, width_mm, height_mm, notes)
SELECT lt.id, 'safe', 'Inside Centre Safe Zone', 'back', 5, 68.5, 117, 167.8, 'Inside centre panel — 5mm from folds'
FROM layout_templates lt WHERE lt.slug = 'classic-gatefold';

INSERT INTO layout_template_zones (layout_template_id, zone_type, name, side, top_mm, left_mm, width_mm, height_mm, notes)
SELECT lt.id, 'safe', 'Inside Right Safe Zone', 'back', 5, 195.5, 53.5, 167.8, 'Inside right panel — 5mm from fold and edge'
FROM layout_templates lt WHERE lt.slug = 'classic-gatefold';

-- ---------------------------------------------------------------------------
-- ACCENT RULES
-- ---------------------------------------------------------------------------

INSERT INTO layout_template_accent_rules (layout_template_id, target_type, target_ref, opacity, blend_mode, description)
SELECT lt.id, 'field_text', 'couple_names', 1.0, 'normal', 'Couple names use accent colour'
FROM layout_templates lt WHERE lt.slug = 'classic-gatefold';

INSERT INTO layout_template_accent_rules (layout_template_id, target_type, target_ref, opacity, blend_mode, description)
SELECT lt.id, 'field_text', 'wording_names', 1.0, 'normal', 'Wording names use accent colour'
FROM layout_templates lt WHERE lt.slug = 'classic-gatefold';

INSERT INTO layout_template_accent_rules (layout_template_id, target_type, target_ref, opacity, blend_mode, description)
SELECT lt.id, 'field_text', 'guest_section_heading', 1.0, 'normal', 'Guest info heading uses accent colour'
FROM layout_templates lt WHERE lt.slug = 'classic-gatefold';

INSERT INTO layout_template_accent_rules (layout_template_id, target_type, target_ref, opacity, blend_mode, description)
SELECT lt.id, 'asset_region', 'background', 0.0, 'normal', 'Background artwork (no tint by default)'
FROM layout_templates lt WHERE lt.slug = 'classic-gatefold';

-- ---------------------------------------------------------------------------
-- ASSET SLOTS
-- ---------------------------------------------------------------------------

INSERT INTO layout_template_asset_slots (layout_template_id, slot_key, label, side, z_index, x_mm, y_mm, width_mm, height_mm, opacity, is_required, is_accent_tintable, sort_order)
SELECT lt.id, 'front_background', 'Front Background', 'front', -10, 0, 0, 254, 177.8, 1.0, true, false, 1
FROM layout_templates lt WHERE lt.slug = 'classic-gatefold';

INSERT INTO layout_template_asset_slots (layout_template_id, slot_key, label, side, z_index, x_mm, y_mm, width_mm, height_mm, opacity, is_required, is_accent_tintable, sort_order)
SELECT lt.id, 'front_decoration_top', 'Front Top Decoration', 'front', -5, 0, 0, 254, 30, 1.0, false, true, 2
FROM layout_templates lt WHERE lt.slug = 'classic-gatefold';

INSERT INTO layout_template_asset_slots (layout_template_id, slot_key, label, side, z_index, x_mm, y_mm, width_mm, height_mm, opacity, is_required, is_accent_tintable, sort_order)
SELECT lt.id, 'front_decoration_bottom', 'Front Bottom Decoration', 'front', -5, 0, 150, 254, 27.8, 0.8, false, true, 3
FROM layout_templates lt WHERE lt.slug = 'classic-gatefold';

INSERT INTO layout_template_asset_slots (layout_template_id, slot_key, label, side, z_index, x_mm, y_mm, width_mm, height_mm, opacity, is_required, is_accent_tintable, sort_order)
SELECT lt.id, 'inside_background', 'Inside Background', 'back', -10, 0, 0, 254, 177.8, 1.0, true, false, 4
FROM layout_templates lt WHERE lt.slug = 'classic-gatefold';

-- ---------------------------------------------------------------------------
-- PRICING TEMPLATE
-- ---------------------------------------------------------------------------

INSERT INTO pricing_templates (name, description, currency, is_active)
VALUES ('Standard Gatefold Pricing', 'Quantity pricing for gatefold invitations', 'GBP', true);

INSERT INTO pricing_tiers (pricing_template_id, min_quantity, max_quantity, unit_price_pence, sort_order)
SELECT
  pt.id, v.min_qty, v.max_qty, v.price, v.sort_ord
FROM pricing_templates pt
CROSS JOIN (VALUES
  (1, 24, 550, 1),
  (25, 49, 495, 2),
  (50, 74, 450, 3),
  (75, 99, 420, 4),
  (100, NULL::int, 395, 5)
) AS v(min_qty, max_qty, price, sort_ord)
WHERE pt.name = 'Standard Gatefold Pricing';
