-- Max content height/width percentage for the text block on the card
ALTER TABLE design_product_instances ADD COLUMN IF NOT EXISTS max_content_height_pct numeric DEFAULT 70;
ALTER TABLE design_product_instances ADD COLUMN IF NOT EXISTS max_content_width_pct numeric DEFAULT 75;
