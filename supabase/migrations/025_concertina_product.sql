-- =============================================================================
-- 025: Concertina Invitation Product Type + Template Setup
--
-- Adds the concertina-invitation product type and a base layout template
-- with 4 panels (Cover, Invitation, Timeline, RSVP).
--
-- No schema changes (no ALTER TABLE). Data inserts only.
-- All IDs are auto-generated UUIDs; rows referenced by slug/name.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- PRODUCT TYPE
-- ---------------------------------------------------------------------------

INSERT INTO product_types (name, slug, description, sort_order, is_active)
VALUES (
  'Concertina Invitation',
  'concertina-invitation',
  'Folded concertina invitation — 4 panels, 3 folds, 148×420mm flat',
  2,
  true
);

-- ---------------------------------------------------------------------------
-- PRODUCT TEMPLATE — 148×420mm portrait, 3mm bleed, 300 DPI
-- ---------------------------------------------------------------------------

INSERT INTO product_templates (name, slug, width_mm, height_mm, bleed_mm, dpi, orientation, description, is_active)
VALUES (
  'Concertina 148×420',
  'concertina-148x420',
  148,
  420,
  3,
  300,
  'portrait',
  '4-panel concertina invitation, 148×420mm flat (4 × 148×105mm panels)',
  true
);

-- ---------------------------------------------------------------------------
-- TYPOGRAPHY PRESETS — concertina-specific sizes
-- ---------------------------------------------------------------------------

INSERT INTO typography_presets (name, font_family, font_weight, font_style, font_size_pt, line_height_ratio, letter_spacing_em, text_transform, text_align, color_hex)
VALUES
  -- Panel 1: Cover
  ('Concertina Names Display', 'Cormorant Garamond', 600, 'normal', 28, 1.2, 0.04, 'none', 'center', '#1a1a1a'),
  ('Concertina Connector', 'Cormorant Garamond', 400, 'italic', 16, 1.2, 0, 'none', 'center', '#1a1a1a'),
  ('Concertina Date', 'Montserrat', 300, 'normal', 9, 1.4, 0.15, 'uppercase', 'center', '#1a1a1a'),
  ('Concertina Venue', 'Montserrat', 400, 'normal', 8, 1.5, 0.08, 'none', 'center', '#1a1a1a'),

  -- Panel 2: Invitation wording
  ('Concertina Wording Heading', 'Cormorant Garamond', 500, 'normal', 14, 1.3, 0.08, 'none', 'center', '#1a1a1a'),
  ('Concertina Wording Body', 'Cormorant Garamond', 400, 'normal', 10, 1.6, 0.04, 'none', 'center', '#1a1a1a'),

  -- Panel 3: Timeline (used by code-computed fields)
  ('Concertina Timeline Title', 'Montserrat', 600, 'normal', 7, 1.3, 0.1, 'uppercase', 'center', '#1a1a1a'),
  ('Concertina Timeline Time', 'Montserrat', 300, 'normal', 6.5, 1.3, 0.06, 'none', 'center', '#666666'),
  ('Concertina Guest Info Heading', 'Montserrat', 600, 'normal', 7, 1.3, 0.1, 'uppercase', 'center', '#1a1a1a'),
  ('Concertina Guest Info Body', 'Cormorant Garamond', 400, 'normal', 8.5, 1.5, 0.04, 'none', 'center', '#1a1a1a'),

  -- Panel 4: RSVP
  ('Concertina RSVP Heading', 'Cormorant Garamond', 500, 'normal', 12, 1.3, 0.08, 'none', 'center', '#1a1a1a'),
  ('Concertina RSVP Body', 'Montserrat', 400, 'normal', 7.5, 1.5, 0.06, 'none', 'center', '#666666'),
  ('Concertina RSVP Tick Label', 'Cormorant Garamond', 400, 'normal', 9, 1.4, 0.04, 'none', 'left', '#1a1a1a'),
  ('Concertina Return Address', 'Montserrat', 300, 'normal', 6.5, 1.4, 0.04, 'none', 'center', '#666666');

-- ---------------------------------------------------------------------------
-- LAYOUT TEMPLATE
-- ---------------------------------------------------------------------------

INSERT INTO layout_templates (product_template_id, name, slug, description, current_version, is_active)
SELECT
  pt.id,
  'Classic Concertina Layout',
  'classic-concertina',
  'Standard 4-panel concertina: Cover → Invitation → Timeline/Info → RSVP',
  1,
  true
FROM product_templates pt
WHERE pt.slug = 'concertina-148x420';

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
WHERE lt.slug = 'classic-concertina';

-- ---------------------------------------------------------------------------
-- LAYOUT TEMPLATE FIELDS
--
-- Panels 1 & 2: DB-defined fields (admin-positionable).
-- Panels 3 & 4: Only structural anchor fields. Timeline events and RSVP
-- content are code-computed from CustomerFieldValues (repeater pattern).
-- ---------------------------------------------------------------------------

-- Panel 1: Cover (y: 0–105mm, safe zone: 5–100mm)
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  max_characters, is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored, connector_is_accent_colored,
  min_font_size_pt, names_connector, connector_preset_id,
  names_on_one_line, names_line_spacing_mm
)
SELECT
  lt.id, 'couple_names', 'Names', 'front', 'panel_1', 'paired_names',
  30, true, 1, tp_names.id,
  30, 85, true, false,
  18, '&', tp_conn.id,
  false, -4
FROM layout_templates lt
CROSS JOIN typography_presets tp_names
CROSS JOIN typography_presets tp_conn
WHERE lt.slug = 'classic-concertina'
  AND tp_names.name = 'Concertina Names Display'
  AND tp_conn.name = 'Concertina Connector';

INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, display_format
)
SELECT
  lt.id, 'event_date', 'Date', 'front', 'panel_1', 'date',
  true, 2, tp.id,
  68, 80, false,
  7, 'D MMMM YYYY'
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-concertina'
  AND tp.name = 'Concertina Date';

INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters
)
SELECT
  lt.id, 'venue_name', 'Venue', 'front', 'panel_1', 'text',
  'Venue name', true, 3, tp.id,
  80, 80, false,
  6, 50
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-concertina'
  AND tp.name = 'Concertina Venue';

INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters, max_lines
)
SELECT
  lt.id, 'venue_address', 'Venue Address', 'front', 'panel_1', 'textarea',
  'Venue address', false, 4, tp.id,
  88, 75, false,
  6, 100, 2
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-concertina'
  AND tp.name = 'Concertina Venue';

-- Panel 2: Invitation Wording (y: 105–210mm, safe zone: 110–205mm)
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters
)
SELECT
  lt.id, 'wording_heading', 'Invitation Heading', 'front', 'panel_2', 'text',
  'Together with their families', false, 10, tp.id,
  125, 80, false,
  10, 80
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-concertina'
  AND tp.name = 'Concertina Wording Heading';

INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters, max_lines
)
SELECT
  lt.id, 'wording_body', 'Invitation Wording', 'front', 'panel_2', 'textarea',
  'Request the pleasure of your company...', true, 11, tp.id,
  145, 75, false,
  8, 400, 8
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-concertina'
  AND tp.name = 'Concertina Wording Body';

-- Panel 3: Timeline + Guest Info — anchor fields only
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters
)
SELECT
  lt.id, 'guest_info_heading', 'Guest Information Heading', 'front', 'panel_3', 'text',
  false, 20, tp.id,
  295, 80, true,
  6, 40
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-concertina'
  AND tp.name = 'Concertina Guest Info Heading';

INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters, max_lines
)
SELECT
  lt.id, 'guest_info_col1', 'Guest Info (Left)', 'front', 'panel_3', 'textarea',
  'Dietary requirements...', false, 21, tp.id,
  302, 42, false,
  7, 200, 4
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-concertina'
  AND tp.name = 'Concertina Guest Info Body';

INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters, max_lines
)
SELECT
  lt.id, 'guest_info_col2', 'Guest Info (Right)', 'front', 'panel_3', 'textarea',
  'Transport & parking...', false, 22, tp.id,
  302, 42, false,
  7, 200, 4
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-concertina'
  AND tp.name = 'Concertina Guest Info Body';

-- Panel 4: RSVP — anchor fields only
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters
)
SELECT
  lt.id, 'rsvp_heading', 'RSVP Heading', 'front', 'panel_4', 'text',
  false, 30, tp.id,
  330, 80, true,
  9, 30
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-concertina'
  AND tp.name = 'Concertina RSVP Heading';

INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters
)
SELECT
  lt.id, 'rsvp_date', 'RSVP By Date', 'front', 'panel_4', 'text',
  'Please respond by 1st May 2027', false, 31, tp.id,
  345, 75, false,
  6, 60
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'classic-concertina'
  AND tp.name = 'Concertina RSVP Body';

-- ---------------------------------------------------------------------------
-- LAYOUT TEMPLATE ZONES — safe zones per panel
-- ---------------------------------------------------------------------------

INSERT INTO layout_template_zones (layout_template_id, zone_type, name, side, top_mm, left_mm, width_mm, height_mm, notes)
SELECT lt.id, 'safe', 'Panel 1 Safe Zone', 'front', 5, 10, 128, 95, 'Cover panel content area — 5mm from folds'
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

INSERT INTO layout_template_zones (layout_template_id, zone_type, name, side, top_mm, left_mm, width_mm, height_mm, notes)
SELECT lt.id, 'safe', 'Panel 2 Safe Zone', 'front', 110, 10, 128, 95, 'Invitation wording area — 5mm from folds'
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

INSERT INTO layout_template_zones (layout_template_id, zone_type, name, side, top_mm, left_mm, width_mm, height_mm, notes)
SELECT lt.id, 'safe', 'Panel 3 Safe Zone', 'front', 215, 10, 128, 95, 'Timeline + guest info area — 5mm from folds'
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

INSERT INTO layout_template_zones (layout_template_id, zone_type, name, side, top_mm, left_mm, width_mm, height_mm, notes)
SELECT lt.id, 'safe', 'Panel 4 Safe Zone', 'front', 320, 10, 128, 95, 'RSVP area — 5mm from folds'
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

-- ---------------------------------------------------------------------------
-- LAYOUT TEMPLATE ACCENT RULES
-- ---------------------------------------------------------------------------

INSERT INTO layout_template_accent_rules (layout_template_id, target_type, target_ref, opacity, blend_mode, description)
SELECT lt.id, 'field_text', 'couple_names', 1.0, 'normal', 'Couple names use accent colour'
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

INSERT INTO layout_template_accent_rules (layout_template_id, target_type, target_ref, opacity, blend_mode, description)
SELECT lt.id, 'field_text', 'guest_info_heading', 1.0, 'normal', 'Guest info heading uses accent colour'
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

INSERT INTO layout_template_accent_rules (layout_template_id, target_type, target_ref, opacity, blend_mode, description)
SELECT lt.id, 'field_text', 'rsvp_heading', 1.0, 'normal', 'RSVP heading uses accent colour'
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

INSERT INTO layout_template_accent_rules (layout_template_id, target_type, target_ref, opacity, blend_mode, description)
SELECT lt.id, 'asset_region', 'background', 0.0, 'normal', 'Background artwork (no tint by default)'
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

INSERT INTO layout_template_accent_rules (layout_template_id, target_type, target_ref, opacity, blend_mode, description)
SELECT lt.id, 'asset_region', 'panel_1_decoration', 0.3, 'multiply', 'Panel 1 decoration tinted with accent'
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

-- ---------------------------------------------------------------------------
-- LAYOUT TEMPLATE ASSET SLOTS
-- ---------------------------------------------------------------------------

INSERT INTO layout_template_asset_slots (layout_template_id, slot_key, label, side, z_index, x_mm, y_mm, width_mm, height_mm, opacity, is_required, is_accent_tintable, sort_order)
SELECT lt.id, 'background', 'Background', 'front', -10, 0, 0, 148, 420, 1.0, true, false, 1
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

INSERT INTO layout_template_asset_slots (layout_template_id, slot_key, label, side, z_index, x_mm, y_mm, width_mm, height_mm, opacity, is_required, is_accent_tintable, sort_order)
SELECT lt.id, 'panel_1_decoration', 'Panel 1 Top Decoration', 'front', -5, 0, 0, 148, 25, 1.0, false, true, 2
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

INSERT INTO layout_template_asset_slots (layout_template_id, slot_key, label, side, z_index, x_mm, y_mm, width_mm, height_mm, opacity, is_required, is_accent_tintable, sort_order)
SELECT lt.id, 'panel_1_decoration_bottom', 'Panel 1 Bottom Decoration', 'front', -5, 0, 85, 148, 20, 0.8, false, true, 3
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

INSERT INTO layout_template_asset_slots (layout_template_id, slot_key, label, side, z_index, x_mm, y_mm, width_mm, height_mm, opacity, is_required, is_accent_tintable, sort_order)
SELECT lt.id, 'panel_2_decoration', 'Panel 2 Decoration', 'front', -5, 0, 105, 148, 15, 0.6, false, true, 4
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

INSERT INTO layout_template_asset_slots (layout_template_id, slot_key, label, side, z_index, x_mm, y_mm, width_mm, height_mm, opacity, is_required, is_accent_tintable, sort_order)
SELECT lt.id, 'panel_3_decoration', 'Panel 3 Decoration', 'front', -5, 0, 210, 148, 10, 0.5, false, true, 5
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

INSERT INTO layout_template_asset_slots (layout_template_id, slot_key, label, side, z_index, x_mm, y_mm, width_mm, height_mm, opacity, is_required, is_accent_tintable, sort_order)
SELECT lt.id, 'panel_4_stamp_marker', 'Stamp Marker', 'front', 10, 115, 330, 25, 25, 0.3, false, false, 6
FROM layout_templates lt WHERE lt.slug = 'classic-concertina';

-- ---------------------------------------------------------------------------
-- PRICING TEMPLATE — concertina-specific pricing
-- ---------------------------------------------------------------------------

INSERT INTO pricing_templates (name, description, currency, is_active)
VALUES (
  'Standard Concertina Pricing',
  'Quantity pricing for concertina invitations',
  'GBP',
  true
);

INSERT INTO pricing_tiers (pricing_template_id, min_quantity, max_quantity, unit_price_pence, sort_order)
SELECT pt.id, v.min_q, v.max_q, v.price, v.so
FROM pricing_templates pt
CROSS JOIN (VALUES
  (1, 24, 450, 1),
  (25, 49, 395, 2),
  (50, 74, 350, 3),
  (75, 99, 320, 4),
  (100, NULL::int, 295, 5)
) AS v(min_q, max_q, price, so)
WHERE pt.name = 'Standard Concertina Pricing';

-- ---------------------------------------------------------------------------
-- DESIGN PRODUCT INSTANCE
-- ---------------------------------------------------------------------------

INSERT INTO design_product_instances (
  product_type_id, product_template_id, layout_template_id,
  design_suite_id, pricing_template_id, layout_template_version,
  name, slug, sku, default_accent_swatch_id,
  status, published_at, is_active
)
SELECT
  pty.id,
  pt.id,
  lt.id,
  ds.id,
  pri.id,
  1,
  'Botanical Garden Concertina',
  'botanical-garden-concertina',
  'BG-CC-INV-001',
  sw.id,
  'published',
  now(),
  true
FROM product_types pty
CROSS JOIN product_templates pt
CROSS JOIN layout_templates lt
CROSS JOIN design_suites ds
CROSS JOIN pricing_templates pri
CROSS JOIN global_colour_swatches sw
WHERE pty.slug = 'concertina-invitation'
  AND pt.slug = 'concertina-148x420'
  AND lt.slug = 'classic-concertina'
  AND ds.slug = 'botanical-garden'
  AND pri.name = 'Standard Concertina Pricing'
  AND sw.name = 'Sage Green';

-- ---------------------------------------------------------------------------
-- PLACED ASSETS — background artwork for this DPI
-- ---------------------------------------------------------------------------

INSERT INTO dpi_placed_assets (dpi_id, asset_slot_id, asset_url)
SELECT dpi.id, slot.id, 'demo:concertina-background'
FROM design_product_instances dpi
CROSS JOIN layout_template_asset_slots slot
WHERE dpi.slug = 'botanical-garden-concertina'
  AND slot.slot_key = 'background'
  AND slot.layout_template_id = dpi.layout_template_id;
