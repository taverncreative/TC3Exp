-- =============================================================================
-- Fix typography model: standardise body fields to Montserrat uppercase 11pt
-- =============================================================================

-- First, create the standard body preset if it doesn't exist
INSERT INTO typography_presets (name, font_family, font_weight, font_style, font_size_pt, line_height_ratio, letter_spacing_em, text_transform, text_align, color_hex)
SELECT 'Body Standard', 'Montserrat', 400, 'normal', 11, 1.5, 0.12, 'uppercase', 'center', '#1a1a1a'
WHERE NOT EXISTS (SELECT 1 FROM typography_presets WHERE name = 'Body Standard');

-- Update body/detail fields to use the standard body preset.
-- These fields should have fixed typography — only names and headers should vary.
-- Fields: event_time, venue_address, rsvp_text, families_line, invitation_line
UPDATE layout_template_fields
SET typography_preset_id = (SELECT id FROM typography_presets WHERE name = 'Body Standard'),
    min_font_size_pt = 7
WHERE field_key IN ('event_time', 'venue_address', 'rsvp_text', 'families_line', 'invitation_line')
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- The remaining fields that SHOULD allow typography variation:
-- couple_names: names display — primary design differentiator
-- event_date: heading/display — may vary per design style
-- venue_name: heading — may vary per design style
