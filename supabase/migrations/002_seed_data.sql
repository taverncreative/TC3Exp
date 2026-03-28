-- TC3 Wedding Stationery Platform — Seed Data
-- Provides a working foundation for development.

-- =============================================================================
-- PRODUCT TYPE
-- =============================================================================

INSERT INTO product_types (name, slug, description, sort_order) VALUES
  ('Invitation', 'invitation', 'Wedding invitation cards', 1);

-- =============================================================================
-- PRODUCT TEMPLATES
-- Physical print specifications for V1 invitation formats.
-- =============================================================================

INSERT INTO product_templates (name, slug, width_mm, height_mm, bleed_mm, dpi, orientation, description) VALUES
  ('A5 Portrait',     'a5-portrait',     148.00, 210.00, 3.00, 300, 'portrait',   'Standard A5 portrait invitation'),
  ('A6 Portrait',     'a6-portrait',     105.00, 148.00, 3.00, 300, 'portrait',   'Compact A6 portrait invitation'),
  ('5x7 Portrait',    '5x7-portrait',    127.00, 177.80, 3.00, 300, 'portrait',   '5 x 7 inch portrait invitation'),
  ('Square 140mm',    'square-140',      140.00, 140.00, 3.00, 300, 'square',     '140mm square invitation'),
  ('DL Portrait',     'dl-portrait',      99.00, 210.00, 3.00, 300, 'portrait',   'DL format portrait invitation');

-- =============================================================================
-- TYPOGRAPHY PRESETS
-- Reusable font configurations for wedding invitation fields.
-- Using commonly available elegant fonts. Replace with licensed fonts in production.
-- =============================================================================

INSERT INTO typography_presets (name, font_family, font_weight, font_style, font_size_pt, line_height_ratio, letter_spacing_em, text_transform, text_align, color_hex) VALUES
  ('Names Display',       'Cormorant Garamond', 600, 'normal', 32.00, 1.20, 0.040, 'none',      'center', '#1a1a1a'),
  ('Names Script',        'Great Vibes',        400, 'normal', 36.00, 1.30, 0.020, 'none',      'center', '#1a1a1a'),
  ('Heading Serif',       'Cormorant Garamond', 500, 'normal', 14.00, 1.40, 0.100, 'uppercase', 'center', '#1a1a1a'),
  ('Body Serif',          'Cormorant Garamond', 400, 'normal', 11.00, 1.50, 0.060, 'none',      'center', '#1a1a1a'),
  ('Body Serif Small',    'Cormorant Garamond', 400, 'normal',  9.00, 1.50, 0.060, 'none',      'center', '#555555'),
  ('Detail Sans',         'Montserrat',         400, 'normal',  8.00, 1.60, 0.120, 'uppercase', 'center', '#666666'),
  ('Detail Sans Small',   'Montserrat',         300, 'normal',  7.00, 1.50, 0.100, 'uppercase', 'center', '#888888'),
  ('Connector Script',    'Great Vibes',        400, 'normal', 20.00, 1.20, 0.000, 'none',      'center', '#1a1a1a');

-- =============================================================================
-- GLOBAL COLOUR SWATCHES
-- 10 curated print-safe wedding accent colours.
-- =============================================================================

INSERT INTO global_colour_swatches (name, hex_value, sort_order) VALUES
  ('Dusty Rose',       '#C9A0A0', 1),
  ('Blush Pink',       '#E8C4C4', 2),
  ('Sage Green',       '#9CAF88', 3),
  ('Eucalyptus',       '#6B8F71', 4),
  ('Navy',             '#1B3A4B', 5),
  ('Champagne Gold',   '#C9A84C', 6),
  ('Burgundy',         '#6B2737', 7),
  ('Slate Blue',       '#7B8FA1', 8),
  ('Terracotta',       '#C67D5B', 9),
  ('Charcoal',         '#3C3C3C', 10);

-- =============================================================================
-- PRICING TEMPLATE
-- Standard invitation pricing with GBP quantity tiers.
-- =============================================================================

INSERT INTO pricing_templates (name, description, currency) VALUES
  ('Standard Invitation Pricing', 'Default quantity pricing for invitation cards', 'GBP');

INSERT INTO pricing_tiers (pricing_template_id, min_quantity, max_quantity, unit_price_pence, sort_order)
SELECT
  pt.id,
  tiers.min_qty,
  tiers.max_qty,
  tiers.price,
  tiers.sort_ord
FROM pricing_templates pt
CROSS JOIN (VALUES
  (1,   24,   275, 1),
  (25,  49,   245, 2),
  (50,  74,   220, 3),
  (75,  99,   200, 4),
  (100, NULL, 185, 5)
) AS tiers(min_qty, max_qty, price, sort_ord)
WHERE pt.name = 'Standard Invitation Pricing';
