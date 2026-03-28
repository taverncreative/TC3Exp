-- =============================================================================
-- Typography calibration pass
-- Tighter spacing, stronger weights, slightly larger sizes, consistent hierarchy
-- =============================================================================

-- Body Copy: time, address, RSVP
UPDATE typography_presets
SET font_weight = 600,
    font_size_pt = 9.5,
    line_height_ratio = 1.2,
    letter_spacing_em = 0.14
WHERE name = 'Body Copy';

-- Overline: "Together with their families"
UPDATE typography_presets
SET font_weight = 600,
    font_size_pt = 8,
    line_height_ratio = 1.15,
    letter_spacing_em = 0.18
WHERE name = 'Overline';

-- Invitation Wording: "Request the pleasure of your company"
UPDATE typography_presets
SET font_weight = 500,
    font_size_pt = 9,
    line_height_ratio = 1.2,
    letter_spacing_em = 0.14
WHERE name = 'Invitation Wording';

-- Date Display
UPDATE typography_presets
SET font_weight = 600,
    font_size_pt = 11,
    line_height_ratio = 1.15,
    letter_spacing_em = 0.14
WHERE name = 'Date Display';

-- Venue Display
UPDATE typography_presets
SET font_weight = 600,
    font_size_pt = 10.5,
    line_height_ratio = 1.15,
    letter_spacing_em = 0.12
WHERE name = 'Venue Display';

-- Names Display: slightly larger, tighter line height
UPDATE typography_presets
SET font_size_pt = 32,
    line_height_ratio = 1.05
WHERE name = 'Names Display';

-- Connector Script: tighter line height
UPDATE typography_presets
SET line_height_ratio = 1.05
WHERE name = 'Connector Script';

-- =============================================================================
-- Tighten names line spacing on the base template field
-- =============================================================================

UPDATE layout_template_fields
SET names_line_spacing_mm = 0.5
WHERE field_key = 'couple_names'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');
