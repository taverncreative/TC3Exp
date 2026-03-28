/**
 * Demo seed data for the vertical slice.
 *
 * One fully typed DPI ("Botanical Garden A5 Invitation") with all building
 * blocks wired through real schema types. Uses placeholder colours for
 * artwork since we have no real image assets yet.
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
  GlobalColourSwatch,
  PricingTemplate,
  PricingTier,
} from '../types/schema';

// =============================================================================
// PRODUCT TYPE
// =============================================================================

export const demoProductType: ProductType = {
  id: 'pt-invitation',
  name: 'Invitation',
  slug: 'invitation',
  description: 'Wedding invitation cards',
  sort_order: 1,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

// =============================================================================
// PRODUCT TEMPLATE
// =============================================================================

export const demoProductTemplate: ProductTemplate = {
  id: 'tmpl-a5-portrait',
  name: 'A5 Portrait',
  slug: 'a5-portrait',
  width_mm: 148,
  height_mm: 210,
  bleed_mm: 3,
  dpi: 300,
  orientation: 'portrait',
  description: 'Standard A5 portrait invitation',
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

// =============================================================================
// TYPOGRAPHY PRESETS
// =============================================================================

const ts = '2026-01-01T00:00:00Z';

export const demoTypographyPresets: TypographyPreset[] = [
  {
    id: 'tp-names-display',
    name: 'Names Display',
    font_family: 'Georgia',
    font_weight: 400,
    font_style: 'normal',
    font_size_pt: 30,
    line_height_ratio: 1.2,
    letter_spacing_em: 0.04,
    text_transform: 'none',
    text_align: 'center',
    color_hex: '#1a1a1a',
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'tp-connector',
    name: 'Connector Script',
    font_family: 'Georgia',
    font_weight: 400,
    font_style: 'italic',
    font_size_pt: 18,
    line_height_ratio: 1.2,
    letter_spacing_em: 0,
    text_transform: 'none',
    text_align: 'center',
    color_hex: '#1a1a1a',
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'tp-heading-serif',
    name: 'Heading Serif',
    font_family: 'Georgia',
    font_weight: 400,
    font_style: 'normal',
    font_size_pt: 12,
    line_height_ratio: 1.4,
    letter_spacing_em: 0.12,
    text_transform: 'uppercase',
    text_align: 'center',
    color_hex: '#1a1a1a',
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'tp-body-serif',
    name: 'Body Serif',
    font_family: 'Georgia',
    font_weight: 400,
    font_style: 'normal',
    font_size_pt: 10,
    line_height_ratio: 1.5,
    letter_spacing_em: 0.06,
    text_transform: 'none',
    text_align: 'center',
    color_hex: '#1a1a1a',
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'tp-detail-sans',
    name: 'Detail Sans',
    font_family: 'system-ui',
    font_weight: 400,
    font_style: 'normal',
    font_size_pt: 7.5,
    line_height_ratio: 1.5,
    letter_spacing_em: 0.1,
    text_transform: 'uppercase',
    text_align: 'center',
    color_hex: '#666666',
    created_at: ts,
    updated_at: ts,
  },
];

// =============================================================================
// LAYOUT TEMPLATE
// =============================================================================

export const demoLayoutTemplate: LayoutTemplate = {
  id: 'lt-centred-floral-a5',
  product_template_id: 'tmpl-a5-portrait',
  name: 'Centred Floral Layout',
  slug: 'centred-floral-a5-portrait',
  description: 'Classic centred layout with top and bottom floral zones',
  current_version: 1,
  is_active: true,
  created_at: ts,
  updated_at: ts,
};

// =============================================================================
// LAYOUT TEMPLATE FIELDS
// =============================================================================

export const demoLayoutTemplateFields: LayoutTemplateField[] = [
  {
    id: 'fld-couple-names',
    layout_template_id: 'lt-centred-floral-a5',
    field_key: 'couple_names',
    label: 'Names',
    side: 'front',
    section: 'main',
    field_type: 'paired_names',
    placeholder: null,
    default_value: null,
    max_characters: 30,
    max_lines: null,
    is_required: true,
    sort_order: 1,
    typography_preset_id: 'tp-names-display',
    y_position_mm: 55,
    x_center_mm: null,
    width_pct: 85,
    is_accent_colored: true,
    connector_is_accent_colored: false,
    min_font_size_pt: 18,
    max_font_size_pt: null,
    names_connector: '&',
    connector_preset_id: 'tp-connector',
    names_on_one_line: false,
    names_line_spacing_mm:1,
    display_format: null,
    stroke_weight_px: null,
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'fld-event-date',
    layout_template_id: 'lt-centred-floral-a5',
    field_key: 'event_date',
    label: 'Date',
    side: 'front',
    section: 'main',
    field_type: 'date',
    placeholder: null,
    default_value: null,
    max_characters: null,
    max_lines: null,
    is_required: true,
    sort_order: 2,
    typography_preset_id: 'tp-heading-serif',
    y_position_mm: 105,
    x_center_mm: null,
    width_pct: 70,
    is_accent_colored: false,
    connector_is_accent_colored: false,
    min_font_size_pt: 9,
    max_font_size_pt: null,
    names_connector: null,
    connector_preset_id: null,
    names_on_one_line: false,
    names_line_spacing_mm:null,
    display_format: 'D MMMM YYYY',
    stroke_weight_px: null,
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'fld-event-time',
    layout_template_id: 'lt-centred-floral-a5',
    field_key: 'event_time',
    label: 'Time',
    side: 'front',
    section: 'main',
    field_type: 'time',
    placeholder: null,
    default_value: null,
    max_characters: null,
    max_lines: null,
    is_required: true,
    sort_order: 3,
    typography_preset_id: 'tp-body-serif',
    y_position_mm: 117,
    x_center_mm: null,
    width_pct: 60,
    is_accent_colored: false,
    connector_is_accent_colored: false,
    min_font_size_pt: 8,
    max_font_size_pt: null,
    names_connector: null,
    connector_preset_id: null,
    names_on_one_line: false,
    names_line_spacing_mm:null,
    display_format: 'h:mm a',
    stroke_weight_px: null,
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'fld-venue-name',
    layout_template_id: 'lt-centred-floral-a5',
    field_key: 'venue_name',
    label: 'Venue',
    side: 'front',
    section: 'main',
    field_type: 'text',
    placeholder: 'Venue name',
    default_value: null,
    max_characters: 60,
    max_lines: null,
    is_required: true,
    sort_order: 4,
    typography_preset_id: 'tp-heading-serif',
    y_position_mm: 130,
    x_center_mm: null,
    width_pct: 75,
    is_accent_colored: false,
    connector_is_accent_colored: false,
    min_font_size_pt: 8,
    max_font_size_pt: null,
    names_connector: null,
    connector_preset_id: null,
    names_on_one_line: false,
    names_line_spacing_mm:null,
    display_format: null,
    stroke_weight_px: null,
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'fld-venue-address',
    layout_template_id: 'lt-centred-floral-a5',
    field_key: 'venue_address',
    label: 'Address',
    side: 'front',
    section: 'main',
    field_type: 'textarea',
    placeholder: 'Venue address',
    default_value: null,
    max_characters: 120,
    max_lines: 3,
    is_required: false,
    sort_order: 5,
    typography_preset_id: 'tp-body-serif',
    y_position_mm: 144,
    x_center_mm: null,
    width_pct: 70,
    is_accent_colored: false,
    connector_is_accent_colored: false,
    min_font_size_pt: 7,
    max_font_size_pt: null,
    names_connector: null,
    connector_preset_id: null,
    names_on_one_line: false,
    names_line_spacing_mm:null,
    display_format: null,
    stroke_weight_px: null,
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'fld-rsvp',
    layout_template_id: 'lt-centred-floral-a5',
    field_key: 'rsvp_text',
    label: 'RSVP',
    side: 'front',
    section: 'main',
    field_type: 'text',
    placeholder: 'RSVP by 1st May 2027',
    default_value: null,
    max_characters: 60,
    max_lines: null,
    is_required: false,
    sort_order: 6,
    typography_preset_id: 'tp-detail-sans',
    y_position_mm: 165,
    x_center_mm: null,
    width_pct: 65,
    is_accent_colored: false,
    connector_is_accent_colored: false,
    min_font_size_pt: 6,
    max_font_size_pt: null,
    names_connector: null,
    connector_preset_id: null,
    names_on_one_line: false,
    names_line_spacing_mm:null,
    display_format: null,
    stroke_weight_px: null,
    created_at: ts,
    updated_at: ts,
  },
];

// =============================================================================
// LAYOUT TEMPLATE ZONES
// =============================================================================

export const demoLayoutTemplateZones: LayoutTemplateZone[] = [
  {
    id: 'zone-safe-content',
    layout_template_id: 'lt-centred-floral-a5',
    zone_type: 'safe',
    name: 'Content Safe Area',
    side: 'front',
    top_mm: 50,
    left_mm: 12,
    width_mm: 124,
    height_mm: 120,
    notes: 'All customer text must stay within this area',
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'zone-excl-top',
    layout_template_id: 'lt-centred-floral-a5',
    zone_type: 'exclusion',
    name: 'Top Floral Zone',
    side: 'front',
    top_mm: 0,
    left_mm: 0,
    width_mm: 148,
    height_mm: 45,
    notes: 'Reserved for top floral artwork',
    created_at: ts,
    updated_at: ts,
  },
];

// =============================================================================
// LAYOUT TEMPLATE ACCENT RULES
// =============================================================================

export const demoLayoutTemplateAccentRules: LayoutTemplateAccentRule[] = [
  {
    id: 'ar-names',
    layout_template_id: 'lt-centred-floral-a5',
    target_type: 'field_text',
    target_ref: 'couple_names',
    opacity: 1.0,
    blend_mode: 'normal',
    description: 'Couple names use accent colour',
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'ar-top-decoration',
    layout_template_id: 'lt-centred-floral-a5',
    target_type: 'asset_region',
    target_ref: 'top_decoration',
    opacity: 0.3,
    blend_mode: 'multiply',
    description: 'Top decoration tinted with accent',
    created_at: ts,
    updated_at: ts,
  },
];

// =============================================================================
// LAYOUT TEMPLATE ASSET SLOTS
// =============================================================================

export const demoLayoutTemplateAssetSlots: LayoutTemplateAssetSlot[] = [
  {
    id: 'slot-background',
    layout_template_id: 'lt-centred-floral-a5',
    slot_key: 'background',
    label: 'Background',
    side: 'front',
    z_index: -10,
    x_mm: 0,
    y_mm: 0,
    width_mm: 148,
    height_mm: 210,
    opacity: 1.0,
    is_required: true,
    is_accent_tintable: false,
    sort_order: 1,
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'slot-top-decoration',
    layout_template_id: 'lt-centred-floral-a5',
    slot_key: 'top_decoration',
    label: 'Top Decoration',
    side: 'front',
    z_index: -5,
    x_mm: 0,
    y_mm: 0,
    width_mm: 148,
    height_mm: 50,
    opacity: 1.0,
    is_required: true,
    is_accent_tintable: true,
    sort_order: 2,
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'slot-bottom-decoration',
    layout_template_id: 'lt-centred-floral-a5',
    slot_key: 'bottom_decoration',
    label: 'Bottom Decoration',
    side: 'front',
    z_index: -5,
    x_mm: 0,
    y_mm: 170,
    width_mm: 148,
    height_mm: 40,
    opacity: 0.8,
    is_required: false,
    is_accent_tintable: true,
    sort_order: 3,
    created_at: ts,
    updated_at: ts,
  },
];

// =============================================================================
// GLOBAL COLOUR SWATCHES
// =============================================================================

export const demoGlobalSwatches: GlobalColourSwatch[] = [
  { id: 'sw-dusty-rose', name: 'Dusty Rose', hex_value: '#C9A0A0', sort_order: 1, is_active: true, created_at: ts, updated_at: ts },
  { id: 'sw-blush-pink', name: 'Blush Pink', hex_value: '#E8C4C4', sort_order: 2, is_active: true, created_at: ts, updated_at: ts },
  { id: 'sw-sage-green', name: 'Sage Green', hex_value: '#9CAF88', sort_order: 3, is_active: true, created_at: ts, updated_at: ts },
  { id: 'sw-eucalyptus', name: 'Eucalyptus', hex_value: '#6B8F71', sort_order: 4, is_active: true, created_at: ts, updated_at: ts },
  { id: 'sw-navy', name: 'Navy', hex_value: '#1B3A4B', sort_order: 5, is_active: true, created_at: ts, updated_at: ts },
  { id: 'sw-champagne-gold', name: 'Champagne Gold', hex_value: '#C9A84C', sort_order: 6, is_active: true, created_at: ts, updated_at: ts },
  { id: 'sw-burgundy', name: 'Burgundy', hex_value: '#6B2737', sort_order: 7, is_active: true, created_at: ts, updated_at: ts },
  { id: 'sw-slate-blue', name: 'Slate Blue', hex_value: '#7B8FA1', sort_order: 8, is_active: true, created_at: ts, updated_at: ts },
  { id: 'sw-terracotta', name: 'Terracotta', hex_value: '#C67D5B', sort_order: 9, is_active: true, created_at: ts, updated_at: ts },
  { id: 'sw-charcoal', name: 'Charcoal', hex_value: '#3C3C3C', sort_order: 10, is_active: true, created_at: ts, updated_at: ts },
];

// =============================================================================
// PRICING
// =============================================================================

export const demoPricingTemplate: PricingTemplate = {
  id: 'price-standard-a5',
  name: 'Standard A5 Pricing',
  description: 'Default quantity pricing for A5 invitation cards',
  currency: 'GBP',
  is_active: true,
  created_at: ts,
  updated_at: ts,
};

export const demoPricingTiers: PricingTier[] = [
  { id: 'tier-1', pricing_template_id: 'price-standard-a5', min_quantity: 1, max_quantity: 24, unit_price_pence: 275, sort_order: 1, created_at: ts },
  { id: 'tier-2', pricing_template_id: 'price-standard-a5', min_quantity: 25, max_quantity: 49, unit_price_pence: 245, sort_order: 2, created_at: ts },
  { id: 'tier-3', pricing_template_id: 'price-standard-a5', min_quantity: 50, max_quantity: 74, unit_price_pence: 220, sort_order: 3, created_at: ts },
  { id: 'tier-4', pricing_template_id: 'price-standard-a5', min_quantity: 75, max_quantity: 99, unit_price_pence: 200, sort_order: 4, created_at: ts },
  { id: 'tier-5', pricing_template_id: 'price-standard-a5', min_quantity: 100, max_quantity: null, unit_price_pence: 185, sort_order: 5, created_at: ts },
];

// =============================================================================
// DESIGN PRODUCT INSTANCE
// =============================================================================

export const demoDPI: DesignProductInstance = {
  id: 'dpi-botanical-garden-a5',
  product_type_id: 'pt-invitation',
  product_template_id: 'tmpl-a5-portrait',
  layout_template_id: 'lt-centred-floral-a5',
  design_suite_id: 'ds-botanical-garden',
  pricing_template_id: 'price-standard-a5',
  layout_template_version: 1,
  name: 'Botanical Garden Invitation',
  slug: 'botanical-garden-a5-invitation',
  sku: 'BG-A5P-INV-001',
  default_accent_swatch_id: 'sw-sage-green',
  status: 'published',
  published_at: '2026-03-01T00:00:00Z',
  preview_image_url: null,
  admin_notes: null,
  max_content_height_pct: 60,
  max_content_width_pct: 90,
  content_gap_mm: 5,
  is_active: true,
  created_at: ts,
  updated_at: ts,
};

// Placed assets — using placeholder CSS gradients (no real images yet)
export const demoPlacedAssets: DPIPlacedAsset[] = [
  {
    id: 'pa-bg',
    dpi_id: 'dpi-botanical-garden-a5',
    asset_slot_id: 'slot-background',
    asset_url: 'demo:background',
    x_mm: null,
    y_mm: null,
    width_mm: null,
    height_mm: null,
    opacity: null,
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'pa-top',
    dpi_id: 'dpi-botanical-garden-a5',
    asset_slot_id: 'slot-top-decoration',
    asset_url: 'demo:top-decoration',
    x_mm: null,
    y_mm: null,
    width_mm: null,
    height_mm: null,
    opacity: null,
    created_at: ts,
    updated_at: ts,
  },
  {
    id: 'pa-bottom',
    dpi_id: 'dpi-botanical-garden-a5',
    asset_slot_id: 'slot-bottom-decoration',
    asset_url: 'demo:bottom-decoration',
    x_mm: null,
    y_mm: null,
    width_mm: null,
    height_mm: null,
    opacity: null,
    created_at: ts,
    updated_at: ts,
  },
];

// No overrides for the demo — all inherited from layout template
export const demoFieldOverrides: DPIFieldOverride[] = [];
export const demoZoneOverrides: DPIZoneOverride[] = [];
