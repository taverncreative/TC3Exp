/**
 * Concertina invitation seed data for local development.
 *
 * Mirrors 025_concertina_product.sql. Uses the same ID conventions
 * as the migration so either path produces identical data.
 *
 * Panel layout (148×420mm flat, portrait):
 *   Panel 1 (y:   0–105mm) — Cover: names, date, venue
 *   Panel 2 (y: 105–210mm) — Invitation wording
 *   Panel 3 (y: 210–315mm) — Timeline + guest info
 *   Panel 4 (y: 315–420mm) — RSVP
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

export const concertinaProductType: ProductType = {
  id: 'pt-concertina-invitation',
  name: 'Concertina Invitation',
  slug: 'concertina-invitation',
  description: 'Folded concertina invitation — 4 panels, 3 folds, 148×420mm flat',
  sort_order: 2,
  is_active: true,
  created_at: ts,
  updated_at: ts,
};

// =============================================================================
// PRODUCT TEMPLATE — 148×420mm, 3mm bleed, 300 DPI, portrait
// =============================================================================

export const concertinaProductTemplate: ProductTemplate = {
  id: 'tmpl-concertina-148x420',
  name: 'Concertina 148×420',
  slug: 'concertina-148x420',
  product_type_id: 'pt-concertina-invitation',
  width_mm: 148,
  height_mm: 420,
  bleed_mm: 3,
  dpi: 300,
  orientation: 'portrait',
  description: '4-panel concertina invitation, 148×420mm flat (4 × 148×105mm panels)',
  is_active: true,
  created_at: ts,
  updated_at: ts,
};

// =============================================================================
// TYPOGRAPHY PRESETS
// =============================================================================

export const concertinaTypographyPresets: TypographyPreset[] = [
  // Panel 1: Cover — display fonts (names + connector)
  { id: 'tp-cc-names-display', name: 'Concertina Names Display', font_family: 'Cormorant Garamond', font_weight: 600, font_style: 'normal', font_size_pt: 28, line_height_ratio: 1.2, letter_spacing_em: 0.04, text_transform: 'none', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },
  { id: 'tp-cc-connector', name: 'Concertina Connector', font_family: 'Cormorant Garamond', font_weight: 400, font_style: 'italic', font_size_pt: 16, line_height_ratio: 1.2, letter_spacing_em: 0, text_transform: 'none', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },
  // Panel 1: Cover — body text (Montserrat 7.5pt unified)
  { id: 'tp-cc-date', name: 'Concertina Date', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7.5, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },
  { id: 'tp-cc-venue', name: 'Concertina Venue', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7.5, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },

  // Panel 2: Invitation wording — Montserrat 7.5pt unified
  { id: 'tp-cc-wording-heading', name: 'Concertina Wording Heading', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7.5, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },
  { id: 'tp-cc-wording-body', name: 'Concertina Wording Body', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7.5, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },

  // Panel 3: Timeline + guest info — Montserrat 7.5pt unified
  { id: 'tp-cc-timeline-title', name: 'Concertina Timeline Title', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7.5, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },
  { id: 'tp-cc-timeline-time', name: 'Concertina Timeline Time', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7.5, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },
  { id: 'tp-cc-guest-info-heading', name: 'Concertina Guest Info Heading', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7.5, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },
  { id: 'tp-cc-guest-info-body', name: 'Concertina Guest Info Body', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7.5, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#1a1a1a', created_at: ts, updated_at: ts },

  // Panel 4: RSVP
  { id: 'tp-cc-rsvp-heading', name: 'Concertina RSVP Heading', font_family: 'Cormorant Garamond', font_weight: 400, font_style: 'italic', font_size_pt: 18, line_height_ratio: 1.3, letter_spacing_em: 0, text_transform: 'none', text_align: 'center', color_hex: '#000000', created_at: ts, updated_at: ts },
  { id: 'tp-cc-rsvp-body', name: 'Concertina RSVP Body', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7.5, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#000000', created_at: ts, updated_at: ts },
  { id: 'tp-cc-rsvp-tick', name: 'Concertina RSVP Tick Label', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7.5, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'left', color_hex: '#000000', created_at: ts, updated_at: ts },
  { id: 'tp-cc-rsvp-return-addr', name: 'Concertina Return Address', font_family: 'Montserrat', font_weight: 400, font_style: 'normal', font_size_pt: 7.5, line_height_ratio: 1.89, letter_spacing_em: 0.1, text_transform: 'uppercase', text_align: 'center', color_hex: '#000000', created_at: ts, updated_at: ts },
];

// =============================================================================
// LAYOUT TEMPLATE
// =============================================================================

export const concertinaLayoutTemplate: LayoutTemplate = {
  id: 'lt-concertina-classic',
  product_template_id: 'tmpl-concertina-148x420',
  name: 'Classic Concertina Layout',
  slug: 'classic-concertina',
  description: 'Standard 4-panel concertina: Cover → Invitation → Timeline/Info → RSVP',
  current_version: 1,
  is_active: true,
  created_at: ts,
  updated_at: ts,
};

// =============================================================================
// LAYOUT TEMPLATE FIELDS
// =============================================================================

export const concertinaLayoutTemplateFields: LayoutTemplateField[] = [
  // Panel 1: Cover (y: 0–105mm)
  {
    id: 'fld-cc-couple-names', layout_template_id: 'lt-concertina-classic',
    field_key: 'couple_names', label: 'Names', side: 'front', section: 'panel_1',
    field_type: 'paired_names', placeholder: null, default_value: null,
    max_characters: 30, max_lines: null, is_required: true, sort_order: 1,
    typography_preset_id: 'tp-cc-names-display', y_position_mm: 30, x_center_mm: null,
    width_pct: 85, is_accent_colored: true, connector_is_accent_colored: false,
    min_font_size_pt: 18, max_font_size_pt: null, names_connector: '&',
    connector_preset_id: 'tp-cc-connector', names_on_one_line: false,
    names_line_spacing_mm: -4, display_format: null, stroke_weight_px: null,
    is_hidden: false, created_at: ts, updated_at: ts,
  },
  {
    id: 'fld-cc-event-date', layout_template_id: 'lt-concertina-classic',
    field_key: 'event_date', label: 'Date · Location', side: 'front', section: 'panel_1',
    field_type: 'date', placeholder: null, default_value: null,
    max_characters: null, max_lines: null, is_required: true, sort_order: 2,
    typography_preset_id: 'tp-cc-date', y_position_mm: 68, x_center_mm: null,
    width_pct: 80, is_accent_colored: false, connector_is_accent_colored: false,
    min_font_size_pt: 7, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: 'DD.MM.YY', stroke_weight_px: 0.2,
    is_hidden: false, created_at: ts, updated_at: ts,
  },
  {
    id: 'fld-cc-venue-name', layout_template_id: 'lt-concertina-classic',
    field_key: 'venue_name', label: 'Location', side: 'front', section: 'panel_1',
    field_type: 'text', placeholder: 'Kent, UK', default_value: null,
    max_characters: 50, max_lines: null, is_required: true, sort_order: 3,
    typography_preset_id: 'tp-cc-venue', y_position_mm: 80, x_center_mm: null,
    width_pct: 80, is_accent_colored: false, connector_is_accent_colored: false,
    min_font_size_pt: 6, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: null, stroke_weight_px: 0.2,
    is_hidden: true, created_at: ts, updated_at: ts,
  },
  {
    id: 'fld-cc-venue-address', layout_template_id: 'lt-concertina-classic',
    field_key: 'venue_address', label: 'Venue Address', side: 'front', section: 'panel_1',
    field_type: 'textarea', placeholder: 'Venue address', default_value: null,
    max_characters: 100, max_lines: 2, is_required: false, sort_order: 4,
    typography_preset_id: 'tp-cc-venue', y_position_mm: 88, x_center_mm: null,
    width_pct: 75, is_accent_colored: false, connector_is_accent_colored: false,
    min_font_size_pt: 6, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: null, stroke_weight_px: 0.2,
    is_hidden: true, created_at: ts, updated_at: ts,
  },

  // Panel 2: Invitation Wording (y: 105–210mm)
  {
    id: 'fld-cc-wording-heading', layout_template_id: 'lt-concertina-classic',
    field_key: 'wording_heading', label: 'Invitation Heading', side: 'front', section: 'panel_2',
    field_type: 'text', placeholder: 'Together with their families', default_value: null,
    max_characters: 80, max_lines: null, is_required: false, sort_order: 10,
    typography_preset_id: 'tp-cc-wording-heading', y_position_mm: 125, x_center_mm: null,
    width_pct: 80, is_accent_colored: false, connector_is_accent_colored: false,
    min_font_size_pt: 6, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: null, stroke_weight_px: 0.2,
    is_hidden: false, created_at: ts, updated_at: ts,
  },
  {
    id: 'fld-cc-wording-body', layout_template_id: 'lt-concertina-classic',
    field_key: 'wording_body', label: 'Invitation Wording', side: 'front', section: 'panel_2',
    field_type: 'textarea', placeholder: 'Request the pleasure of your company...', default_value: null,
    max_characters: 400, max_lines: 8, is_required: true, sort_order: 11,
    typography_preset_id: 'tp-cc-wording-body', y_position_mm: 145, x_center_mm: null,
    width_pct: 75, is_accent_colored: false, connector_is_accent_colored: false,
    min_font_size_pt: 6, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: null, stroke_weight_px: 0.2,
    is_hidden: false, created_at: ts, updated_at: ts,
  },

  // Panel 3: Guest Info (y: 210–315mm) — timeline events are code-computed
  {
    id: 'fld-cc-guest-heading', layout_template_id: 'lt-concertina-classic',
    field_key: 'guest_info_heading', label: 'Guest Information Heading', side: 'front', section: 'panel_3',
    field_type: 'text', placeholder: 'Guest Information', default_value: null,
    max_characters: 40, max_lines: null, is_required: false, sort_order: 20,
    typography_preset_id: 'tp-cc-guest-info-heading', y_position_mm: 248, x_center_mm: null,
    width_pct: 80, is_accent_colored: true, connector_is_accent_colored: false,
    min_font_size_pt: 6, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: null, stroke_weight_px: 0.2,
    is_hidden: false, created_at: ts, updated_at: ts,
  },
  {
    id: 'fld-cc-guest-col1', layout_template_id: 'lt-concertina-classic',
    field_key: 'guest_info_col1', label: 'Guest Info (Left)', side: 'front', section: 'panel_3',
    field_type: 'textarea', placeholder: 'Dietary requirements...', default_value: null,
    max_characters: 200, max_lines: 4, is_required: false, sort_order: 21,
    typography_preset_id: 'tp-cc-guest-info-body', y_position_mm: 256, x_center_mm: 42,
    width_pct: 42, is_accent_colored: false, connector_is_accent_colored: false,
    min_font_size_pt: 7, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: null, stroke_weight_px: 0.2,
    is_hidden: false, created_at: ts, updated_at: ts,
  },
  {
    id: 'fld-cc-guest-col2', layout_template_id: 'lt-concertina-classic',
    field_key: 'guest_info_col2', label: 'Guest Info (Right)', side: 'front', section: 'panel_3',
    field_type: 'textarea', placeholder: 'Transport & parking...', default_value: null,
    max_characters: 200, max_lines: 4, is_required: false, sort_order: 22,
    typography_preset_id: 'tp-cc-guest-info-body', y_position_mm: 256, x_center_mm: 106,
    width_pct: 42, is_accent_colored: false, connector_is_accent_colored: false,
    min_font_size_pt: 7, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: null, stroke_weight_px: 0.2,
    is_hidden: false, created_at: ts, updated_at: ts,
  },

  // Panel 4: RSVP (y: 315–420mm) — RSVP content is code-computed
  {
    id: 'fld-cc-rsvp-heading', layout_template_id: 'lt-concertina-classic',
    field_key: 'rsvp_heading', label: 'RSVP Heading', side: 'front', section: 'panel_4',
    field_type: 'text', placeholder: 'RSVP', default_value: null,
    max_characters: 30, max_lines: null, is_required: false, sort_order: 30,
    typography_preset_id: 'tp-cc-rsvp-heading', y_position_mm: 330, x_center_mm: null,
    width_pct: 80, is_accent_colored: true, connector_is_accent_colored: false,
    min_font_size_pt: 9, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: null, stroke_weight_px: 0.2,
    is_hidden: false, created_at: ts, updated_at: ts,
  },
  {
    id: 'fld-cc-rsvp-date', layout_template_id: 'lt-concertina-classic',
    field_key: 'rsvp_date', label: 'RSVP Body Text', side: 'front', section: 'panel_4',
    field_type: 'textarea', placeholder: 'Please respond by 1st May 2027', default_value: null,
    max_characters: 200, max_lines: 3, is_required: false, sort_order: 31,
    typography_preset_id: 'tp-cc-rsvp-body', y_position_mm: 345, x_center_mm: null,
    width_pct: 75, is_accent_colored: false, connector_is_accent_colored: false,
    min_font_size_pt: 6, max_font_size_pt: null, names_connector: null,
    connector_preset_id: null, names_on_one_line: false, names_line_spacing_mm: null,
    display_format: null, stroke_weight_px: 0.2,
    is_hidden: false, created_at: ts, updated_at: ts,
  },
];

// =============================================================================
// LAYOUT TEMPLATE ZONES
// =============================================================================

export const concertinaLayoutTemplateZones: LayoutTemplateZone[] = [
  { id: 'zone-cc-p1-safe', layout_template_id: 'lt-concertina-classic', zone_type: 'safe', name: 'Panel 1 Safe Zone', side: 'front', top_mm: 5, left_mm: 10, width_mm: 128, height_mm: 95, notes: 'Cover panel content area — 5mm from folds', created_at: ts, updated_at: ts },
  { id: 'zone-cc-p2-safe', layout_template_id: 'lt-concertina-classic', zone_type: 'safe', name: 'Panel 2 Safe Zone', side: 'front', top_mm: 110, left_mm: 10, width_mm: 128, height_mm: 95, notes: 'Invitation wording area — 5mm from folds', created_at: ts, updated_at: ts },
  { id: 'zone-cc-p3-safe', layout_template_id: 'lt-concertina-classic', zone_type: 'safe', name: 'Panel 3 Safe Zone', side: 'front', top_mm: 215, left_mm: 10, width_mm: 128, height_mm: 95, notes: 'Timeline + guest info area — 5mm from folds', created_at: ts, updated_at: ts },
  { id: 'zone-cc-p4-safe', layout_template_id: 'lt-concertina-classic', zone_type: 'safe', name: 'Panel 4 Safe Zone', side: 'front', top_mm: 320, left_mm: 10, width_mm: 128, height_mm: 95, notes: 'RSVP area — 5mm from folds', created_at: ts, updated_at: ts },
];

// =============================================================================
// ACCENT RULES
// =============================================================================

export const concertinaAccentRules: LayoutTemplateAccentRule[] = [
  { id: 'ar-cc-names', layout_template_id: 'lt-concertina-classic', target_type: 'field_text', target_ref: 'couple_names', opacity: 1.0, blend_mode: 'normal', description: 'Couple names use accent colour', created_at: ts, updated_at: ts },
  { id: 'ar-cc-guest-heading', layout_template_id: 'lt-concertina-classic', target_type: 'field_text', target_ref: 'guest_info_heading', opacity: 1.0, blend_mode: 'normal', description: 'Guest info heading uses accent colour', created_at: ts, updated_at: ts },
  { id: 'ar-cc-rsvp-heading', layout_template_id: 'lt-concertina-classic', target_type: 'field_text', target_ref: 'rsvp_heading', opacity: 1.0, blend_mode: 'normal', description: 'RSVP heading uses accent colour', created_at: ts, updated_at: ts },
  { id: 'ar-cc-background', layout_template_id: 'lt-concertina-classic', target_type: 'asset_region', target_ref: 'background', opacity: 0.0, blend_mode: 'normal', description: 'Background artwork (no tint by default)', created_at: ts, updated_at: ts },
  { id: 'ar-cc-panel-deco', layout_template_id: 'lt-concertina-classic', target_type: 'asset_region', target_ref: 'panel_1_decoration', opacity: 0.3, blend_mode: 'multiply', description: 'Panel 1 decoration tinted with accent', created_at: ts, updated_at: ts },
];

// =============================================================================
// ASSET SLOTS
// =============================================================================

export const concertinaAssetSlots: LayoutTemplateAssetSlot[] = [
  // Full-artboard background
  { id: 'slot-cc-background', layout_template_id: 'lt-concertina-classic', slot_key: 'background', label: 'Background', side: 'front', z_index: -10, x_mm: 0, y_mm: 0, width_mm: 148, height_mm: 420, opacity: 1.0, is_required: true, is_accent_tintable: false, sort_order: 1, created_at: ts, updated_at: ts },

  // Panel 1 decorations
  { id: 'slot-cc-p1-deco-top', layout_template_id: 'lt-concertina-classic', slot_key: 'panel_1_decoration', label: 'Panel 1 Top Decoration', side: 'front', z_index: -5, x_mm: 0, y_mm: 0, width_mm: 148, height_mm: 25, opacity: 1.0, is_required: false, is_accent_tintable: true, sort_order: 2, created_at: ts, updated_at: ts },
  { id: 'slot-cc-p1-deco-bottom', layout_template_id: 'lt-concertina-classic', slot_key: 'panel_1_decoration_bottom', label: 'Panel 1 Bottom Decoration', side: 'front', z_index: -5, x_mm: 0, y_mm: 85, width_mm: 148, height_mm: 20, opacity: 0.8, is_required: false, is_accent_tintable: true, sort_order: 3, created_at: ts, updated_at: ts },

  // Panel 2-3 decorations
  { id: 'slot-cc-p2-deco', layout_template_id: 'lt-concertina-classic', slot_key: 'panel_2_decoration', label: 'Panel 2 Decoration', side: 'front', z_index: -5, x_mm: 0, y_mm: 105, width_mm: 148, height_mm: 15, opacity: 0.6, is_required: false, is_accent_tintable: true, sort_order: 4, created_at: ts, updated_at: ts },
  { id: 'slot-cc-p3-deco', layout_template_id: 'lt-concertina-classic', slot_key: 'panel_3_decoration', label: 'Panel 3 Decoration', side: 'front', z_index: -5, x_mm: 0, y_mm: 210, width_mm: 148, height_mm: 10, opacity: 0.5, is_required: false, is_accent_tintable: true, sort_order: 5, created_at: ts, updated_at: ts },

  // Panel 4 stamp marker
  { id: 'slot-cc-p4-stamp', layout_template_id: 'lt-concertina-classic', slot_key: 'panel_4_stamp_marker', label: 'Stamp Marker', side: 'front', z_index: 10, x_mm: 115, y_mm: 330, width_mm: 25, height_mm: 25, opacity: 0.3, is_required: false, is_accent_tintable: false, sort_order: 6, created_at: ts, updated_at: ts },
];

// =============================================================================
// PRICING
// =============================================================================

export const concertinaPricingTemplate: PricingTemplate = {
  id: 'price-concertina',
  name: 'Standard Concertina Pricing',
  description: 'Quantity pricing for concertina invitations',
  currency: 'GBP',
  is_active: true,
  created_at: ts,
  updated_at: ts,
};

export const concertinaPricingTiers: PricingTier[] = [
  { id: 'tier-cc-1', pricing_template_id: 'price-concertina', min_quantity: 1, max_quantity: 24, unit_price_pence: 450, sort_order: 1, created_at: ts },
  { id: 'tier-cc-2', pricing_template_id: 'price-concertina', min_quantity: 25, max_quantity: 49, unit_price_pence: 395, sort_order: 2, created_at: ts },
  { id: 'tier-cc-3', pricing_template_id: 'price-concertina', min_quantity: 50, max_quantity: 74, unit_price_pence: 350, sort_order: 3, created_at: ts },
  { id: 'tier-cc-4', pricing_template_id: 'price-concertina', min_quantity: 75, max_quantity: 99, unit_price_pence: 320, sort_order: 4, created_at: ts },
  { id: 'tier-cc-5', pricing_template_id: 'price-concertina', min_quantity: 100, max_quantity: null, unit_price_pence: 295, sort_order: 5, created_at: ts },
];

// =============================================================================
// DESIGN PRODUCT INSTANCE (placeholder — no real artwork yet)
// =============================================================================

export const concertinaDPI: DesignProductInstance = {
  id: 'dpi-cc-botanical-concertina',
  product_type_id: 'pt-concertina-invitation',
  product_template_id: 'tmpl-concertina-148x420',
  layout_template_id: 'lt-concertina-classic',
  design_suite_id: 'ds-botanical-garden',
  pricing_template_id: 'price-concertina',
  layout_template_version: 1,
  name: 'Botanical Garden Concertina',
  slug: 'botanical-garden-concertina',
  sku: 'BG-CC-INV-001',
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

// Placeholder placed assets
export const concertinaPlacedAssets: DPIPlacedAsset[] = [
  { id: 'pa-cc-bg', dpi_id: 'dpi-cc-botanical-concertina', asset_slot_id: 'slot-cc-background', asset_url: 'demo:concertina-background', x_mm: null, y_mm: null, width_mm: null, height_mm: null, opacity: null, created_at: ts, updated_at: ts },
];

// No overrides — all inherited from layout template
export const concertinaFieldOverrides: DPIFieldOverride[] = [];
export const concertinaZoneOverrides: DPIZoneOverride[] = [];
