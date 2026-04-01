-- Update RPC to set preview_image_url from upload thumbnail_url

CREATE OR REPLACE FUNCTION create_product_from_upload(
  p_upload_id       uuid,
  p_product_name    text,
  p_slug            text,
  p_sku             text,
  p_product_type_id uuid,
  p_product_template_id uuid,
  p_layout_template_id  uuid,
  p_layout_version  integer,
  p_pricing_template_id uuid,
  p_asset_slot_id   uuid
)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
  v_upload   design_uploads;
  v_suite_id uuid;
  v_dpi_id   uuid;
BEGIN
  -- 1. Atomically claim the upload (draft → assigned)
  UPDATE design_uploads
     SET status = 'assigned'
   WHERE id = p_upload_id AND status = 'draft'
  RETURNING * INTO v_upload;

  IF v_upload IS NULL THEN
    RAISE EXCEPTION 'Upload already assigned or not found';
  END IF;

  -- 2. Create design suite
  INSERT INTO design_suites (name, slug, description, style_tags)
  VALUES (p_product_name, p_slug, p_product_name || ' design', '{}')
  RETURNING id INTO v_suite_id;

  -- 3. Create DPI — use thumbnail_url as preview_image_url if available
  INSERT INTO design_product_instances (
    product_type_id, product_template_id, layout_template_id,
    design_suite_id, pricing_template_id, layout_template_version,
    name, slug, sku,
    status, is_active,
    preview_image_url,
    max_content_height_pct, max_content_width_pct, content_gap_mm,
    has_reverse_side, reverse_price_pence
  )
  VALUES (
    p_product_type_id, p_product_template_id, p_layout_template_id,
    v_suite_id, p_pricing_template_id, p_layout_version,
    p_product_name, p_slug, p_sku,
    'draft', false,
    v_upload.thumbnail_url,
    60, 90, 5,
    false, 18
  )
  RETURNING id INTO v_dpi_id;

  -- 4. Create placed asset
  INSERT INTO dpi_placed_assets (dpi_id, asset_slot_id, asset_url)
  VALUES (v_dpi_id, p_asset_slot_id, v_upload.image_url);

  -- 5. Return result
  RETURN jsonb_build_object(
    'suite_id', v_suite_id,
    'dpi_id', v_dpi_id,
    'slug', p_slug
  );
END;
$$;
