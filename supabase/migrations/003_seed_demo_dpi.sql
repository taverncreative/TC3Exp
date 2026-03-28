-- TC3 — Seed: Full Demo DPI (Botanical Garden A5 Invitation)
--
-- Creates one complete design-product instance with all dependencies:
--   - design suite
--   - layout template + version
--   - layout template fields (6 fields)
--   - layout template zones (2 zones)
--   - layout template accent rules (2 rules)
--   - layout template asset slots (3 slots)
--   - DPI row
--   - DPI placed assets (3 assets)
--
-- References data from 002_seed_data.sql:
--   - product_templates (A5 Portrait)
--   - typography_presets (Names Display, Connector Script, etc.)
--   - global_colour_swatches (Sage Green)
--   - pricing_templates (Standard Invitation Pricing)

-- =============================================================================
-- DESIGN SUITE
-- =============================================================================

INSERT INTO design_suites (name, slug, description, style_tags) VALUES
  ('Botanical Garden', 'botanical-garden', 'Soft botanical illustration style with watercolour florals', ARRAY['botanical', 'garden', 'watercolour', 'floral', 'soft']);

-- =============================================================================
-- LAYOUT TEMPLATE
-- =============================================================================

INSERT INTO layout_templates (product_template_id, name, slug, description, current_version)
SELECT
  pt.id,
  'Centred Floral Layout',
  'centred-floral-a5-portrait',
  'Classic centred layout with top and bottom floral zones',
  1
FROM product_templates pt
WHERE pt.slug = 'a5-portrait';

-- =============================================================================
-- LAYOUT TEMPLATE VERSION (immutable snapshot)
-- =============================================================================

INSERT INTO layout_template_versions (layout_template_id, version_number, snapshot_data, change_notes)
SELECT
  lt.id,
  1,
  '{}'::jsonb,  -- Placeholder: real snapshot populated by admin tooling
  'Initial version'
FROM layout_templates lt
WHERE lt.slug = 'centred-floral-a5-portrait';

-- =============================================================================
-- LAYOUT TEMPLATE FIELDS
-- =============================================================================

-- Helper: get IDs by name for typography presets
-- Using subqueries to reference by name rather than hardcoded UUIDs.

-- Field 1: Couple names (paired_names)
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_font_size_pt,
  names_connector, connector_preset_id, names_line_spacing_mm, max_characters
)
SELECT
  lt.id, 'couple_names', 'Names', 'front', 'main', 'paired_names',
  true, 1, tp_names.id,
  55.00, 85.00, true,
  18.00, NULL,
  '&', tp_conn.id, 1.00, 30
FROM layout_templates lt
CROSS JOIN typography_presets tp_names
CROSS JOIN typography_presets tp_conn
WHERE lt.slug = 'centred-floral-a5-portrait'
  AND tp_names.name = 'Names Display'
  AND tp_conn.name = 'Connector Script';

-- Field 2: Event date
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, display_format
)
SELECT
  lt.id, 'event_date', 'Date', 'front', 'main', 'date',
  true, 2, tp.id,
  105.00, 70.00, false,
  9.00, 'D MMMM YYYY'
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'centred-floral-a5-portrait'
  AND tp.name = 'Heading Serif';

-- Field 3: Event time
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, display_format
)
SELECT
  lt.id, 'event_time', 'Time', 'front', 'main', 'time',
  true, 3, tp.id,
  117.00, 60.00, false,
  8.00, 'h:mm a'
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'centred-floral-a5-portrait'
  AND tp.name = 'Body Serif';

-- Field 4: Venue name
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters
)
SELECT
  lt.id, 'venue_name', 'Venue', 'front', 'main', 'text',
  'Venue name', true, 4, tp.id,
  130.00, 75.00, false,
  8.00, 60
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'centred-floral-a5-portrait'
  AND tp.name = 'Heading Serif';

-- Field 5: Venue address
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters, max_lines
)
SELECT
  lt.id, 'venue_address', 'Address', 'front', 'details', 'textarea',
  'Venue address', false, 5, tp.id,
  144.00, 70.00, false,
  7.00, 120, 3
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'centred-floral-a5-portrait'
  AND tp.name = 'Body Serif';

-- Field 6: RSVP
INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters
)
SELECT
  lt.id, 'rsvp_text', 'RSVP', 'front', 'details', 'text',
  'RSVP by 1st May 2027', false, 6, tp.id,
  165.00, 65.00, false,
  6.00, 60
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'centred-floral-a5-portrait'
  AND tp.name = 'Detail Sans';

-- =============================================================================
-- LAYOUT TEMPLATE ZONES
-- =============================================================================

INSERT INTO layout_template_zones (layout_template_id, zone_type, name, side, top_mm, left_mm, width_mm, height_mm, notes)
SELECT lt.id, 'safe', 'Content Safe Area', 'front', 50.00, 12.00, 124.00, 120.00, 'All customer text must stay within this area'
FROM layout_templates lt WHERE lt.slug = 'centred-floral-a5-portrait';

INSERT INTO layout_template_zones (layout_template_id, zone_type, name, side, top_mm, left_mm, width_mm, height_mm, notes)
SELECT lt.id, 'exclusion', 'Top Floral Zone', 'front', 0.00, 0.00, 148.00, 45.00, 'Reserved for top floral artwork'
FROM layout_templates lt WHERE lt.slug = 'centred-floral-a5-portrait';

-- =============================================================================
-- LAYOUT TEMPLATE ACCENT RULES
-- =============================================================================

INSERT INTO layout_template_accent_rules (layout_template_id, target_type, target_ref, opacity, blend_mode, description)
SELECT lt.id, 'field_text', 'couple_names', 1.00, 'normal', 'Couple names use accent colour'
FROM layout_templates lt WHERE lt.slug = 'centred-floral-a5-portrait';

INSERT INTO layout_template_accent_rules (layout_template_id, target_type, target_ref, opacity, blend_mode, description)
SELECT lt.id, 'asset_region', 'top_decoration', 0.30, 'multiply', 'Top decoration tinted with accent'
FROM layout_templates lt WHERE lt.slug = 'centred-floral-a5-portrait';

-- =============================================================================
-- LAYOUT TEMPLATE ASSET SLOTS
-- =============================================================================

INSERT INTO layout_template_asset_slots (layout_template_id, slot_key, label, side, z_index, x_mm, y_mm, width_mm, height_mm, opacity, is_required, is_accent_tintable, sort_order)
SELECT lt.id, 'background', 'Background', 'front', -10, 0.00, 0.00, 148.00, 210.00, 1.00, true, false, 1
FROM layout_templates lt WHERE lt.slug = 'centred-floral-a5-portrait';

INSERT INTO layout_template_asset_slots (layout_template_id, slot_key, label, side, z_index, x_mm, y_mm, width_mm, height_mm, opacity, is_required, is_accent_tintable, sort_order)
SELECT lt.id, 'top_decoration', 'Top Decoration', 'front', -5, 0.00, 0.00, 148.00, 50.00, 1.00, true, true, 2
FROM layout_templates lt WHERE lt.slug = 'centred-floral-a5-portrait';

INSERT INTO layout_template_asset_slots (layout_template_id, slot_key, label, side, z_index, x_mm, y_mm, width_mm, height_mm, opacity, is_required, is_accent_tintable, sort_order)
SELECT lt.id, 'bottom_decoration', 'Bottom Decoration', 'front', -5, 0.00, 170.00, 148.00, 40.00, 0.80, false, true, 3
FROM layout_templates lt WHERE lt.slug = 'centred-floral-a5-portrait';

-- =============================================================================
-- DESIGN PRODUCT INSTANCE
-- =============================================================================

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
  'Botanical Garden Invitation',
  'botanical-garden-a5-invitation',
  'BG-A5P-INV-001',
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
WHERE pty.slug = 'invitation'
  AND pt.slug = 'a5-portrait'
  AND lt.slug = 'centred-floral-a5-portrait'
  AND ds.slug = 'botanical-garden'
  AND pri.name = 'Standard Invitation Pricing'
  AND sw.name = 'Sage Green';

-- =============================================================================
-- DPI PLACED ASSETS
-- Uses demo: prefixed URLs as placeholders (no real artwork yet).
-- =============================================================================

INSERT INTO dpi_placed_assets (dpi_id, asset_slot_id, asset_url)
SELECT dpi.id, slot.id, 'demo:background'
FROM design_product_instances dpi
CROSS JOIN layout_template_asset_slots slot
WHERE dpi.slug = 'botanical-garden-a5-invitation'
  AND slot.slot_key = 'background'
  AND slot.layout_template_id = dpi.layout_template_id;

INSERT INTO dpi_placed_assets (dpi_id, asset_slot_id, asset_url)
SELECT dpi.id, slot.id, 'demo:top-decoration'
FROM design_product_instances dpi
CROSS JOIN layout_template_asset_slots slot
WHERE dpi.slug = 'botanical-garden-a5-invitation'
  AND slot.slot_key = 'top_decoration'
  AND slot.layout_template_id = dpi.layout_template_id;

INSERT INTO dpi_placed_assets (dpi_id, asset_slot_id, asset_url)
SELECT dpi.id, slot.id, 'demo:bottom-decoration'
FROM design_product_instances dpi
CROSS JOIN layout_template_asset_slots slot
WHERE dpi.slug = 'botanical-garden-a5-invitation'
  AND slot.slot_key = 'bottom_decoration'
  AND slot.layout_template_id = dpi.layout_template_id;
