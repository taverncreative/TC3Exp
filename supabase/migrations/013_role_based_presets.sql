-- =============================================================================
-- Role-based typography presets for the invitation template system.
-- These replace the generic "Body Standard" with calibrated role presets
-- that match the intended Illustrator design language.
-- =============================================================================

-- Body Copy: supporting text (time, address, RSVP)
-- Montserrat 500 7.5pt — heavier weight to match Illustrator 7pt visual output
INSERT INTO typography_presets (name, font_family, font_weight, font_style, font_size_pt, line_height_ratio, letter_spacing_em, text_transform, text_align, color_hex)
SELECT 'Body Copy', 'Montserrat', 500, 'normal', 7.5, 1.6, 0.15, 'uppercase', 'center', '#1a1a1a'
WHERE NOT EXISTS (SELECT 1 FROM typography_presets WHERE name = 'Body Copy');

-- Overline: "Together with their families" — smaller, wider tracking
INSERT INTO typography_presets (name, font_family, font_weight, font_style, font_size_pt, line_height_ratio, letter_spacing_em, text_transform, text_align, color_hex)
SELECT 'Overline', 'Montserrat', 500, 'normal', 6.5, 1.5, 0.2, 'uppercase', 'center', '#1a1a1a'
WHERE NOT EXISTS (SELECT 1 FROM typography_presets WHERE name = 'Overline');

-- Invitation Wording: "Request the pleasure of your company" — slightly lighter
INSERT INTO typography_presets (name, font_family, font_weight, font_style, font_size_pt, line_height_ratio, letter_spacing_em, text_transform, text_align, color_hex)
SELECT 'Invitation Wording', 'Montserrat', 400, 'normal', 7, 1.5, 0.12, 'uppercase', 'center', '#1a1a1a'
WHERE NOT EXISTS (SELECT 1 FROM typography_presets WHERE name = 'Invitation Wording');

-- Date Display: slightly larger for date prominence
INSERT INTO typography_presets (name, font_family, font_weight, font_style, font_size_pt, line_height_ratio, letter_spacing_em, text_transform, text_align, color_hex)
SELECT 'Date Display', 'Montserrat', 500, 'normal', 9, 1.4, 0.15, 'uppercase', 'center', '#1a1a1a'
WHERE NOT EXISTS (SELECT 1 FROM typography_presets WHERE name = 'Date Display');

-- Venue Display: venue name heading
INSERT INTO typography_presets (name, font_family, font_weight, font_style, font_size_pt, line_height_ratio, letter_spacing_em, text_transform, text_align, color_hex)
SELECT 'Venue Display', 'Montserrat', 500, 'normal', 8.5, 1.4, 0.12, 'uppercase', 'center', '#1a1a1a'
WHERE NOT EXISTS (SELECT 1 FROM typography_presets WHERE name = 'Venue Display');

-- =============================================================================
-- Remap fields to their role presets
-- =============================================================================

-- Overline
UPDATE layout_template_fields
SET typography_preset_id = (SELECT id FROM typography_presets WHERE name = 'Overline'),
    min_font_size_pt = 5
WHERE field_key = 'families_line'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Invitation wording
UPDATE layout_template_fields
SET typography_preset_id = (SELECT id FROM typography_presets WHERE name = 'Invitation Wording'),
    min_font_size_pt = 5
WHERE field_key = 'invitation_line'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Date
UPDATE layout_template_fields
SET typography_preset_id = (SELECT id FROM typography_presets WHERE name = 'Date Display'),
    min_font_size_pt = 7
WHERE field_key = 'event_date'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Time
UPDATE layout_template_fields
SET typography_preset_id = (SELECT id FROM typography_presets WHERE name = 'Body Copy'),
    min_font_size_pt = 6
WHERE field_key = 'event_time'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Venue name
UPDATE layout_template_fields
SET typography_preset_id = (SELECT id FROM typography_presets WHERE name = 'Venue Display'),
    min_font_size_pt = 6
WHERE field_key = 'venue_name'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Venue address
UPDATE layout_template_fields
SET typography_preset_id = (SELECT id FROM typography_presets WHERE name = 'Body Copy'),
    min_font_size_pt = 5
WHERE field_key = 'venue_address'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- RSVP
UPDATE layout_template_fields
SET typography_preset_id = (SELECT id FROM typography_presets WHERE name = 'Body Copy'),
    min_font_size_pt = 5
WHERE field_key = 'rsvp_text'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');
