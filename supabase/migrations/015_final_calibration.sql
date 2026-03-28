-- =============================================================================
-- Final calibration pass: unify body roles, tighten stack, breathing room for names
-- =============================================================================

-- =============================================================================
-- PRESET CONVERGENCE
-- =============================================================================

-- Heading tier: Date + Venue converge to 10pt/600
-- Both should feel like the same system, just different content
UPDATE typography_presets
SET font_size_pt = 10,
    font_weight = 600,
    line_height_ratio = 1.1,
    letter_spacing_em = 0.14
WHERE name = 'Date Display';

UPDATE typography_presets
SET font_size_pt = 10,
    font_weight = 600,
    line_height_ratio = 1.1,
    letter_spacing_em = 0.14
WHERE name = 'Venue Display';

-- Body tier: Body Copy + Invitation Wording converge to 8.5pt/600
-- These must feel like one voice, not two slightly different sizes
UPDATE typography_presets
SET font_size_pt = 8.5,
    font_weight = 600,
    line_height_ratio = 1.15,
    letter_spacing_em = 0.14
WHERE name = 'Body Copy';

UPDATE typography_presets
SET font_size_pt = 8.5,
    font_weight = 600,
    line_height_ratio = 1.15,
    letter_spacing_em = 0.14
WHERE name = 'Invitation Wording';

-- Caption tier: Overline pulls back slightly from body
UPDATE typography_presets
SET font_size_pt = 7.5,
    font_weight = 600,
    line_height_ratio = 1.1,
    letter_spacing_em = 0.18
WHERE name = 'Overline';

-- Names: keep at 32pt but ensure tight internal spacing
-- (names_line_spacing_mm is on the field, handled below)
UPDATE typography_presets
SET line_height_ratio = 1.0
WHERE name = 'Names Display';

-- Connector: tighten to match names
UPDATE typography_presets
SET line_height_ratio = 1.0
WHERE name = 'Connector Script';

-- =============================================================================
-- FIELD Y-POSITION ADJUSTMENTS
-- Create three clear zones: overline, names (with breathing room), supporting stack
-- =============================================================================

-- Overline: sits at 48mm (above names)
UPDATE layout_template_fields
SET y_position_mm = 48
WHERE field_key = 'families_line'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Names: at 57mm (pushed down slightly for overline clearance)
UPDATE layout_template_fields
SET y_position_mm = 57,
    names_line_spacing_mm = 0.3
WHERE field_key = 'couple_names'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Invitation wording: at 97mm (12mm breathing room after names block ends ~85mm)
UPDATE layout_template_fields
SET y_position_mm = 97
WHERE field_key = 'invitation_line'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Date: at 104mm (tight to invitation wording — 7mm gap)
UPDATE layout_template_fields
SET y_position_mm = 104
WHERE field_key = 'event_date'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Time: at 112mm (8mm after date)
UPDATE layout_template_fields
SET y_position_mm = 112
WHERE field_key = 'event_time'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Venue: at 120mm (8mm after time)
UPDATE layout_template_fields
SET y_position_mm = 120
WHERE field_key = 'venue_name'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Address: at 130mm (10mm after venue — slightly more room for multi-line)
UPDATE layout_template_fields
SET y_position_mm = 130
WHERE field_key = 'venue_address'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- RSVP: at 148mm (18mm after address — well above bottom artwork danger zone)
-- On a 210mm card, this leaves 62mm of clearance to the bottom edge
UPDATE layout_template_fields
SET y_position_mm = 148
WHERE field_key = 'rsvp_text'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');
