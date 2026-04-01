/**
 * Gatefold invitation seed data for local development.
 *
 * Mirrors 039_gatefold_product.sql. Uses the same ID conventions
 * as the migration so either path produces identical data.
 *
 * Physical layout (254×177.8mm flat, landscape):
 *   Front: full 10×7" gate exterior — couple names + decorative flap text
 *   Inside Left  (x:   0–63.5mm)  — Guest info repeater + QR code
 *   Inside Centre (x: 63.5–190.5mm) — Invitation wording
 *   Inside Right  (x: 190.5–254mm) — Vertical timeline
 */

import type {
  ProductType,
  ProductTemplate,
  TypographyPreset,
  LayoutTemplate,
  LayoutTemplateField,
  LayoutTemplateZone,
  LayoutTemplateAccentRule,
  LayoutTemplateAssetSlot,
  DesignProductInstance,
  DPIPlacedAsset,
  DPIFieldOverride,
  DPIZoneOverride,
  PricingTemplate,
  PricingTier,
} from '../types/schema';

const ts = '2026-01-01T00:00:00Z';

// =============================================================================
// PRODUCT TYPE
// =============================================================================

export const gatefoldProductType: ProductType = {
  id: 'pt-gatefold-invitation',
  name: 'Gatefold Invitation',
  slug: 'gatefold-invitation',
  description: 'Gatefold invitation — 3 inside panels, 2 folds, 254×177.8mm flat (10×7")',
  sort_order: 3,
  is_active: true,
  created_at: ts,
  updated_at: ts,
};

// =============================================================================
// PRODUCT TEMPLATE — 254×177.8mm, 3mm bleed, 300 DPI, landscape
// =============================================================================

export const gatefoldProductTemplate: ProductTemplate = {
  id: 'tmpl-gatefold-254x178',
  name: 'Gatefold 254×178',
  slug: 'gatefold-254x178',
  product_type_id: 'pt-gatefold-invitation',
  width_mm: 254,
  height_mm: 177.8,
  bleed_mm: 3,
  dpi: 300,
  orientation: 'landscape',
  description: 'Gatefold invitation, 254×177.8mm flat (10×7"), folds to 127×177.8mm (5×7")',
  is_active: true,
  created_at: ts,
  updated_at: ts,
};

// =============================================================================
// TYPOGRAPHY PRESETS
// =============================================================================

export const gatefoldTypographyPresets: TypographyPreset[] = [
  // Front: display fonts (names + connector)
  { id: 'tp-gf-names-display', name: 'Gatefold Names Display', font_family: 'Cormorant Garamond', font_weight: 600, font_style: 'normal', font_size_pt: 28, line_height_ratio: 1.2, letter_spacing_em: 0.04, text_transform: 'none', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },
  { id: 'tp-gf-connector', name: 'Gatefold Connector', font_family: 'Cormorant Garamond', font_weight: 400, font_style: 'italic', font_size_pt: 16, line_height_ratio: 1.2, letter_spacing_em: 0, text_transform: 'none', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },
  // Front: flap text (date, monogram, tagline)
  { id: 'tp-gf-flap-text', name: 'Gatefold Flap Text', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7.5, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },

  // Inside Centre: invitation wording
  { id: 'tp-gf-wording-heading', name: 'Gatefold Wording Heading', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7.5, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },
  { id: 'tp-gf-wording-body', name: 'Gatefold Wording Body', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7.5, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },

  // Inside Left: guest info (accent headings + body)
  { id: 'tp-gf-guest-heading', name: 'Gatefold Guest Info Heading', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },
  { id: 'tp-gf-guest-body', name: 'Gatefold Guest Info Body', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },

  // Inside Right: vertical timeline
  { id: 'tp-gf-timeline-title', name: 'Gatefold Timeline Title', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 6, line_height_ratio: 1.3, letter_spacing_em: 0.08, text_transform: 'uppercase', text_align: 'left', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },
  { id: 'tp-gf-timeline-time', name: 'Gatefold Timeline Time', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 5.5, line_height_ratio: 1.3, letter_spacing_em: 0.04, text_transform: 'uppercase', text_align: 'left', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },
];

// =============================================================================
// LAYOUT TEMPLATE
// =============================================================================

export const gatefoldLayoutTemplate: LayoutTemplate = {
  id: 'lt-gatefold-classic',
  product_template_id: 'tmpl-gatefold-254x178',
  name: 'Classic Gatefold Layout',
  slug: 'classic-gatefold',
  description: 'Gatefold: Front gate → Inside left (guest info) + Centre (wording) + Right (timeline)',
  current_version: 1,
  is_active: true,
  created_at: ts,
  updated_at: ts,
};

// =============================================================================
// LAYOUT TEMPLATE FIELDS
// =============================================================================

export const gatefoldLayoutTemplateFields: LayoutTemplateField[] = [
  // ── Front: full 254×177.8mm artboard ─────────────────────────────────

  // Couple names — centred on the front
  {
    id: 'fld-gf-couple-names', layout_template_id: 'lt-gatefold-classic',
    field_key: 'couple_names', label: 'Names', side: 'front', section: 'front',
    field_type: 'paired_names', placeholder: null, default_value: null,
    max_characters: 30, max_lines: null, is_required: true, sort_order: 1,
    typography_preset_id: 'tp-gf-names-display', y_position_mm: 55, x_center_mm: 127,
    width_pct: 50, is_accent_colored: true, connector_is_accent_colored: false,
    min_font_size_pt: 18, max_font_size_pt: null, names_connector: '&',
    connector_preset_id: 'tp-gf-connector', names_on_one_line: false,
    names_line_spacing_mm: -4, display_format: null, stroke_weight_px: null,
    is_hidden: false, created_at: ts, updated_at: ts,
  },

  // Left flap date
  {
    id: 'fld-gf-flap-date', layout_template_id: 'lt-gatefold-classic',
    field_key: 'event_date', label: 'Date', side: 'front', section: 'front',
    field_type: 'date', placeholder: null, default_value: null,
    max_characters: null, max_lines: null, is_required: true, sort_order: 2,
    typography_preset_id: 'tp-gf-flap-text', y_position_mm: 120, x_center_mm: 31.75,
    width_pct: 20, is_accent_colored: false, connector_is_accent_colored: false,
    min_font_size_pt: 6, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: 'DD.MM.YY', stroke_weight_px: 0.2,
    is_hidden: false, created_at: ts, updated_at: ts,
  },

  // Right flap tagline
  {
    id: 'fld-gf-flap-tagline', layout_template_id: 'lt-gatefold-classic',
    field_key: 'tagline', label: 'Tagline', side: 'front', section: 'front',
    field_type: 'text', placeholder: 'We\'re getting married!', default_value: null,
    max_characters: 40, max_lines: null, is_required: false, sort_order: 3,
    typography_preset_id: 'tp-gf-flap-text', y_position_mm: 120, x_center_mm: 222.25,
    width_pct: 20, is_accent_colored: false, connector_is_accent_colored: false,
    min_font_size_pt: 6, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: null, stroke_weight_px: 0.2,
    is_hidden: false, created_at: ts, updated_at: ts,
  },

  // Centre front monogram / venue
  {
    id: 'fld-gf-flap-venue', layout_template_id: 'lt-gatefold-classic',
    field_key: 'venue_name', label: 'Venue', side: 'front', section: 'front',
    field_type: 'text', placeholder: 'Kent, UK', default_value: null,
    max_characters: 50, max_lines: null, is_required: false, sort_order: 4,
    typography_preset_id: 'tp-gf-flap-text', y_position_mm: 140, x_center_mm: 127,
    width_pct: 40, is_accent_colored: false, connector_is_accent_colored: false,
    min_font_size_pt: 6, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: null, stroke_weight_px: 0.2,
    is_hidden: false, created_at: ts, updated_at: ts,
  },

  // ── Inside Centre (x: 63.5–190.5mm) — standard invitation wording ────

  {
    id: 'fld-gf-wording-heading', layout_template_id: 'lt-gatefold-classic',
    field_key: 'wording_heading', label: 'Invitation Heading', side: 'back', section: 'inside_centre',
    field_type: 'text', placeholder: 'Together with their families', default_value: null,
    max_characters: 80, max_lines: null, is_required: false, sort_order: 10,
    typography_preset_id: 'tp-gf-wording-heading', y_position_mm: 30, x_center_mm: 127,
    width_pct: 80, is_accent_colored: false, connector_is_accent_colored: false,
    min_font_size_pt: 6, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: null, stroke_weight_px: 0.2,
    is_hidden: false, created_at: ts, updated_at: ts,
  },
  {
    id: 'fld-gf-wording-names', layout_template_id: 'lt-gatefold-classic',
    field_key: 'wording_names', label: 'Names (Wording)', side: 'back', section: 'inside_centre',
    field_type: 'paired_names', placeholder: null, default_value: null,
    max_characters: 30, max_lines: null, is_required: true, sort_order: 11,
    typography_preset_id: 'tp-gf-names-display', y_position_mm: 45, x_center_mm: 127,
    width_pct: 85, is_accent_colored: true, connector_is_accent_colored: false,
    min_font_size_pt: 14, max_font_size_pt: null, names_connector: '&',
    connector_preset_id: 'tp-gf-connector', names_on_one_line: false,
    names_line_spacing_mm: -4, display_format: null, stroke_weight_px: null,
    is_hidden: false, created_at: ts, updated_at: ts,
  },
  {
    id: 'fld-gf-wording-body', layout_template_id: 'lt-gatefold-classic',
    field_key: 'wording_body', label: 'Invitation Wording', side: 'back', section: 'inside_centre',
    field_type: 'textarea', placeholder: 'Request the pleasure of your company...', default_value: null,
    max_characters: 400, max_lines: 8, is_required: true, sort_order: 12,
    typography_preset_id: 'tp-gf-wording-body', y_position_mm: 90, x_center_mm: 127,
    width_pct: 75, is_accent_colored: false, connector_is_accent_colored: false,
    min_font_size_pt: 6, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: null, stroke_weight_px: 0.2,
    is_hidden: false, created_at: ts, updated_at: ts,
  },

  // ── Inside Left (x: 0–63.5mm) — Guest info repeater ──────────────────
  // Note: repeater fields (guest_info_header_N / guest_info_body_N) are
  // code-computed like timeline events. These template fields define the
  // section heading only. Actual repeater entries come from CustomerFieldValues.

  {
    id: 'fld-gf-guest-section-heading', layout_template_id: 'lt-gatefold-classic',
    field_key: 'guest_section_heading', label: 'Guest Info Section Title', side: 'back', section: 'inside_left',
    field_type: 'text', placeholder: 'Guest Information', default_value: null,
    max_characters: 40, max_lines: null, is_required: false, sort_order: 20,
    typography_preset_id: 'tp-gf-guest-heading', y_position_mm: 10, x_center_mm: 31.75,
    width_pct: 80, is_accent_colored: true, connector_is_accent_colored: false,
    min_font_size_pt: 5, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: null, stroke_weight_px: 0.2,
    is_hidden: false, created_at: ts, updated_at: ts,
  },

  // ── Inside Right (x: 190.5–254mm) — Vertical timeline ────────────────
  // Timeline events are code-computed via computeVerticalTimelineBlock().
  // No template fields needed — data comes from CustomerFieldValues.
];

// =============================================================================
// LAYOUT TEMPLATE ZONES
// =============================================================================

export const gatefoldLayoutTemplateZones: LayoutTemplateZone[] = [
  // Front safe zone (full artboard minus edge margins)
  { id: 'zone-gf-front-safe', layout_template_id: 'lt-gatefold-classic', zone_type: 'safe', name: 'Front Safe Zone', side: 'front', top_mm: 5, left_mm: 5, width_mm: 244, height_mm: 167.8, notes: 'Full front gate safe zone — 5mm from edges', created_at: ts, updated_at: ts },

  // Inside panels — safe zones account for fold margins
  { id: 'zone-gf-il-safe', layout_template_id: 'lt-gatefold-classic', zone_type: 'safe', name: 'Inside Left Safe Zone', side: 'back', top_mm: 5, left_mm: 5, width_mm: 53.5, height_mm: 167.8, notes: 'Inside left panel — 5mm from edges and fold', created_at: ts, updated_at: ts },
  { id: 'zone-gf-ic-safe', layout_template_id: 'lt-gatefold-classic', zone_type: 'safe', name: 'Inside Centre Safe Zone', side: 'back', top_mm: 5, left_mm: 68.5, width_mm: 117, height_mm: 167.8, notes: 'Inside centre panel — 5mm from folds', created_at: ts, updated_at: ts },
  { id: 'zone-gf-ir-safe', layout_template_id: 'lt-gatefold-classic', zone_type: 'safe', name: 'Inside Right Safe Zone', side: 'back', top_mm: 5, left_mm: 195.5, width_mm: 53.5, height_mm: 167.8, notes: 'Inside right panel — 5mm from fold and edge', created_at: ts, updated_at: ts },
];

// =============================================================================
// ACCENT RULES
// =============================================================================

export const gatefoldAccentRules: LayoutTemplateAccentRule[] = [
  { id: 'ar-gf-names', layout_template_id: 'lt-gatefold-classic', target_type: 'field_text', target_ref: 'couple_names', opacity: 1.0, blend_mode: 'normal', description: 'Couple names use accent colour', created_at: ts, updated_at: ts },
  { id: 'ar-gf-wording-names', layout_template_id: 'lt-gatefold-classic', target_type: 'field_text', target_ref: 'wording_names', opacity: 1.0, blend_mode: 'normal', description: 'Wording names use accent colour', created_at: ts, updated_at: ts },
  { id: 'ar-gf-guest-heading', layout_template_id: 'lt-gatefold-classic', target_type: 'field_text', target_ref: 'guest_section_heading', opacity: 1.0, blend_mode: 'normal', description: 'Guest info heading uses accent colour', created_at: ts, updated_at: ts },
  { id: 'ar-gf-background', layout_template_id: 'lt-gatefold-classic', target_type: 'asset_region', target_ref: 'background', opacity: 0.0, blend_mode: 'normal', description: 'Background artwork (no tint by default)', created_at: ts, updated_at: ts },
];

// =============================================================================
// ASSET SLOTS
// =============================================================================

export const gatefoldAssetSlots: LayoutTemplateAssetSlot[] = [
  // Front: full-artboard background
  { id: 'slot-gf-front-bg', layout_template_id: 'lt-gatefold-classic', slot_key: 'front_background', label: 'Front Background', side: 'front', z_index: -10, x_mm: 0, y_mm: 0, width_mm: 254, height_mm: 177.8, opacity: 1.0, is_required: true, is_accent_tintable: false, sort_order: 1, created_at: ts, updated_at: ts },

  // Front: decorative elements
  { id: 'slot-gf-front-deco-top', layout_template_id: 'lt-gatefold-classic', slot_key: 'front_decoration_top', label: 'Front Top Decoration', side: 'front', z_index: -5, x_mm: 0, y_mm: 0, width_mm: 254, height_mm: 30, opacity: 1.0, is_required: false, is_accent_tintable: true, sort_order: 2, created_at: ts, updated_at: ts },
  { id: 'slot-gf-front-deco-bottom', layout_template_id: 'lt-gatefold-classic', slot_key: 'front_decoration_bottom', label: 'Front Bottom Decoration', side: 'front', z_index: -5, x_mm: 0, y_mm: 150, width_mm: 254, height_mm: 27.8, opacity: 0.8, is_required: false, is_accent_tintable: true, sort_order: 3, created_at: ts, updated_at: ts },

  // Inside: full-artboard background
  { id: 'slot-gf-inside-bg', layout_template_id: 'lt-gatefold-classic', slot_key: 'inside_background', label: 'Inside Background', side: 'back', z_index: -10, x_mm: 0, y_mm: 0, width_mm: 254, height_mm: 177.8, opacity: 1.0, is_required: true, is_accent_tintable: false, sort_order: 4, created_at: ts, updated_at: ts },
];

// =============================================================================
// PRICING
// =============================================================================

export const gatefoldPricingTemplate: PricingTemplate = {
  id: 'price-gatefold',
  name: 'Standard Gatefold Pricing',
  description: 'Quantity pricing for gatefold invitations',
  currency: 'GBP',
  is_active: true,
  created_at: ts,
  updated_at: ts,
};

export const gatefoldPricingTiers: PricingTier[] = [
  { id: 'tier-gf-1', pricing_template_id: 'price-gatefold', min_quantity: 1, max_quantity: 24, unit_price_pence: 550, sort_order: 1, created_at: ts },
  { id: 'tier-gf-2', pricing_template_id: 'price-gatefold', min_quantity: 25, max_quantity: 49, unit_price_pence: 495, sort_order: 2, created_at: ts },
  { id: 'tier-gf-3', pricing_template_id: 'price-gatefold', min_quantity: 50, max_quantity: 74, unit_price_pence: 450, sort_order: 3, created_at: ts },
  { id: 'tier-gf-4', pricing_template_id: 'price-gatefold', min_quantity: 75, max_quantity: 99, unit_price_pence: 420, sort_order: 4, created_at: ts },
  { id: 'tier-gf-5', pricing_template_id: 'price-gatefold', min_quantity: 100, max_quantity: null, unit_price_pence: 395, sort_order: 5, created_at: ts },
];

// =============================================================================
// DESIGN PRODUCT INSTANCE (placeholder — no real artwork yet)
// =============================================================================

export const gatefoldDPI: DesignProductInstance = {
  id: 'dpi-gf-botanical-gatefold',
  product_type_id: 'pt-gatefold-invitation',
  product_template_id: 'tmpl-gatefold-254x178',
  layout_template_id: 'lt-gatefold-classic',
  design_suite_id: 'ds-botanical-garden',
  pricing_template_id: 'price-gatefold',
  layout_template_version: 1,
  name: 'Botanical Garden Gatefold',
  slug: 'botanical-garden-gatefold',
  sku: 'BG-GF-INV-001',
  default_accent_swatch_id: 'sw-sage-green',
  status: 'published',
  published_at: ts,
  preview_image_url: null,
  admin_notes: null,
  max_content_height_pct: 90,
  max_content_width_pct: 90,
  content_gap_mm: 3,
  has_reverse_side: false,
  reverse_price_pence: 0,
  is_active: true,
  created_at: ts,
  updated_at: ts,
};

// Placeholder assets for the front background
export const gatefoldDPIAssets: DPIPlacedAsset[] = [
  {
    id: 'asset-gf-front-bg',
    dpi_id: 'dpi-gf-botanical-gatefold',
    asset_slot_id: 'slot-gf-front-bg',
    asset_url: '',
    x_mm: 0,
    y_mm: 0,
    width_mm: 254,
    height_mm: 177.8,
    opacity: 1.0,
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'asset-gf-inside-bg',
    dpi_id: 'dpi-gf-botanical-gatefold',
    asset_slot_id: 'slot-gf-inside-bg',
    asset_url: '',
    x_mm: 0,
    y_mm: 0,
    width_mm: 254,
    height_mm: 177.8,
    opacity: 1.0,
    created_at: ts,
    updated_at: ts,
  },
];

export const gatefoldDPIFieldOverrides: DPIFieldOverride[] = [];
export const gatefoldDPIZoneOverrides: DPIZoneOverride[] = [];
