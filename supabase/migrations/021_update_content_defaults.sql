-- Update default content bounds to 90% width and 60% height
ALTER TABLE design_product_instances ALTER COLUMN max_content_height_pct SET DEFAULT 60;
ALTER TABLE design_product_instances ALTER COLUMN max_content_width_pct SET DEFAULT 90;

-- Update existing rows that still have old defaults
UPDATE design_product_instances SET max_content_height_pct = 60 WHERE max_content_height_pct = 70;
UPDATE design_product_instances SET max_content_width_pct = 90 WHERE max_content_width_pct = 75;
