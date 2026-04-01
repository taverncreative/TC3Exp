ALTER TABLE design_product_instances
  ADD COLUMN IF NOT EXISTS panel_settings jsonb DEFAULT NULL;
