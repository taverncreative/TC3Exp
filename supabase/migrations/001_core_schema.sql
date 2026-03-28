-- TC3 Wedding Stationery Platform — Core Schema
-- Version 1: Invitation-only, side-aware, reusable layout template architecture
--
-- Table creation order respects foreign key dependencies.
-- All IDs are uuid with gen_random_uuid().
-- Monetary values stored as integer pence to avoid float rounding.
-- Millimetre values use numeric(6,2) for sub-mm precision.
-- Side-aware columns default to 'front' for V1 compatibility.

-- =============================================================================
-- UTILITY: updated_at trigger function
-- =============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- 1. PRODUCT TYPES
-- Category of stationery. V1: Invitation only.
-- =============================================================================

CREATE TABLE product_types (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL UNIQUE,
  slug        text NOT NULL UNIQUE,
  description text,
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER set_product_types_updated_at
  BEFORE UPDATE ON product_types
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 2. PRODUCT TEMPLATES
-- Physical print format specification. Purely dimensional.
-- =============================================================================

CREATE TABLE product_templates (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  slug        text NOT NULL UNIQUE,
  width_mm    numeric(6,2) NOT NULL,
  height_mm   numeric(6,2) NOT NULL,
  bleed_mm    numeric(4,2) NOT NULL DEFAULT 3.00,
  dpi         integer NOT NULL DEFAULT 300,
  orientation text NOT NULL CHECK (orientation IN ('portrait', 'landscape', 'square')),
  description text,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER set_product_templates_updated_at
  BEFORE UPDATE ON product_templates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 3. TYPOGRAPHY PRESETS
-- Reusable named font configurations referenced by layout template fields.
-- =============================================================================

CREATE TABLE typography_presets (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name              text NOT NULL UNIQUE,
  font_family       text NOT NULL,
  font_weight       integer NOT NULL DEFAULT 400,
  font_style        text NOT NULL DEFAULT 'normal' CHECK (font_style IN ('normal', 'italic')),
  font_size_pt      numeric(5,2) NOT NULL,
  line_height_ratio numeric(4,2) NOT NULL DEFAULT 1.40,
  letter_spacing_em numeric(5,3) NOT NULL DEFAULT 0.000,
  text_transform    text NOT NULL DEFAULT 'none' CHECK (text_transform IN ('none', 'uppercase', 'lowercase', 'capitalize')),
  text_align        text NOT NULL DEFAULT 'center' CHECK (text_align IN ('left', 'center', 'right')),
  color_hex         text NOT NULL DEFAULT '#000000',
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER set_typography_presets_updated_at
  BEFORE UPDATE ON typography_presets
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 4. LAYOUT TEMPLATES
-- Reusable structural compositions. Designed once carefully, reused across many DPIs.
-- Always designed for a specific product_template (dimensions govern positioning).
-- =============================================================================

CREATE TABLE layout_templates (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_template_id uuid NOT NULL REFERENCES product_templates(id),
  name                text NOT NULL,
  slug                text NOT NULL UNIQUE,
  description         text,
  current_version     integer NOT NULL DEFAULT 1,
  is_active           boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_layout_templates_product_template ON layout_templates(product_template_id);

CREATE TRIGGER set_layout_templates_updated_at
  BEFORE UPDATE ON layout_templates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 5. LAYOUT TEMPLATE VERSIONS
-- Immutable snapshots of a layout template at a specific version.
-- Orders reference a version to guarantee reproducibility.
-- =============================================================================

CREATE TABLE layout_template_versions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  layout_template_id  uuid NOT NULL REFERENCES layout_templates(id),
  version_number      integer NOT NULL,
  snapshot_data       jsonb NOT NULL,
  change_notes        text,
  created_by          uuid,
  created_at          timestamptz NOT NULL DEFAULT now(),

  UNIQUE (layout_template_id, version_number)
);

CREATE INDEX idx_layout_template_versions_template ON layout_template_versions(layout_template_id);

-- =============================================================================
-- 6. LAYOUT TEMPLATE FIELDS
-- Personalisation field definitions within a layout template.
-- Side-aware. Supports text, textarea, paired_names, date, time, static_copy.
-- =============================================================================

CREATE TABLE layout_template_fields (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  layout_template_id    uuid NOT NULL REFERENCES layout_templates(id) ON DELETE CASCADE,
  field_key             text NOT NULL,
  label                 text NOT NULL,
  side                  text NOT NULL DEFAULT 'front' CHECK (side IN ('front', 'back')),
  section               text NOT NULL DEFAULT 'main',
  field_type            text NOT NULL DEFAULT 'text' CHECK (field_type IN ('text', 'textarea', 'paired_names', 'date', 'time', 'static_copy')),
  placeholder           text,
  default_value         text,
  max_characters        integer,
  max_lines             integer,
  is_required           boolean NOT NULL DEFAULT true,
  sort_order            integer NOT NULL DEFAULT 0,
  typography_preset_id  uuid NOT NULL REFERENCES typography_presets(id),
  y_position_mm         numeric(6,2) NOT NULL,
  x_center_mm           numeric(6,2),  -- NULL = centered on page
  width_pct             numeric(5,2) NOT NULL DEFAULT 80.00,
  is_accent_colored     boolean NOT NULL DEFAULT false,

  -- Auto-fit bounds: the layout engine shrinks text to fit within width_pct.
  -- font_size_pt from the typography preset is treated as the starting size.
  -- min_font_size_pt is the floor — text will not shrink below this.
  -- max_font_size_pt is the ceiling — text will not grow above this.
  -- NULL means no bound (engine uses preset font_size_pt as the ceiling,
  -- and a sensible global minimum as the floor).
  min_font_size_pt      numeric(5,2),
  max_font_size_pt      numeric(5,2),

  -- paired_names config (only used when field_type = 'paired_names')
  names_connector       text DEFAULT '&',
  connector_preset_id   uuid REFERENCES typography_presets(id),
  names_line_spacing_mm numeric(4,2),

  -- date/time config (only used when field_type IN ('date', 'time'))
  display_format        text,

  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),

  UNIQUE (layout_template_id, field_key)
);

CREATE INDEX idx_layout_template_fields_template ON layout_template_fields(layout_template_id, sort_order);

CREATE TRIGGER set_layout_template_fields_updated_at
  BEFORE UPDATE ON layout_template_fields
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 7. LAYOUT TEMPLATE ZONES
-- Safe zones (content must stay within) and exclusion zones (content must avoid).
-- Side-aware.
-- =============================================================================

CREATE TABLE layout_template_zones (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  layout_template_id  uuid NOT NULL REFERENCES layout_templates(id) ON DELETE CASCADE,
  zone_type           text NOT NULL CHECK (zone_type IN ('safe', 'exclusion')),
  name                text NOT NULL,
  side                text NOT NULL DEFAULT 'front' CHECK (side IN ('front', 'back')),
  top_mm              numeric(6,2) NOT NULL,
  left_mm             numeric(6,2) NOT NULL,
  width_mm            numeric(6,2) NOT NULL,
  height_mm           numeric(6,2) NOT NULL,
  notes               text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_layout_template_zones_template ON layout_template_zones(layout_template_id);

CREATE TRIGGER set_layout_template_zones_updated_at
  BEFORE UPDATE ON layout_template_zones
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 8. LAYOUT TEMPLATE ACCENT RULES
-- Defines which visual elements respond to customer accent color changes.
-- =============================================================================

CREATE TABLE layout_template_accent_rules (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  layout_template_id  uuid NOT NULL REFERENCES layout_templates(id) ON DELETE CASCADE,
  target_type         text NOT NULL CHECK (target_type IN ('field_text', 'asset_region', 'border', 'background_shape')),
  target_ref          text NOT NULL,  -- references field_key or asset slot_key
  opacity             numeric(3,2) NOT NULL DEFAULT 1.00,
  blend_mode          text NOT NULL DEFAULT 'normal' CHECK (blend_mode IN ('normal', 'multiply', 'overlay')),
  description         text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_layout_template_accent_rules_template ON layout_template_accent_rules(layout_template_id);

CREATE TRIGGER set_layout_template_accent_rules_updated_at
  BEFORE UPDATE ON layout_template_accent_rules
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 9. LAYOUT TEMPLATE ASSET SLOTS
-- Defines structural positions where artwork can be placed. DPIs fill these slots.
-- Side-aware.
-- =============================================================================

CREATE TABLE layout_template_asset_slots (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  layout_template_id  uuid NOT NULL REFERENCES layout_templates(id) ON DELETE CASCADE,
  slot_key            text NOT NULL,
  label               text NOT NULL,
  side                text NOT NULL DEFAULT 'front' CHECK (side IN ('front', 'back')),
  z_index             integer NOT NULL DEFAULT 0,
  x_mm                numeric(6,2) NOT NULL DEFAULT 0.00,
  y_mm                numeric(6,2) NOT NULL DEFAULT 0.00,
  width_mm            numeric(6,2) NOT NULL,
  height_mm           numeric(6,2) NOT NULL,
  opacity             numeric(3,2) NOT NULL DEFAULT 1.00,
  is_required         boolean NOT NULL DEFAULT true,
  is_accent_tintable  boolean NOT NULL DEFAULT false,
  sort_order          integer NOT NULL DEFAULT 0,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),

  UNIQUE (layout_template_id, slot_key)
);

CREATE INDEX idx_layout_template_asset_slots_template ON layout_template_asset_slots(layout_template_id);

CREATE TRIGGER set_layout_template_asset_slots_updated_at
  BEFORE UPDATE ON layout_template_asset_slots
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 10. DESIGN SUITES
-- Visual artwork theme. Independent of structure/layout.
-- =============================================================================

CREATE TABLE design_suites (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name              text NOT NULL,
  slug              text NOT NULL UNIQUE,
  description       text,
  style_tags        text[] NOT NULL DEFAULT '{}',
  preview_image_url text,
  is_active         boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER set_design_suites_updated_at
  BEFORE UPDATE ON design_suites
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 11. DESIGN SUITE COLOURS
-- 5 artwork-derived palette entries per suite. Informational, not customer-selectable.
-- =============================================================================

CREATE TABLE design_suite_colours (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  design_suite_id   uuid NOT NULL REFERENCES design_suites(id) ON DELETE CASCADE,
  role              text NOT NULL CHECK (role IN ('primary', 'secondary', 'tertiary', 'accent', 'neutral')),
  hex_value         text NOT NULL,
  name              text,
  sort_order        integer NOT NULL DEFAULT 0,
  created_at        timestamptz NOT NULL DEFAULT now(),

  UNIQUE (design_suite_id, role)
);

CREATE INDEX idx_design_suite_colours_suite ON design_suite_colours(design_suite_id);

-- =============================================================================
-- 12. GLOBAL COLOUR SWATCHES
-- 10 curated accent colors available to all customers.
-- =============================================================================

CREATE TABLE global_colour_swatches (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL UNIQUE,
  hex_value   text NOT NULL,
  sort_order  integer NOT NULL DEFAULT 0,
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER set_global_colour_swatches_updated_at
  BEFORE UPDATE ON global_colour_swatches
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 13. PRICING TEMPLATES
-- Reusable pricing tier structures. Many DPIs share the same pricing.
-- =============================================================================

CREATE TABLE pricing_templates (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  description text,
  currency    text NOT NULL DEFAULT 'GBP',
  is_active   boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER set_pricing_templates_updated_at
  BEFORE UPDATE ON pricing_templates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 14. PRICING TIERS
-- Quantity breakpoints within a pricing template.
-- =============================================================================

CREATE TABLE pricing_tiers (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pricing_template_id   uuid NOT NULL REFERENCES pricing_templates(id) ON DELETE CASCADE,
  min_quantity          integer NOT NULL,
  max_quantity          integer,  -- NULL = unlimited
  unit_price_pence      integer NOT NULL,
  sort_order            integer NOT NULL DEFAULT 0,
  created_at            timestamptz NOT NULL DEFAULT now(),

  UNIQUE (pricing_template_id, min_quantity)
);

CREATE INDEX idx_pricing_tiers_template ON pricing_tiers(pricing_template_id, min_quantity);

-- =============================================================================
-- 15. DESIGN PRODUCT INSTANCES (DPIs)
-- The sellable SKU combining product_type + product_template + layout_template
-- + design_suite + pricing_template.
-- =============================================================================

CREATE TABLE design_product_instances (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_type_id           uuid NOT NULL REFERENCES product_types(id),
  product_template_id       uuid NOT NULL REFERENCES product_templates(id),
  layout_template_id        uuid NOT NULL REFERENCES layout_templates(id),
  design_suite_id           uuid NOT NULL REFERENCES design_suites(id),
  pricing_template_id       uuid NOT NULL REFERENCES pricing_templates(id),
  layout_template_version   integer NOT NULL,
  name                      text NOT NULL,
  slug                      text NOT NULL UNIQUE,
  sku                       text NOT NULL UNIQUE,
  default_accent_swatch_id  uuid REFERENCES global_colour_swatches(id),
  status                    text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'review', 'published', 'archived')),
  published_at              timestamptz,
  preview_image_url         text,
  admin_notes               text,
  is_active                 boolean NOT NULL DEFAULT true,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),

  -- Composite FK: the referenced version must actually exist
  FOREIGN KEY (layout_template_id, layout_template_version)
    REFERENCES layout_template_versions(layout_template_id, version_number)
);

CREATE INDEX idx_dpi_product_type ON design_product_instances(product_type_id);
CREATE INDEX idx_dpi_product_template ON design_product_instances(product_template_id);
CREATE INDEX idx_dpi_layout_template ON design_product_instances(layout_template_id);
CREATE INDEX idx_dpi_design_suite ON design_product_instances(design_suite_id);
CREATE INDEX idx_dpi_published ON design_product_instances(status) WHERE status = 'published' AND is_active = true;
CREATE INDEX idx_dpi_slug ON design_product_instances(slug);

CREATE TRIGGER set_dpi_updated_at
  BEFORE UPDATE ON design_product_instances
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 16. DPI FIELD OVERRIDES
-- Sparse per-field overrides. NULL = inherit from layout template field.
-- =============================================================================

CREATE TABLE dpi_field_overrides (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dpi_id                uuid NOT NULL REFERENCES design_product_instances(id) ON DELETE CASCADE,
  layout_field_id       uuid NOT NULL REFERENCES layout_template_fields(id) ON DELETE CASCADE,

  -- All nullable: NULL = inherit from base field
  y_position_mm         numeric(6,2),
  x_center_mm           numeric(6,2),
  width_pct             numeric(5,2),
  typography_preset_id  uuid REFERENCES typography_presets(id),
  max_characters        integer,
  max_lines             integer,
  is_accent_colored     boolean,
  min_font_size_pt      numeric(5,2),
  max_font_size_pt      numeric(5,2),
  placeholder           text,
  default_value         text,
  names_connector       text,
  connector_preset_id   uuid REFERENCES typography_presets(id),
  names_line_spacing_mm numeric(4,2),
  display_format        text,

  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),

  UNIQUE (dpi_id, layout_field_id)
);

CREATE INDEX idx_dpi_field_overrides_dpi ON dpi_field_overrides(dpi_id);

CREATE TRIGGER set_dpi_field_overrides_updated_at
  BEFORE UPDATE ON dpi_field_overrides
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 17. DPI ZONE OVERRIDES
-- Sparse zone adjustments. NULL = inherit from layout template zone.
-- =============================================================================

CREATE TABLE dpi_zone_overrides (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dpi_id          uuid NOT NULL REFERENCES design_product_instances(id) ON DELETE CASCADE,
  layout_zone_id  uuid NOT NULL REFERENCES layout_template_zones(id) ON DELETE CASCADE,

  -- All nullable: NULL = inherit from base zone
  top_mm          numeric(6,2),
  left_mm         numeric(6,2),
  width_mm        numeric(6,2),
  height_mm       numeric(6,2),

  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  UNIQUE (dpi_id, layout_zone_id)
);

CREATE INDEX idx_dpi_zone_overrides_dpi ON dpi_zone_overrides(dpi_id);

CREATE TRIGGER set_dpi_zone_overrides_updated_at
  BEFORE UPDATE ON dpi_zone_overrides
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 18. DPI PLACED ASSETS
-- Fills layout template asset slots with actual artwork.
-- Position overrides use NULL = inherit from slot.
-- =============================================================================

CREATE TABLE dpi_placed_assets (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dpi_id          uuid NOT NULL REFERENCES design_product_instances(id) ON DELETE CASCADE,
  asset_slot_id   uuid NOT NULL REFERENCES layout_template_asset_slots(id) ON DELETE CASCADE,
  asset_url       text NOT NULL,

  -- Position overrides (NULL = inherit from slot)
  x_mm            numeric(6,2),
  y_mm            numeric(6,2),
  width_mm        numeric(6,2),
  height_mm       numeric(6,2),
  opacity         numeric(3,2),

  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),

  UNIQUE (dpi_id, asset_slot_id)
);

CREATE INDEX idx_dpi_placed_assets_dpi ON dpi_placed_assets(dpi_id);

CREATE TRIGGER set_dpi_placed_assets_updated_at
  BEFORE UPDATE ON dpi_placed_assets
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 19. CUSTOMERS
-- Customer profiles linked to Supabase Auth.
-- =============================================================================

CREATE TABLE customers (
  id          uuid PRIMARY KEY,  -- matches auth.users.id
  email       text NOT NULL UNIQUE,
  full_name   text,
  phone       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER set_customers_updated_at
  BEFORE UPDATE ON customers
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 20. ORDERS
-- =============================================================================

CREATE TABLE orders (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id             uuid NOT NULL REFERENCES customers(id),
  order_number            text NOT NULL UNIQUE,
  status                  text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'approved', 'in_production', 'shipped', 'delivered', 'cancelled')),
  total_pence             integer NOT NULL DEFAULT 0,
  currency                text NOT NULL DEFAULT 'GBP',
  stripe_session_id       text,
  stripe_payment_intent   text,
  shipping_name           text,
  shipping_address_line1  text,
  shipping_address_line2  text,
  shipping_city           text,
  shipping_postcode       text,
  shipping_country        text NOT NULL DEFAULT 'GB',
  print_cutoff_at         timestamptz,
  approved_at             timestamptz,
  admin_notes             text,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_orders_customer ON orders(customer_id, status);
CREATE INDEX idx_orders_status ON orders(status);

CREATE TRIGGER set_orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 21. ORDER ITEMS
-- =============================================================================

CREATE TABLE order_items (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id            uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  dpi_id              uuid NOT NULL REFERENCES design_product_instances(id),
  quantity            integer NOT NULL CHECK (quantity > 0),
  unit_price_pence    integer NOT NULL,
  line_total_pence    integer NOT NULL,
  accent_swatch_id    uuid REFERENCES global_colour_swatches(id),

  -- Working personalisation state: the customer's current editable data.
  -- Written at checkout from the cart. Updated when the customer edits before cutoff.
  -- Distinct from personalisation_snapshots which is the frozen approved version.
  -- Shape: { field_key: string | PairedNamesValue, ... } matching CustomerFieldValues.
  personalisation_data jsonb NOT NULL,

  approval_status     text NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'revision_requested', 'resubmitted')),
  approved_at         timestamptz,
  pdf_url             text,
  pdf_generated_at    timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_order_items_order ON order_items(order_id);

CREATE TRIGGER set_order_items_updated_at
  BEFORE UPDATE ON order_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================================================
-- 22. PERSONALISATION SNAPSHOTS
-- Immutable three-layer snapshot for exact reprint reproducibility.
-- Layer 1: customer_field_values (what the customer typed)
-- Layer 2: effective_* (merged template state)
-- Layer 3: resolved_layout (final computed rendering output)
-- =============================================================================

CREATE TABLE personalisation_snapshots (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id               uuid NOT NULL UNIQUE REFERENCES order_items(id) ON DELETE CASCADE,
  layout_template_version     integer NOT NULL,

  -- Layer 1: Customer inputs
  customer_field_values       jsonb NOT NULL,

  -- Layer 2: Effective template state (merged base + overrides)
  effective_field_definitions jsonb NOT NULL,
  effective_zones             jsonb NOT NULL,
  effective_asset_placements  jsonb NOT NULL,
  accent_rules                jsonb NOT NULL,
  accent_colour_hex           text,
  product_template_spec       jsonb NOT NULL,
  typography_presets_used      jsonb NOT NULL,

  -- Layer 3: Resolved layout output (final computed rendering state)
  resolved_layout             jsonb NOT NULL,

  -- Pricing
  pricing_snapshot            jsonb NOT NULL,

  created_at                  timestamptz NOT NULL DEFAULT now()
  -- No updated_at: snapshots are immutable
);

CREATE INDEX idx_personalisation_snapshots_order_item ON personalisation_snapshots(order_item_id);

-- =============================================================================
-- ROW LEVEL SECURITY
-- =============================================================================

-- Enable RLS on all tables
ALTER TABLE product_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE typography_presets ENABLE ROW LEVEL SECURITY;
ALTER TABLE layout_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE layout_template_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE layout_template_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE layout_template_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE layout_template_accent_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE layout_template_asset_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE design_suites ENABLE ROW LEVEL SECURITY;
ALTER TABLE design_suite_colours ENABLE ROW LEVEL SECURITY;
ALTER TABLE global_colour_swatches ENABLE ROW LEVEL SECURITY;
ALTER TABLE pricing_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE pricing_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE design_product_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE dpi_field_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE dpi_zone_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE dpi_placed_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE personalisation_snapshots ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Helper: check if the current user is an admin
-- Admin role stored in auth.users.raw_app_meta_data->>'role'
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean AS $$
BEGIN
  RETURN coalesce(
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin',
    false
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- ---------------------------------------------------------------------------
-- CATALOGUE TABLES: public read (active/published), admin write
-- ---------------------------------------------------------------------------

-- product_types
CREATE POLICY "Public read active product_types"
  ON product_types FOR SELECT
  USING (is_active = true);

CREATE POLICY "Admin manage product_types"
  ON product_types FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- product_templates
CREATE POLICY "Public read active product_templates"
  ON product_templates FOR SELECT
  USING (is_active = true);

CREATE POLICY "Admin manage product_templates"
  ON product_templates FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- typography_presets
CREATE POLICY "Public read typography_presets"
  ON typography_presets FOR SELECT
  USING (true);

CREATE POLICY "Admin manage typography_presets"
  ON typography_presets FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- layout_templates
CREATE POLICY "Public read active layout_templates"
  ON layout_templates FOR SELECT
  USING (is_active = true);

CREATE POLICY "Admin manage layout_templates"
  ON layout_templates FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- layout_template_versions
CREATE POLICY "Public read layout_template_versions"
  ON layout_template_versions FOR SELECT
  USING (true);

CREATE POLICY "Admin manage layout_template_versions"
  ON layout_template_versions FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- layout_template_fields
CREATE POLICY "Public read layout_template_fields"
  ON layout_template_fields FOR SELECT
  USING (true);

CREATE POLICY "Admin manage layout_template_fields"
  ON layout_template_fields FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- layout_template_zones
CREATE POLICY "Public read layout_template_zones"
  ON layout_template_zones FOR SELECT
  USING (true);

CREATE POLICY "Admin manage layout_template_zones"
  ON layout_template_zones FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- layout_template_accent_rules
CREATE POLICY "Public read layout_template_accent_rules"
  ON layout_template_accent_rules FOR SELECT
  USING (true);

CREATE POLICY "Admin manage layout_template_accent_rules"
  ON layout_template_accent_rules FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- layout_template_asset_slots
CREATE POLICY "Public read layout_template_asset_slots"
  ON layout_template_asset_slots FOR SELECT
  USING (true);

CREATE POLICY "Admin manage layout_template_asset_slots"
  ON layout_template_asset_slots FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- design_suites
CREATE POLICY "Public read active design_suites"
  ON design_suites FOR SELECT
  USING (is_active = true);

CREATE POLICY "Admin manage design_suites"
  ON design_suites FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- design_suite_colours
CREATE POLICY "Public read design_suite_colours"
  ON design_suite_colours FOR SELECT
  USING (true);

CREATE POLICY "Admin manage design_suite_colours"
  ON design_suite_colours FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- global_colour_swatches
CREATE POLICY "Public read active global_colour_swatches"
  ON global_colour_swatches FOR SELECT
  USING (is_active = true);

CREATE POLICY "Admin manage global_colour_swatches"
  ON global_colour_swatches FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- pricing_templates
CREATE POLICY "Public read active pricing_templates"
  ON pricing_templates FOR SELECT
  USING (is_active = true);

CREATE POLICY "Admin manage pricing_templates"
  ON pricing_templates FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- pricing_tiers
CREATE POLICY "Public read pricing_tiers"
  ON pricing_tiers FOR SELECT
  USING (true);

CREATE POLICY "Admin manage pricing_tiers"
  ON pricing_tiers FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- design_product_instances
CREATE POLICY "Public read published DPIs"
  ON design_product_instances FOR SELECT
  USING (status = 'published' AND is_active = true);

CREATE POLICY "Admin read all DPIs"
  ON design_product_instances FOR SELECT
  USING (is_admin());

CREATE POLICY "Admin manage DPIs"
  ON design_product_instances FOR INSERT
  WITH CHECK (is_admin());

CREATE POLICY "Admin update DPIs"
  ON design_product_instances FOR UPDATE
  USING (is_admin())
  WITH CHECK (is_admin());

CREATE POLICY "Admin delete DPIs"
  ON design_product_instances FOR DELETE
  USING (is_admin());

-- dpi_field_overrides
CREATE POLICY "Public read dpi_field_overrides"
  ON dpi_field_overrides FOR SELECT
  USING (true);

CREATE POLICY "Admin manage dpi_field_overrides"
  ON dpi_field_overrides FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- dpi_zone_overrides
CREATE POLICY "Public read dpi_zone_overrides"
  ON dpi_zone_overrides FOR SELECT
  USING (true);

CREATE POLICY "Admin manage dpi_zone_overrides"
  ON dpi_zone_overrides FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- dpi_placed_assets
CREATE POLICY "Public read dpi_placed_assets"
  ON dpi_placed_assets FOR SELECT
  USING (true);

CREATE POLICY "Admin manage dpi_placed_assets"
  ON dpi_placed_assets FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- ---------------------------------------------------------------------------
-- CUSTOMER-OWNED TABLES: own data only, admin full access
-- ---------------------------------------------------------------------------

-- customers
CREATE POLICY "Users read own profile"
  ON customers FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users update own profile"
  ON customers FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users insert own profile"
  ON customers FOR INSERT
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Admin manage customers"
  ON customers FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- orders
CREATE POLICY "Users read own orders"
  ON orders FOR SELECT
  USING (customer_id = auth.uid());

CREATE POLICY "Users insert own orders"
  ON orders FOR INSERT
  WITH CHECK (customer_id = auth.uid());

CREATE POLICY "Users update own orders"
  ON orders FOR UPDATE
  USING (customer_id = auth.uid())
  WITH CHECK (customer_id = auth.uid());

CREATE POLICY "Admin manage orders"
  ON orders FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- order_items (access via order ownership)
CREATE POLICY "Users read own order_items"
  ON order_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM orders
      WHERE orders.id = order_items.order_id
      AND orders.customer_id = auth.uid()
    )
  );

CREATE POLICY "Users insert own order_items"
  ON order_items FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM orders
      WHERE orders.id = order_items.order_id
      AND orders.customer_id = auth.uid()
    )
  );

CREATE POLICY "Users update own order_items"
  ON order_items FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM orders
      WHERE orders.id = order_items.order_id
      AND orders.customer_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM orders
      WHERE orders.id = order_items.order_id
      AND orders.customer_id = auth.uid()
    )
  );

CREATE POLICY "Admin manage order_items"
  ON order_items FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

-- personalisation_snapshots (access via order item -> order ownership)
CREATE POLICY "Users read own snapshots"
  ON personalisation_snapshots FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM order_items
      JOIN orders ON orders.id = order_items.order_id
      WHERE order_items.id = personalisation_snapshots.order_item_id
      AND orders.customer_id = auth.uid()
    )
  );

CREATE POLICY "Admin manage snapshots"
  ON personalisation_snapshots FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());
