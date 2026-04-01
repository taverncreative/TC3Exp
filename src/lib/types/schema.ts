/**
 * TC3 Wedding Stationery Platform — TypeScript Schema Types
 *
 * Types match the Supabase/Postgres schema exactly.
 * JSONB snapshot structures are defined separately below the table types.
 */

import type { FoldLineSpec } from './artboard';
export type { FoldLineSpec } from './artboard';
export type { DerivedPanel, ArtboardFieldPlacement } from './artboard';

// =============================================================================
// COMMON TYPES
// =============================================================================

export type Side = 'front' | 'back';
export type Orientation = 'portrait' | 'landscape' | 'square';
export type FontStyle = 'normal' | 'italic';
export type TextTransform = 'none' | 'uppercase' | 'lowercase' | 'capitalize';
export type TextAlign = 'left' | 'center' | 'right';
export type ZoneType = 'safe' | 'exclusion';
export type AccentTargetType = 'field_text' | 'asset_region' | 'border' | 'background_shape';
export type BlendMode = 'normal' | 'multiply' | 'overlay';
export type FieldType = 'text' | 'textarea' | 'paired_names' | 'date' | 'time' | 'static_copy';
export type CustomFieldType = 'short_text' | 'long_text' | 'repeater' | 'names' | 'date' | 'timeline';
export type DPIStatus = 'draft' | 'review' | 'published' | 'archived';
export type OrderStatus = 'draft' | 'pending_approval' | 'approved' | 'in_production' | 'shipped' | 'delivered' | 'cancelled';
export type ApprovalStatus = 'pending' | 'approved' | 'revision_requested' | 'resubmitted';
export type ColourRole = 'primary' | 'secondary' | 'tertiary' | 'accent' | 'neutral';

// =============================================================================
// TABLE ROW TYPES
// =============================================================================

export interface ProductType {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductTemplate {
  id: string;
  name: string;
  slug: string;
  product_type_id: string;
  width_mm: number;
  height_mm: number;
  bleed_mm: number;
  dpi: number;
  orientation: Orientation;
  description: string | null;
  is_active: boolean;
  fold_lines?: FoldLineSpec[] | null;
  two_sided?: boolean;
  created_at: string;
  updated_at: string;
}


export interface TypographyPreset {
  id: string;
  name: string;
  font_family: string;
  font_weight: number;
  font_style: FontStyle;
  font_size_pt: number;
  line_height_ratio: number;
  letter_spacing_em: number;
  text_transform: TextTransform;
  text_align: TextAlign;
  color_hex: string;
  created_at: string;
  updated_at: string;
}

export interface LayoutTemplate {
  id: string;
  product_template_id: string;
  name: string;
  slug: string;
  description: string | null;
  current_version: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface LayoutTemplateVersion {
  id: string;
  layout_template_id: string;
  version_number: number;
  snapshot_data: LayoutTemplateSnapshotData;
  change_notes: string | null;
  created_by: string | null;
  created_at: string;
}

export interface LayoutTemplateField {
  id: string;
  layout_template_id: string;
  field_key: string;
  label: string;
  side: Side;
  section: string;
  field_type: FieldType;
  placeholder: string | null;
  default_value: string | null;
  max_characters: number | null;
  max_lines: number | null;
  is_required: boolean;
  sort_order: number;
  typography_preset_id: string;
  y_position_mm: number;
  x_center_mm: number | null;
  width_pct: number;
  is_accent_colored: boolean;
  connector_is_accent_colored: boolean;
  // Auto-fit bounds
  min_font_size_pt: number | null;
  max_font_size_pt: number | null;
  // paired_names config
  names_connector: string | null;
  connector_preset_id: string | null;
  names_line_spacing_mm: number | null;
  names_on_one_line: boolean;
  stroke_weight_px: number | null;
  // date/time config
  display_format: string | null;
  // visibility
  is_hidden: boolean;
  // artboard creator panel assignment (null/undefined for legacy product types)
  panel_key?: string | null;
  created_at: string;
  updated_at: string;
}

export interface LayoutTemplateZone {
  id: string;
  layout_template_id: string;
  zone_type: ZoneType;
  name: string;
  side: Side;
  top_mm: number;
  left_mm: number;
  width_mm: number;
  height_mm: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface LayoutTemplateAccentRule {
  id: string;
  layout_template_id: string;
  target_type: AccentTargetType;
  target_ref: string;
  opacity: number;
  blend_mode: BlendMode;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface LayoutTemplateAssetSlot {
  id: string;
  layout_template_id: string;
  slot_key: string;
  label: string;
  side: Side;
  z_index: number;
  x_mm: number;
  y_mm: number;
  width_mm: number;
  height_mm: number;
  opacity: number;
  is_required: boolean;
  is_accent_tintable: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface DesignSuite {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  style_tags: string[];
  preview_image_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DesignSuiteColour {
  id: string;
  design_suite_id: string;
  role: ColourRole;
  hex_value: string;
  name: string | null;
  sort_order: number;
  created_at: string;
}

export interface GlobalColourSwatch {
  id: string;
  name: string;
  hex_value: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PricingTemplate {
  id: string;
  name: string;
  description: string | null;
  currency: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PricingTier {
  id: string;
  pricing_template_id: string;
  min_quantity: number;
  max_quantity: number | null;
  unit_price_pence: number;
  sort_order: number;
  created_at: string;
}

export interface DesignProductInstance {
  id: string;
  product_type_id: string;
  product_template_id: string;
  layout_template_id: string;
  design_suite_id: string;
  pricing_template_id: string;
  layout_template_version: number;
  name: string;
  slug: string;
  sku: string;
  default_accent_swatch_id: string | null;
  status: DPIStatus;
  published_at: string | null;
  preview_image_url: string | null;
  admin_notes: string | null;
  max_content_height_pct: number;
  max_content_width_pct: number;
  content_gap_mm: number;
  has_reverse_side: boolean;
  reverse_price_pence: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DesignUpload {
  id: string;
  name: string;
  image_url: string;
  slug: string | null;
  thumbnail_url: string | null;
  source_zip_name: string | null;
  status: 'draft' | 'assigned';
  created_at: string;
}

export interface DesignTemplate {
  id: string;
  name: string;
  slug: string;
  product_template_id: string;
  layout_template_id: string;
  default_pricing_template_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/** Repeater item for reverse-side content block */
export interface RepeaterItem {
  header: string;
  body: string;
}

/** Per-property typography overrides stored inline in repeater default_value JSON */
export interface RepeaterStyleOverrides {
  fontSizePt?: number;
  strokeWeightPx?: number;
  letterSpacingEm?: number;
  textTransform?: string;
  lineHeightRatio?: number;
  isAccentColored?: boolean;
}

/** Full repeater data stored as JSON in default_value */
export interface RepeaterData {
  items: RepeaterItem[];
  columns?: number;
  headerStyle?: RepeaterStyleOverrides;
  bodyStyle?: RepeaterStyleOverrides;
}

export interface DPICustomField {
  id: string;
  dpi_id: string;
  field_key: string;
  field_type: CustomFieldType;
  label: string;
  placeholder: string | null;
  default_value: string | null;  // JSON for repeater: RepeaterItem[], JSON for names: PairedNamesValue
  sort_order: number;
  section: string;
  typography_preset_id: string | null;
  max_font_size_pt: number | null;
  width_pct: number;
  is_accent_colored: boolean;
  repeater_header_preset_id: string | null;
  repeater_body_preset_id: string | null;
  repeater_columns: number;  // 1 or 2 — column layout for repeater items
  // Names-specific fields
  connector_preset_id: string | null;
  names_connector: string | null;
  names_on_one_line: boolean;
  names_line_spacing_mm: number | null;
  connector_is_accent_colored: boolean;
  // Additional styling
  stroke_weight_px: number;
  letter_spacing_em: number | null;
  text_transform: string | null;
  // Date-specific
  display_format: string | null;
  created_at: string;
  updated_at: string;
}

export interface DPIFieldOverride {
  id: string;
  dpi_id: string;
  layout_field_id: string;
  // All nullable: null = inherit from base field
  label: string | null;
  y_position_mm: number | null;
  x_center_mm: number | null;
  width_pct: number | null;
  typography_preset_id: string | null;
  max_characters: number | null;
  max_lines: number | null;
  is_accent_colored: boolean | null;
  connector_is_accent_colored: boolean | null;
  min_font_size_pt: number | null;
  max_font_size_pt: number | null;
  placeholder: string | null;
  default_value: string | null;
  names_connector: string | null;
  connector_preset_id: string | null;
  names_line_spacing_mm: number | null;
  names_on_one_line: boolean | null;
  stroke_weight_px: number | null;
  display_format: string | null;
  is_hidden: boolean | null;
  is_removed: boolean | null;
  letter_spacing_em: number | null;
  text_transform: string | null;
  connector_font_size_pt: number | null;
  created_at: string;
  updated_at: string;
}

export interface DPIZoneOverride {
  id: string;
  dpi_id: string;
  layout_zone_id: string;
  // All nullable: null = inherit from base zone
  top_mm: number | null;
  left_mm: number | null;
  width_mm: number | null;
  height_mm: number | null;
  created_at: string;
  updated_at: string;
}

export interface DPIPlacedAsset {
  id: string;
  dpi_id: string;
  asset_slot_id: string;
  asset_url: string;
  // Position overrides (null = inherit from slot)
  x_mm: number | null;
  y_mm: number | null;
  width_mm: number | null;
  height_mm: number | null;
  opacity: number | null;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  created_at: string;
  updated_at: string;
}

export interface Order {
  id: string;
  customer_id: string;
  order_number: string;
  status: OrderStatus;
  total_pence: number;
  currency: string;
  stripe_session_id: string | null;
  stripe_payment_intent: string | null;
  shipping_name: string | null;
  shipping_address_line1: string | null;
  shipping_address_line2: string | null;
  shipping_city: string | null;
  shipping_postcode: string | null;
  shipping_country: string;
  print_cutoff_at: string | null;
  approved_at: string | null;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  dpi_id: string;
  quantity: number;
  unit_price_pence: number;
  line_total_pence: number;
  accent_swatch_id: string | null;
  personalisation_data: CustomerFieldValues;
  approval_status: ApprovalStatus;
  approved_at: string | null;
  pdf_url: string | null;
  pdf_generated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PersonalisationSnapshot {
  id: string;
  order_item_id: string;
  layout_template_version: number;
  customer_field_values: CustomerFieldValues;
  effective_field_definitions: EffectiveFieldDefinition[];
  effective_zones: EffectiveZone[];
  effective_asset_placements: EffectiveAssetPlacement[];
  accent_rules: EffectiveAccentRule[];
  accent_colour_hex: string | null;
  product_template_spec: ProductTemplateSpec;
  typography_presets_used: Record<string, TypographyPresetSnapshot>;
  resolved_layout: ResolvedLayout;
  pricing_snapshot: PricingSnapshot;
  created_at: string;
}

// =============================================================================
// INSERT TYPES (omit generated columns)
// =============================================================================

export type ProductTypeInsert = Omit<ProductType, 'id' | 'created_at' | 'updated_at'>;
export type ProductTemplateInsert = Omit<ProductTemplate, 'id' | 'created_at' | 'updated_at'>;
export type TypographyPresetInsert = Omit<TypographyPreset, 'id' | 'created_at' | 'updated_at'>;
export type LayoutTemplateInsert = Omit<LayoutTemplate, 'id' | 'created_at' | 'updated_at'>;
export type LayoutTemplateFieldInsert = Omit<LayoutTemplateField, 'id' | 'created_at' | 'updated_at'>;
export type LayoutTemplateZoneInsert = Omit<LayoutTemplateZone, 'id' | 'created_at' | 'updated_at'>;
export type LayoutTemplateAccentRuleInsert = Omit<LayoutTemplateAccentRule, 'id' | 'created_at' | 'updated_at'>;
export type LayoutTemplateAssetSlotInsert = Omit<LayoutTemplateAssetSlot, 'id' | 'created_at' | 'updated_at'>;
export type DesignSuiteInsert = Omit<DesignSuite, 'id' | 'created_at' | 'updated_at'>;
export type DesignProductInstanceInsert = Omit<DesignProductInstance, 'id' | 'created_at' | 'updated_at'>;
export type DPIFieldOverrideInsert = Omit<DPIFieldOverride, 'id' | 'created_at' | 'updated_at'>;
export type DPIPlacedAssetInsert = Omit<DPIPlacedAsset, 'id' | 'created_at' | 'updated_at'>;

// =============================================================================
// JSONB STRUCTURES — Layout Template Version Snapshot
// =============================================================================

export interface LayoutTemplateSnapshotData {
  fields: LayoutTemplateField[];
  zones: LayoutTemplateZone[];
  accent_rules: LayoutTemplateAccentRule[];
  asset_slots: LayoutTemplateAssetSlot[];
  typography_presets: Record<string, TypographyPresetSnapshot>;
}

export interface TypographyPresetSnapshot {
  id: string;
  name: string;
  font_family: string;
  font_weight: number;
  font_style: FontStyle;
  font_size_pt: number;
  line_height_ratio: number;
  letter_spacing_em: number;
  text_transform: TextTransform;
  text_align: TextAlign;
  color_hex: string;
}

// =============================================================================
// JSONB STRUCTURES — Personalisation Snapshot
// =============================================================================

/** Layer 1: What the customer typed */
export type CustomerFieldValues = Record<string, string | PairedNamesValue>;

export interface PairedNamesValue {
  name1: string;
  name2: string;
  connector: string;
  /** Customer toggle: force each name onto two lines */
  names_on_two_lines?: boolean;
}

/** Layer 2: Effective template state (merged base + overrides) */
export interface EffectiveFieldDefinition {
  field_key: string;
  label: string;
  side: Side;
  section: string;
  field_type: FieldType;
  placeholder: string | null;
  default_value: string | null;
  max_characters: number | null;
  max_lines: number | null;
  is_required: boolean;
  sort_order: number;
  // Typography inlined (not a preset ID)
  typography: TypographyPresetSnapshot;
  // Positioning
  y_position_mm: number;
  x_center_mm: number | null;
  width_pct: number;
  is_accent_colored: boolean;
  connector_is_accent_colored: boolean;
  // Auto-fit bounds
  min_font_size_pt: number | null;
  max_font_size_pt: number | null;
  // paired_names config
  names_connector: string | null;
  connector_typography: TypographyPresetSnapshot | null;
  connector_font_size_pt: number | null;
  names_line_spacing_mm: number | null;
  names_on_one_line: boolean;
  stroke_weight_px: number;
  // date/time config
  display_format: string | null;
  // per-design visibility
  is_hidden: boolean;
  is_removed: boolean;
  // artboard creator panel assignment
  panel_key?: string | null;
}

export interface EffectiveZone {
  zone_type: ZoneType;
  name: string;
  side: Side;
  top_mm: number;
  left_mm: number;
  width_mm: number;
  height_mm: number;
}

export interface EffectiveAssetPlacement {
  slot_key: string;
  side: Side;
  asset_url: string;
  z_index: number;
  x_mm: number;
  y_mm: number;
  width_mm: number;
  height_mm: number;
  opacity: number;
  is_accent_tintable: boolean;
}

export interface EffectiveAccentRule {
  target_type: AccentTargetType;
  target_ref: string;
  opacity: number;
  blend_mode: BlendMode;
}

export interface ProductTemplateSpec {
  width_mm: number;
  height_mm: number;
  bleed_mm: number;
  dpi: number;
  orientation: Orientation;
  fold_lines?: FoldLineSpec[] | null;
  two_sided?: boolean;
}

export interface PricingSnapshot {
  pricing_template_name: string;
  currency: string;
  quantity: number;
  unit_price_pence: number;
  line_total_pence: number;
}

/** Layer 3: Resolved layout output (final computed rendering state) */
export interface ResolvedLayout {
  front: ResolvedSide;
  back?: ResolvedSide;
  /** Set when the layout engine auto-switched a 1-column repeater to 2 columns due to overflow */
  autoTwoColumn?: boolean;
}

export interface ResolvedTimelineItem {
  index: number;
  label: string;
  time: string;
  icon: string;           // URL from Supabase, or icon key for fallback
  centerXMm: number;
  /** Whether this label wraps to 2 lines */
  wrapped: boolean;
}

export interface ResolvedTimelineBlock {
  items: ResolvedTimelineItem[];
  // Geometry (all in mm, absolute Y positions)
  iconYMm: number;
  iconSizeMm: number;
  lineYMm: number;
  lineLeftMm: number;
  lineRightMm: number;
  dotRadiusMm: number;
  labelYMm: number;
  timeYMm: number;
  cellWidthMm: number;
  /** Number of label lines (1 or 2) — affects vertical spacing */
  labelLineCount: number;
  // Typography
  labelFontSizePt: number;
  timeFontSizePt: number;
  labelTrackingEm: number;
  labelFontFamily: string;
  labelFontWeight: number;
  timeFontFamily: string;
  timeFontWeight: number;
  // Styling
  accentHex: string;
  textColorHex: string;
  lineColorHex: string;
  // Divider
  dividerYMm: number;
  dividerWidthMm: number;
  dividerXMm: number;
  dividerOpacity: number;
  /** Total height of the timeline block in mm (icon top to time bottom, no divider) */
  contentHeightMm: number;
  /** Total height including divider */
  totalHeightMm: number;
  // State
  scaled: boolean;
  visible: boolean;
}

/** Vertical timeline item (gatefold right panel — stacked top-to-bottom) */
export interface ResolvedVerticalTimelineItem {
  index: number;
  label: string;
  time: string;
  icon: string;
  centerYMm: number;       // Y centre of this event's icon
  centerXMm: number;       // X centre within the panel
}

/** Vertical timeline block geometry (gatefold) */
export interface ResolvedVerticalTimelineBlock {
  items: ResolvedVerticalTimelineItem[];
  // Geometry (mm, absolute positions on the full artboard)
  iconSizeMm: number;
  iconXMm: number;          // X centre of all icons (aligned vertically)
  lineXMm: number;          // X of the vertical connecting line
  lineTopMm: number;        // Y start of connecting line
  lineBottomMm: number;     // Y end of connecting line
  labelXMm: number;         // X start of label text (to the right of icons)
  labelWidthMm: number;     // Available width for label text
  // Typography
  labelFontSizePt: number;
  timeFontSizePt: number;
  labelTrackingEm: number;
  labelFontFamily: string;
  labelFontWeight: number;
  timeFontFamily: string;
  timeFontWeight: number;
  // Styling
  accentHex: string;
  textColorHex: string;
  lineColorHex: string;
  // State
  scaled: boolean;
  visible: boolean;
}

export interface ResolvedSide {
  fields: ResolvedField[];
  assets: ResolvedAsset[];
  timelineBlock?: ResolvedTimelineBlock;
  verticalTimelineBlock?: ResolvedVerticalTimelineBlock;
}

export interface ResolvedField {
  field_key: string;
  field_type: FieldType;
  raw_value: string | PairedNamesValue;
  rendered_text: string;
  resolved_font_family: string;
  resolved_font_size_pt: number;
  resolved_font_weight: number;
  resolved_font_style: FontStyle;
  resolved_letter_spacing_em: number;
  resolved_line_height_ratio: number;
  resolved_text_transform: TextTransform;
  resolved_text_align: TextAlign;
  resolved_color_hex: string;
  resolved_x_mm: number;
  resolved_y_mm: number;
  resolved_width_mm: number;
  resolved_lines: string[];
  auto_fit_applied: boolean;
  auto_fit_scale: number;
  resolved_stroke_weight_px: number;
  // Connector typography (paired_names fields only)
  connector_font_family?: string;
  connector_font_size_pt?: number;
  connector_font_weight?: number;
  connector_font_style?: FontStyle;
  connector_letter_spacing_em?: number;
  connector_text_transform?: TextTransform;
  connector_color_hex?: string;
  connector_is_accent_colored?: boolean;
  names_line_spacing_mm?: number;
  names_on_one_line?: boolean;
  /** Customer-set: force each name onto two lines */
  names_on_two_lines?: boolean;
}

export interface ResolvedAsset {
  slot_key: string;
  asset_url: string;
  resolved_x_mm: number;
  resolved_y_mm: number;
  resolved_width_mm: number;
  resolved_height_mm: number;
  resolved_opacity: number;
  resolved_z_index: number;
  accent_tint_hex: string | null;
}

// =============================================================================
// MERGE RESULT TYPES
// Used by the merge-overrides engine.
// =============================================================================

/**
 * The complete effective template state for a DPI,
 * ready to be passed to the layout engine or frozen into a snapshot.
 */
export interface EffectiveTemplateState {
  product_template: ProductTemplateSpec;
  fields: EffectiveFieldDefinition[];
  zones: EffectiveZone[];
  assets: EffectiveAssetPlacement[];
  accent_rules: EffectiveAccentRule[];
  default_accent_hex: string | null;
  typography_presets: Record<string, TypographyPresetSnapshot>;
}

// =============================================================================
// FIELD BANK
// =============================================================================

export interface FieldTemplateConfig {
  label: string;
  placeholder: string | null;
  default_value: string | null;
  section: string;
  width_pct: number;
  is_accent_colored: boolean;
  typography_preset_id: string | null;
  max_font_size_pt: number | null;
  stroke_weight_px: number;
  letter_spacing_em: number | null;
  text_transform: string | null;
  repeater_header_preset_id: string | null;
  repeater_body_preset_id: string | null;
  repeater_columns: number;
  connector_preset_id: string | null;
  names_connector: string | null;
  names_on_one_line: boolean;
  names_line_spacing_mm: number | null;
  connector_is_accent_colored: boolean;
}

export interface FieldTemplate {
  id: string;
  name: string;
  field_type: CustomFieldType;
  tags: string[];
  config: FieldTemplateConfig;
  source_dpi_id: string | null;
  source_field_key: string | null;
  created_at: string;
  updated_at: string;
}
