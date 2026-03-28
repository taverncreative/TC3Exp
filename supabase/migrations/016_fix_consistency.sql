-- =============================================================================
-- Fix consistency: unified body sizes, even spacing, field type corrections
-- =============================================================================

-- =============================================================================
-- 1. UNIFY ALL SUPPORTING TEXT TO ONE SIZE
-- Date and Venue should match body — no reason for them to be larger
-- =============================================================================

UPDATE typography_presets
SET font_size_pt = 8.5,
    line_height_ratio = 1.15,
    letter_spacing_em = 0.14
WHERE name = 'Date Display';

UPDATE typography_presets
SET font_size_pt = 8.5,
    line_height_ratio = 1.15,
    letter_spacing_em = 0.14
WHERE name = 'Venue Display';

-- =============================================================================
-- 2. FIX OVERLINE — needs to be bolder and slightly larger
-- Currently 7.5pt/600 — bump to 8pt/700 so it reads clearly as an opener
-- =============================================================================

UPDATE typography_presets
SET font_size_pt = 8,
    font_weight = 700,
    line_height_ratio = 1.15
WHERE name = 'Overline';

-- =============================================================================
-- 3. FIX INVITATION WORDING — change to textarea for multi-line support
-- Default wording becomes two lines
-- =============================================================================

UPDATE layout_template_fields
SET field_type = 'textarea',
    max_lines = 3,
    max_characters = 120,
    default_value = 'Request the pleasure of your company
to celebrate their wedding',
    placeholder = 'Request the pleasure of your company
to celebrate their wedding'
WHERE field_key = 'invitation_line'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- =============================================================================
-- 4. FIX TIME FIELD — change from time picker to plain text
-- Customers format times in many ways: "2pm", "Half past two", "2:00 PM"
-- =============================================================================

UPDATE layout_template_fields
SET field_type = 'text',
    placeholder = 'e.g. 2:00 PM',
    max_characters = 30
WHERE field_key = 'event_time'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- =============================================================================
-- 5. FIX DATE FORMAT — include day of week
-- =============================================================================

UPDATE layout_template_fields
SET display_format = 'dddd D MMMM YYYY'
WHERE field_key = 'event_date'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- =============================================================================
-- 6. FIX SPACING — consistent 8mm gaps throughout supporting stack
-- Invitation wording now takes more vertical space (2 lines), so adjust
-- =============================================================================

-- Overline: 48mm (unchanged)
-- Names: 57mm (unchanged)
-- Invitation wording: 95mm (multi-line, needs a bit more room from names)
UPDATE layout_template_fields
SET y_position_mm = 95
WHERE field_key = 'invitation_line'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Date: 110mm (15mm after invitation wording start — accounts for 2-line wording)
UPDATE layout_template_fields
SET y_position_mm = 110
WHERE field_key = 'event_date'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Time: 118mm (8mm gap)
UPDATE layout_template_fields
SET y_position_mm = 118
WHERE field_key = 'event_time'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Venue: 126mm (8mm gap)
UPDATE layout_template_fields
SET y_position_mm = 126
WHERE field_key = 'venue_name'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- Address: 134mm (8mm gap)
UPDATE layout_template_fields
SET y_position_mm = 134
WHERE field_key = 'venue_address'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');

-- RSVP: 148mm (14mm gap — slightly more room before RSVP as a visual separator)
UPDATE layout_template_fields
SET y_position_mm = 148
WHERE field_key = 'rsvp_text'
  AND layout_template_id = (SELECT id FROM layout_templates WHERE slug = 'centred-floral-a5-portrait');
