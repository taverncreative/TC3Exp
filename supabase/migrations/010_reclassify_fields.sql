-- Reclassify venue_address and rsvp_text from 'details' to 'main'.
-- These are real wedding-specific personalisation fields, not optional rewording.
-- The 'details' section should be reserved for optional template wording only.

UPDATE layout_template_fields
SET section = 'main'
WHERE field_key IN ('venue_address', 'rsvp_text')
  AND section = 'details';
