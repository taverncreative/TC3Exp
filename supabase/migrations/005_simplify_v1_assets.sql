-- TC3 — Simplify V1 asset model
--
-- V1 uses one composed card artwork per design, not multiple layers.
-- This migration:
--   1. Removes decoration placed assets (top, bottom)
--   2. Removes decoration asset slots
--   3. Removes asset_region accent rule (accent applies to text only in V1)
--   4. Updates the background placed asset to use the real card-front artwork
--   5. Sets the DPI preview_image_url to the real thumbnail

-- Step 1: Remove decoration placed assets
DELETE FROM dpi_placed_assets
WHERE asset_url LIKE '%top-decoration%'
   OR asset_url LIKE '%bottom-decoration%'
   OR asset_url = 'demo:top-decoration'
   OR asset_url = 'demo:bottom-decoration';

-- Step 2: Remove decoration asset slots
DELETE FROM layout_template_asset_slots
WHERE slot_key IN ('top_decoration', 'bottom_decoration');

-- Step 3: Remove asset_region accent rules (keep field_text rules)
DELETE FROM layout_template_accent_rules
WHERE target_type = 'asset_region';

-- Step 4: Update background asset URL to real artwork
UPDATE dpi_placed_assets
SET asset_url = 'https://xjjzztsytgtpdhytkijb.supabase.co/storage/v1/object/public/assets/designs/botanical-garden/card-front.png'
WHERE asset_url IN (
  'demo:background',
  'https://xjjzztsytgtpdhytkijb.supabase.co/storage/v1/object/public/assets/designs/botanical-garden/background.svg'
);

-- Step 5: Set DPI thumbnail
UPDATE design_product_instances
SET preview_image_url = 'https://xjjzztsytgtpdhytkijb.supabase.co/storage/v1/object/public/assets/designs/botanical-garden/thumbnail.png'
WHERE slug = 'botanical-garden-a5-invitation';
