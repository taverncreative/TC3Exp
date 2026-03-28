-- =============================================================================
-- Seed additional typography presets for the design config system.
-- These give admins a richer palette of wedding-appropriate type styles.
-- =============================================================================

-- Script / calligraphy styles
INSERT INTO typography_presets (name, font_family, font_weight, font_style, font_size_pt, line_height_ratio, letter_spacing_em, text_transform, text_align, color_hex)
VALUES
  ('Script Display', 'Dancing Script', 400, 'normal', 32, 1.2, 0.02, 'none', 'center', '#1a1a1a'),
  ('Script Medium', 'Dancing Script', 400, 'normal', 20, 1.3, 0.02, 'none', 'center', '#1a1a1a');

-- Serif display styles
INSERT INTO typography_presets (name, font_family, font_weight, font_style, font_size_pt, line_height_ratio, letter_spacing_em, text_transform, text_align, color_hex)
VALUES
  ('Serif Display Large', 'Playfair Display', 400, 'normal', 28, 1.2, 0.04, 'none', 'center', '#1a1a1a'),
  ('Serif Display Medium', 'Playfair Display', 400, 'normal', 18, 1.3, 0.06, 'none', 'center', '#1a1a1a'),
  ('Serif Display Italic', 'Playfair Display', 400, 'italic', 22, 1.2, 0.04, 'none', 'center', '#1a1a1a');

-- Clean serif styles
INSERT INTO typography_presets (name, font_family, font_weight, font_style, font_size_pt, line_height_ratio, letter_spacing_em, text_transform, text_align, color_hex)
VALUES
  ('Classic Serif', 'Cormorant Garamond', 400, 'normal', 14, 1.4, 0.08, 'none', 'center', '#1a1a1a'),
  ('Classic Serif Small', 'Cormorant Garamond', 400, 'normal', 10, 1.5, 0.08, 'none', 'center', '#1a1a1a'),
  ('Classic Serif Italic', 'Cormorant Garamond', 400, 'italic', 16, 1.3, 0.04, 'none', 'center', '#1a1a1a');

-- Sans-serif styles
INSERT INTO typography_presets (name, font_family, font_weight, font_style, font_size_pt, line_height_ratio, letter_spacing_em, text_transform, text_align, color_hex)
VALUES
  ('Sans Clean', 'Montserrat', 400, 'normal', 10, 1.5, 0.1, 'none', 'center', '#1a1a1a'),
  ('Sans Uppercase', 'Montserrat', 400, 'normal', 8, 1.5, 0.2, 'uppercase', 'center', '#666666'),
  ('Sans Light', 'Montserrat', 300, 'normal', 9, 1.5, 0.12, 'none', 'center', '#1a1a1a');

-- Connector styles (for paired_names)
INSERT INTO typography_presets (name, font_family, font_weight, font_style, font_size_pt, line_height_ratio, letter_spacing_em, text_transform, text_align, color_hex)
VALUES
  ('Connector Serif Italic', 'Cormorant Garamond', 400, 'italic', 18, 1.2, 0, 'none', 'center', '#1a1a1a'),
  ('Connector Script', 'Dancing Script', 400, 'normal', 20, 1.2, 0, 'none', 'center', '#1a1a1a');

-- =============================================================================
-- Add 2 optional wording fields to the base layout template.
-- These are non-essential template copy that customers can optionally edit.
-- Section 'details' puts them in the collapsible "Additional Details" section.
-- =============================================================================

INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, default_value, is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters
)
SELECT
  lt.id, 'families_line', 'Families Line', 'front', 'details', 'text',
  'Together with their families', 'Together with their families',
  false, 0, tp.id,
  52.00, 70.00, false,
  6.00, 60
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'centred-floral-a5-portrait'
  AND tp.name = 'Sans Uppercase';

INSERT INTO layout_template_fields (
  layout_template_id, field_key, label, side, section, field_type,
  placeholder, default_value, is_required, sort_order, typography_preset_id,
  y_position_mm, width_pct, is_accent_colored,
  min_font_size_pt, max_characters
)
SELECT
  lt.id, 'invitation_line', 'Invitation Wording', 'front', 'details', 'text',
  'Request the pleasure of your company', 'Request the pleasure of your company',
  false, 7, tp.id,
  92.00, 75.00, false,
  6.00, 80
FROM layout_templates lt
CROSS JOIN typography_presets tp
WHERE lt.slug = 'centred-floral-a5-portrait'
  AND tp.name = 'Classic Serif Small';
