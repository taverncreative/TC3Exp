-- TC3 — Update placed asset URLs to use real Supabase Storage paths
-- Run after uploading artwork to the assets bucket at:
--   designs/botanical-garden/background.svg
--   designs/botanical-garden/top-decoration.svg
--   designs/botanical-garden/bottom-decoration.svg

UPDATE dpi_placed_assets
SET asset_url = 'https://xjjzztsytgtpdhytkijb.supabase.co/storage/v1/object/public/assets/designs/botanical-garden/background.svg'
WHERE asset_url = 'demo:background';

UPDATE dpi_placed_assets
SET asset_url = 'https://xjjzztsytgtpdhytkijb.supabase.co/storage/v1/object/public/assets/designs/botanical-garden/top-decoration.svg'
WHERE asset_url = 'demo:top-decoration';

UPDATE dpi_placed_assets
SET asset_url = 'https://xjjzztsytgtpdhytkijb.supabase.co/storage/v1/object/public/assets/designs/botanical-garden/bottom-decoration.svg'
WHERE asset_url = 'demo:bottom-decoration';
