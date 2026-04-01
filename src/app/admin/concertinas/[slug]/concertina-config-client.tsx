'use client';

import { useState, useMemo, useTransition, useCallback, useRef, useEffect } from 'react';
import Link from 'next/link';
import type {
  DesignProductInstance,
  ProductTemplate,
  TypographyPreset,
  LayoutTemplateField,
  LayoutTemplateZone,
  LayoutTemplateAccentRule,
  LayoutTemplateAssetSlot,
  DPIPlacedAsset,
  DPIFieldOverride,
  DPIZoneOverride,
  GlobalColourSwatch,
  CustomerFieldValues,
  DPICustomField,
  CustomFieldType,
} from '@/lib/types/schema';
import { buildEffectiveTemplateState } from '@/lib/engine/merge-overrides';
import { resolveConcertinaLayout } from '@/lib/engine/resolve-concertina-layout';
import { ConcertinaPreview } from '@/components/concertina-preview';
import { PANELS } from '@/lib/engine/concertina-config';
import { useRouter } from 'next/navigation';
import { saveDesignConfig, addCustomField, updateCustomField, deleteCustomField, reorderCustomFields, type FieldOverrideUpdate } from '@/app/admin/designs/[slug]/actions';
import { duplicateDesign } from '@/app/admin/design-intake/actions';
import { createDesignTemplate } from '@/app/admin/design-templates/actions';
import { saveFieldToBank, insertFieldFromBank } from '@/app/admin/field-bank/actions';
import type { FieldTemplateConfig } from '@/lib/types/schema';
import { FieldBankPicker } from '@/components/field-bank-picker';

// =============================================================================
// TYPES
// =============================================================================

interface FieldEditState {
  layoutFieldId: string;
  fieldKey: string;
  fieldType: string;
  section: string;
  baseLabel: string;
  basePlaceholder: string | null;
  baseDefaultValue: string | null;
  label: string | null;
  placeholder: string | null;
  defaultValue: string | null;
  sortOrder: number;
  isRequired: boolean;
  baseYMm: number;
  baseWidthPct: number;
  yMm: number | null;
  widthPct: number | null;
  baseTypoPresetId: string;
  baseConnectorPresetId: string | null;
  baseFontSizePt: number | null;
  baseNamesSpacingMm: number | null;
  baseIsAccentColored: boolean;
  baseConnectorIsAccentColored: boolean;
  typoPresetId: string | null;
  connectorPresetId: string | null;
  fontSizePt: number | null;
  namesSpacingMm: number | null;
  isAccentColored: boolean | null;
  connectorIsAccentColored: boolean | null;
  strokeWeightPx: number | null;
  baseStrokeWeightPx: number;
  isHidden: boolean;
  baseIsHidden: boolean;
  isRemoved: boolean;
  namesOnOneLine: boolean;
  letterSpacingEm: number | null;
  baseLetterSpacingEm: number;
  textTransform: string | null;
  baseTextTransform: string;
  connectorFontSizePt: number | null;
  baseConnectorFontSizePt: number | null;
  // Repeater-specific
  repeaterHeaderPresetId: string | null;
  repeaterBodyPresetId: string | null;
  repeaterColumns: number;
  // Custom field identification
  isCustomField?: boolean;
  customFieldId?: string;
}

const PANEL_TABS = [
  { key: 'panel_1', label: 'Cover' },
  { key: 'panel_2', label: 'Invitation' },
  { key: 'panel_3', label: 'Timeline' },
  { key: 'panel_4', label: 'RSVP' },
] as const;

const CONCERTINA_PREVIEW_VALUES: CustomerFieldValues = {
  couple_names: { name1: 'Charlotte', name2: 'William', connector: '&' },
  event_date: '2027-06-21',
  venue_name: 'Kent, UK',
  venue_address: 'Castle Lane\nHalstead\nEssex CO9 3LS',
  wording_heading: 'Together with their families',
  wording_body:
    'Charlotte Rose Smith and William James Brown\nrequest the pleasure of your company\nat their wedding celebration\non Saturday, the twenty-first of June\ntwo thousand and twenty-seven',
  guest_info_heading: 'Guest Information',
  guest_info_col1: 'Please let us know of any\ndietary requirements',
  guest_info_col2: 'Free parking is available\nat the venue',
  rsvp_heading: 'RSVP',
  rsvp_date: 'Please respond by 1st May 2027',
  show_timeline: 'true',
  timeline_title_0: 'Ceremony', timeline_time_0: '2:00 PM', timeline_icon_0: 'Church-Ceremony',
  timeline_title_1: 'Drinks', timeline_time_1: '3:00 PM', timeline_icon_1: 'ChampagneToast-Reception',
  timeline_title_2: 'Dinner', timeline_time_2: '5:00 PM', timeline_icon_2: 'PlaceSetting-Dinner',
  timeline_title_3: 'First Dance', timeline_time_3: '8:00 PM', timeline_icon_3: 'CoupleDancing-FirstDance',
  timeline_title_4: 'Cake', timeline_time_4: '8:30 PM', timeline_icon_4: 'TieredCake-Reception',
  timeline_title_5: 'Party', timeline_time_5: '9:00 PM', timeline_icon_5: 'PartyPopper-Celebration',
  timeline_title_6: 'Carriages', timeline_time_6: '11:00 PM', timeline_icon_6: 'Carriage-Exit',
  rsvp_mode: 'online',
  rsvp_url: 'https://example.com/rsvp',
};

// =============================================================================
// STYLING CONSTANTS
// =============================================================================

const numInputCls = 'w-full rounded border border-neutral-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900/10';
const monoInputCls = 'w-full rounded border border-neutral-200 px-3 py-2 text-sm font-mono text-neutral-700 focus:outline-none focus:ring-2 focus:ring-neutral-900/10';
const selectCls = 'w-full rounded border border-neutral-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900/10';

// =============================================================================
// COMPONENT
// =============================================================================

interface ConcertinaConfigClientProps {
  dpi: DesignProductInstance;
  productTemplate: ProductTemplate;
  typographyPresets: TypographyPreset[];
  allTypographyPresets: TypographyPreset[];
  baseFields: LayoutTemplateField[];
  baseZones: LayoutTemplateZone[];
  baseAccentRules: LayoutTemplateAccentRule[];
  baseAssetSlots: LayoutTemplateAssetSlot[];
  placedAssets: DPIPlacedAsset[];
  fieldOverrides: DPIFieldOverride[];
  zoneOverrides: DPIZoneOverride[];
  swatches: GlobalColourSwatch[];
  cardFrontUrl: string;
  customFields: DPICustomField[];
}

export function ConcertinaConfigClient({
  dpi,
  productTemplate,
  typographyPresets,
  allTypographyPresets,
  baseFields,
  baseZones,
  baseAccentRules,
  baseAssetSlots,
  placedAssets,
  fieldOverrides,
  zoneOverrides,
  swatches,
  cardFrontUrl,
  customFields,
}: ConcertinaConfigClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [templatePrompt, setTemplatePrompt] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateStatus, setTemplateStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<string>('panel_2');
  const [expandedField, setExpandedField] = useState<string | null>(null);
  const [activeRsvpField, setActiveRsvpField] = useState<string | null>(null);

  // (Custom field add is now inline — no extra state needed)

  // Global settings state
  const [artworkUrl, setArtworkUrl] = useState(cardFrontUrl);
  const [thumbnailUrl, setThumbnailUrl] = useState(dpi.preview_image_url ?? '');
  const [defaultSwatchId, setDefaultSwatchId] = useState(dpi.default_accent_swatch_id ?? swatches[0]?.id ?? '');

  // Per-panel layout settings
  type RsvpFieldOverride = {
    presetId?: string; fontSizePt?: number; strokePx?: number; letterSpacingEm?: number;
  };
  type PanelSettings = {
    maxHeightPct: number; maxWidthPct: number; gapMm: number;
    // Panel 4 RSVP postcard per-field overrides
    rsvpFields?: Record<string, RsvpFieldOverride>;
    // Panel 4 RSVP line gaps
    rsvpSongLineGapMm?: number; rsvpDietaryLineGapMm?: number; rsvpNameLineOffsetMm?: number;
  };
  const defaultPanelSettings: PanelSettings = { maxHeightPct: 85, maxWidthPct: 85, gapMm: 5 };
  const panel1Defaults: PanelSettings = { maxHeightPct: 85, maxWidthPct: 85, gapMm: 3 };
  const panel3Defaults: PanelSettings = { maxHeightPct: 85, maxWidthPct: 95, gapMm: 5 };
  const [panelSettings, setPanelSettings] = useState<Record<string, PanelSettings>>(() => {
    const saved = (dpi as unknown as Record<string, unknown>).panel_settings as Record<string, PanelSettings> | undefined;
    return {
      panel_1: saved?.panel_1 ?? { ...panel1Defaults },
      panel_2: saved?.panel_2 ?? { ...defaultPanelSettings },
      panel_3: saved?.panel_3 ?? { ...panel3Defaults },
      panel_4: saved?.panel_4 ?? { ...defaultPanelSettings },
    };
  });

  const updatePanelSetting = (panelKey: string, patch: Partial<PanelSettings>) => {
    setPanelSettings((prev) => ({
      ...prev,
      [panelKey]: { ...prev[panelKey], ...patch },
    }));
    setSaveStatus('idle');
  };

  const defaultSwatch = swatches.find((s) => s.id === defaultSwatchId) ?? swatches[0];

  // RSVP preview settings (admin-side toggle for mode, QR, optional fields)
  const [rsvpPreviewMode, setRsvpPreviewMode] = useState<'online' | 'postcard'>(
    (CONCERTINA_PREVIEW_VALUES.rsvp_mode as string) === 'postcard' ? 'postcard' : 'online',
  );
  const [rsvpShowQr, setRsvpShowQr] = useState(true);
  const [rsvpShowSong, setRsvpShowSong] = useState(false);
  const [rsvpShowDietary, setRsvpShowDietary] = useState(false);
  const [rsvpReturnAddress, setRsvpReturnAddress] = useState('Mr & Mrs Smith\n123 Garden Lane\nCotswolds, GL7 1AB');

  // Per-panel Y offset for code-computed panels (timeline, RSVP)
  const [panelYOffsets, setPanelYOffsets] = useState<Record<string, number>>({
    panel_1: 0, panel_2: 0, panel_3: 0, panel_4: 0,
  });

  // Show boundary box only while adjusting text area limits
  const [showBoundaryBox, setShowBoundaryBox] = useState(false);
  const boundaryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashBoundaryBox = useCallback(() => {
    setShowBoundaryBox(true);
    if (boundaryTimerRef.current) clearTimeout(boundaryTimerRef.current);
    boundaryTimerRef.current = setTimeout(() => setShowBoundaryBox(false), 1500);
  }, []);

  // Date format toggle (DD.MM.YY vs MM/DD/YY)
  const dateField = baseFields.find((f) => f.field_key === 'event_date');
  const [dateFormat, setDateFormat] = useState<string>(dateField?.display_format ?? 'DD.MM.YY');

  const presetMap = useMemo(
    () => new Map([...typographyPresets, ...allTypographyPresets].map((p) => [p.id, p])),
    [typographyPresets, allTypographyPresets],
  );

  const [showBankPicker, setShowBankPicker] = useState(false);

  // Per-field override state (template fields + custom fields merged)
  const [fieldEdits, setFieldEdits] = useState<FieldEditState[]>(() => {
    const templateEdits = baseFields
      .filter((f) => f.side === 'front')
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((field) => {
        const ov = fieldOverrides.find((o) => o.layout_field_id === field.id);
        const preset = presetMap.get(field.typography_preset_id);
        return {
          layoutFieldId: field.id,
          fieldKey: field.field_key,
          fieldType: field.field_type,
          section: field.section,
          baseLabel: field.label,
          basePlaceholder: field.placeholder,
          baseDefaultValue: field.default_value,
          label: ov?.label ?? null,
          placeholder: ov?.placeholder ?? null,
          defaultValue: ov?.default_value ?? null,
          sortOrder: field.sort_order,
          isRequired: field.is_required,
          baseYMm: field.y_position_mm,
          baseWidthPct: field.width_pct,
          yMm: ov?.y_position_mm ?? null,
          widthPct: ov?.width_pct ?? null,
          baseTypoPresetId: field.typography_preset_id,
          baseConnectorPresetId: field.connector_preset_id ?? null,
          baseFontSizePt: field.max_font_size_pt ?? null,
          baseNamesSpacingMm: field.names_line_spacing_mm ?? null,
          baseIsAccentColored: field.is_accent_colored ?? false,
          baseConnectorIsAccentColored: field.connector_is_accent_colored ?? false,
          typoPresetId: ov?.typography_preset_id ?? null,
          connectorPresetId: ov?.connector_preset_id ?? null,
          fontSizePt: ov?.max_font_size_pt ?? null,
          namesSpacingMm: ov?.names_line_spacing_mm ?? null,
          isAccentColored: ov?.is_accent_colored ?? null,
          connectorIsAccentColored: ov?.connector_is_accent_colored ?? null,
          strokeWeightPx: ov?.stroke_weight_px ?? null,
          baseStrokeWeightPx: field.stroke_weight_px ?? 0,
          isHidden: ov?.is_hidden ?? field.is_hidden ?? false,
          baseIsHidden: field.is_hidden ?? false,
          isRemoved: ov?.is_removed ?? false,
          namesOnOneLine: ov?.names_on_one_line ?? field.names_on_one_line ?? false,
          letterSpacingEm: ov?.letter_spacing_em ?? null,
          baseLetterSpacingEm: preset?.letter_spacing_em ?? 0,
          textTransform: ov?.text_transform ?? null,
          baseTextTransform: preset?.text_transform ?? 'uppercase',
          connectorFontSizePt: ov?.connector_font_size_pt ?? null,
          baseConnectorFontSizePt: null,
          repeaterHeaderPresetId: null,
          repeaterBodyPresetId: null,
          repeaterColumns: 1,
        };
      });

    // Convert custom fields to FieldEditState entries
    const customEdits: FieldEditState[] = customFields.map((cf) => {
      const preset = cf.typography_preset_id ? presetMap.get(cf.typography_preset_id) : null;
      const cfFieldType = cf.field_type === 'names' ? 'paired_names'
        : cf.field_type === 'long_text' ? 'textarea'
        : cf.field_type === 'date' ? 'date'
        : cf.field_type === 'repeater' ? 'repeater'
        : cf.field_type === 'timeline' ? 'timeline'
        : 'text';
      return {
        layoutFieldId: cf.id,
        fieldKey: cf.field_key,
        fieldType: cfFieldType,
        section: cf.section ?? 'panel_2',
        baseLabel: cf.label,
        basePlaceholder: cf.placeholder,
        baseDefaultValue: cf.default_value,
        label: null,
        placeholder: null,
        defaultValue: null,
        sortOrder: 1000 + cf.sort_order,
        isRequired: false,
        baseYMm: 120,
        baseWidthPct: cf.width_pct,
        yMm: null,
        widthPct: null,
        baseTypoPresetId: cf.typography_preset_id ?? '',
        baseConnectorPresetId: cf.connector_preset_id ?? null,
        baseFontSizePt: cf.max_font_size_pt ?? null,
        baseNamesSpacingMm: cf.names_line_spacing_mm ?? null,
        baseIsAccentColored: cf.is_accent_colored,
        baseConnectorIsAccentColored: cf.connector_is_accent_colored ?? false,
        typoPresetId: null,
        connectorPresetId: null,
        fontSizePt: null,
        namesSpacingMm: null,
        isAccentColored: null,
        connectorIsAccentColored: null,
        strokeWeightPx: null,
        baseStrokeWeightPx: preset ? (cf.stroke_weight_px ?? 0) : (cf.stroke_weight_px || 0.4),
        isHidden: false,
        baseIsHidden: false,
        isRemoved: false,
        namesOnOneLine: cf.names_on_one_line ?? false,
        letterSpacingEm: null,
        baseLetterSpacingEm: preset?.letter_spacing_em ?? 0.1,
        textTransform: null,
        baseTextTransform: cf.text_transform ?? preset?.text_transform ?? 'uppercase',
        connectorFontSizePt: null,
        baseConnectorFontSizePt: null,
        repeaterHeaderPresetId: cf.repeater_header_preset_id ?? null,
        repeaterBodyPresetId: cf.repeater_body_preset_id ?? null,
        repeaterColumns: cf.repeater_columns ?? 1,
        isCustomField: true,
        customFieldId: cf.id,
      };
    });

    return [...templateEdits, ...customEdits];
  });

  // Build customFieldsList from fieldEdits for the effective state builder
  const customFieldsList: DPICustomField[] = useMemo(
    () => fieldEdits.filter((f) => f.isCustomField).map((f) => {
      const original = customFields.find((cf) => cf.id === f.customFieldId);
      const cfType = f.fieldType === 'paired_names' ? 'names' as const
        : f.fieldType === 'textarea' ? 'long_text' as const
        : f.fieldType === 'date' ? 'date' as const
        : f.fieldType === 'repeater' ? 'repeater' as const
        : f.fieldType === 'timeline' ? 'timeline' as const
        : 'short_text' as const;
      return {
        id: f.customFieldId!,
        dpi_id: dpi.id,
        field_key: f.fieldKey,
        field_type: cfType,
        label: f.label ?? f.baseLabel,
        placeholder: f.placeholder ?? f.basePlaceholder,
        default_value: f.defaultValue ?? f.baseDefaultValue,
        sort_order: f.sortOrder - 1000,
        section: f.section,
        typography_preset_id: f.typoPresetId ?? (f.baseTypoPresetId || null),
        max_font_size_pt: f.fontSizePt ?? f.baseFontSizePt,
        width_pct: f.widthPct ?? f.baseWidthPct,
        is_accent_colored: f.isAccentColored ?? f.baseIsAccentColored,
        repeater_header_preset_id: f.repeaterHeaderPresetId,
        repeater_body_preset_id: f.repeaterBodyPresetId,
        repeater_columns: f.repeaterColumns,
        connector_preset_id: f.connectorPresetId ?? f.baseConnectorPresetId,
        names_connector: original?.names_connector ?? '&',
        names_on_one_line: f.namesOnOneLine,
        names_line_spacing_mm: f.namesSpacingMm ?? f.baseNamesSpacingMm,
        connector_is_accent_colored: f.connectorIsAccentColored ?? f.baseConnectorIsAccentColored,
        stroke_weight_px: f.strokeWeightPx ?? f.baseStrokeWeightPx,
        letter_spacing_em: f.letterSpacingEm ?? f.baseLetterSpacingEm,
        text_transform: f.textTransform ?? f.baseTextTransform,
        display_format: original?.display_format ?? null,
        created_at: original?.created_at ?? '',
        updated_at: original?.updated_at ?? '',
      };
    }),
    [fieldEdits, customFields, dpi.id],
  );

  // Build working overrides for live preview (template fields only — custom fields go through customFieldsList)
  const workingOverrides: DPIFieldOverride[] = useMemo(
    () =>
      fieldEdits.filter((f) => !f.isCustomField).map((f) => ({
        id: '',
        dpi_id: dpi.id,
        layout_field_id: f.layoutFieldId,
        label: f.label,
        placeholder: f.placeholder,
        default_value: f.defaultValue,
        y_position_mm: f.yMm,
        x_center_mm: null,
        width_pct: f.widthPct,
        max_characters: null,
        max_lines: null,
        typography_preset_id: f.typoPresetId,
        connector_preset_id: f.connectorPresetId,
        min_font_size_pt: null,
        max_font_size_pt: f.fontSizePt,
        is_accent_colored: f.isAccentColored,
        connector_is_accent_colored: f.connectorIsAccentColored,
        is_hidden: f.isHidden ? true : null,
        is_removed: f.isRemoved ? true : null,
        names_on_one_line: f.namesOnOneLine ? true : null,
        names_line_spacing_mm: f.namesSpacingMm,
        stroke_weight_px: f.strokeWeightPx,
        letter_spacing_em: f.letterSpacingEm,
        text_transform: f.textTransform,
        connector_font_size_pt: f.connectorFontSizePt,
        names_connector: null,
        display_format: f.fieldKey === 'event_date' ? dateFormat : null,
        created_at: '',
        updated_at: '',
      })),
    [fieldEdits, dpi.id, dateFormat],
  );

  // Build effective state for preview
  const effectiveState = useMemo(
    () =>
      buildEffectiveTemplateState({
        productTemplate,
        baseFields,
        baseZones,
        baseAssetSlots,
        baseAccentRules,
        fieldOverrides: workingOverrides,
        zoneOverrides,
        placedAssets,
        typographyPresets: [...typographyPresets, ...allTypographyPresets],
        defaultAccentSwatch: defaultSwatch ?? null,
        customFields: customFieldsList,
      }),
    [workingOverrides, productTemplate, baseFields, baseZones, baseAssetSlots, baseAccentRules, zoneOverrides, placedAssets, typographyPresets, allTypographyPresets, defaultSwatch, customFieldsList],
  );

  // Resolve concertina layout for preview
  const [resolvedLayout, setResolvedLayout] = useState<Awaited<ReturnType<typeof resolveConcertinaLayout>> | null>(null);

  // Track font loading — trigger re-resolve once all custom fonts are ready
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    import('@/components/custom-font-loader')
      .then(({ customFontsReady }) => customFontsReady)
      .then(() => document.fonts.ready)
      .then(() => setFontsReady(true));
  }, []);

  // Re-resolve layout when effective state changes or fonts finish loading
  useEffect(() => {
    let cancelled = false;
    const previewValues = {
      ...buildPreviewValues(fieldEdits),
      rsvp_mode: rsvpPreviewMode,
      rsvp_show_qr: rsvpShowQr ? 'true' : 'false',
      rsvp_show_song_request: rsvpShowSong ? 'true' : 'false',
      rsvp_show_dietary_reqs: rsvpShowDietary ? 'true' : 'false',
      rsvp_return_address: rsvpReturnAddress,
    };
    resolveConcertinaLayout(effectiveState, previewValues, defaultSwatch?.hex_value ?? null, { panelSettings })
      .then((result) => {
        if (!cancelled) setResolvedLayout(result);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [effectiveState, fieldEdits, defaultSwatch, panelSettings, fontsReady, rsvpPreviewMode, rsvpShowQr, rsvpShowSong, rsvpShowDietary, rsvpReturnAddress]);

  // Auto-generate label for new custom field
  const autoLabel = (fieldType: CustomFieldType): string => {
    const base = fieldType === 'names' ? 'Names'
      : fieldType === 'long_text' ? 'Long Text'
      : fieldType === 'date' ? 'Date'
      : fieldType === 'repeater' ? 'Repeater'
      : fieldType === 'timeline' ? 'Timeline'
      : 'Short Text';
    const existing = fieldEdits.filter((f) => f.isCustomField && (f.label ?? f.baseLabel).startsWith(base));
    if (existing.length === 0) return base;
    return `${base} ${existing.length + 1}`;
  };

  // Add custom field handler
  const handleAddField = (fieldType: CustomFieldType, sectionOverride?: string) => {
    const label = autoLabel(fieldType);
    const section = sectionOverride ?? activePanel;
    startTransition(async () => {
      const result = await addCustomField({
        dpiId: dpi.id,
        fieldType,
        label,
        section,
      });
      if (result.success && result.field) {
        const cf = result.field as DPICustomField;
        const cfFieldType = cf.field_type === 'names' ? 'paired_names'
          : cf.field_type === 'long_text' ? 'textarea'
          : cf.field_type === 'date' ? 'date'
          : cf.field_type === 'repeater' ? 'repeater'
          : cf.field_type === 'timeline' ? 'timeline'
          : 'text';
        setFieldEdits((prev) => [...prev, {
          layoutFieldId: cf.id,
          fieldKey: cf.field_key,
          fieldType: cfFieldType,
          section,
          baseLabel: cf.label,
          basePlaceholder: cf.placeholder,
          baseDefaultValue: cf.default_value,
          label: null,
          placeholder: null,
          defaultValue: null,
          sortOrder: 1000 + cf.sort_order,
          isRequired: false,
          baseYMm: 120,
          baseWidthPct: cf.width_pct,
          yMm: null,
          widthPct: null,
          baseTypoPresetId: cf.typography_preset_id ?? '',
          baseConnectorPresetId: null,
          baseFontSizePt: cf.max_font_size_pt ?? null,
          baseNamesSpacingMm: cf.names_line_spacing_mm ?? null,
          baseIsAccentColored: cf.is_accent_colored,
          baseConnectorIsAccentColored: false,
          typoPresetId: null,
          connectorPresetId: null,
          fontSizePt: null,
          namesSpacingMm: null,
          isAccentColored: null,
          connectorIsAccentColored: null,
          strokeWeightPx: null,
          baseStrokeWeightPx: 0,
          isHidden: false,
          baseIsHidden: false,
          isRemoved: false,
          namesOnOneLine: false,
          letterSpacingEm: null,
          baseLetterSpacingEm: 0,
          textTransform: null,
          baseTextTransform: cf.text_transform ?? 'uppercase',
          connectorFontSizePt: null,
          baseConnectorFontSizePt: null,
          repeaterHeaderPresetId: null,
          repeaterBodyPresetId: null,
          repeaterColumns: 1,
          isCustomField: true,
          customFieldId: cf.id,
        }]);
      } else if (!result.success) {
        console.error('Add field failed:', result.error);
        setTemplateError(result.error ?? 'Failed to add field');
      }
    });
  };

  // Delete custom field handler
  const handleDeleteCustomField = (fieldKey: string) => {
    const field = fieldEdits.find((f) => f.fieldKey === fieldKey);
    if (!field?.customFieldId) return;
    if (!confirm(`Delete "${field.label ?? field.baseLabel}"?`)) return;
    setFieldEdits((prev) => prev.filter((f) => f.fieldKey !== fieldKey));
    startTransition(async () => {
      await deleteCustomField(field.customFieldId!);
    });
  };

  // Save field to bank handler
  const [saveToBankField, setSaveToBankField] = useState<FieldEditState | null>(null);
  const [saveToBankName, setSaveToBankName] = useState('');
  const [saveToBankStatus, setSaveToBankStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const handleSaveToBank = (field: FieldEditState) => {
    setSaveToBankField(field);
    setSaveToBankName(field.label ?? field.baseLabel);
    setSaveToBankStatus('idle');
  };

  const confirmSaveToBank = () => {
    if (!saveToBankField || !saveToBankName.trim()) return;
    const field = saveToBankField;

    const cfType: CustomFieldType =
      field.fieldType === 'paired_names' ? 'names'
        : field.fieldType === 'textarea' || field.fieldType === 'long_text' ? 'long_text'
          : field.fieldType === 'date' ? 'date'
            : 'short_text';

    const config: FieldTemplateConfig = {
      label: field.label ?? field.baseLabel,
      placeholder: field.placeholder ?? field.basePlaceholder,
      default_value: field.defaultValue ?? field.baseDefaultValue,
      section: field.section,
      width_pct: field.widthPct ?? field.baseWidthPct,
      is_accent_colored: field.isAccentColored ?? field.baseIsAccentColored,
      typography_preset_id: field.typoPresetId ?? (field.baseTypoPresetId || null),
      max_font_size_pt: field.fontSizePt ?? field.baseFontSizePt,
      stroke_weight_px: field.strokeWeightPx ?? field.baseStrokeWeightPx,
      letter_spacing_em: field.letterSpacingEm ?? field.baseLetterSpacingEm,
      text_transform: field.textTransform ?? field.baseTextTransform,
      repeater_header_preset_id: null,
      repeater_body_preset_id: null,
      repeater_columns: 1,
      connector_preset_id: field.connectorPresetId ?? field.baseConnectorPresetId,
      names_connector: null,
      names_on_one_line: field.namesOnOneLine,
      names_line_spacing_mm: field.namesSpacingMm ?? field.baseNamesSpacingMm,
      connector_is_accent_colored: field.connectorIsAccentColored ?? field.baseConnectorIsAccentColored,
    };

    setSaveToBankStatus('saving');
    startTransition(async () => {
      const result = await saveFieldToBank({
        name: saveToBankName.trim(),
        fieldType: cfType,
        config,
        sourceDpiId: dpi.id,
        sourceFieldKey: field.fieldKey,
      });
      if (result.success) {
        setSaveToBankStatus('saved');
        setTimeout(() => setSaveToBankField(null), 1200);
      } else {
        setSaveToBankStatus('error');
      }
    });
  };

  // Insert field from bank handler
  const handleInsertFromBank = (templateId: string) => {
    setShowBankPicker(false);
    startTransition(async () => {
      const result = await insertFieldFromBank({
        dpiId: dpi.id,
        templateId,
        section: activePanel,
      });
      if (result.success && result.field) {
        const cf = result.field as DPICustomField;
        const cfFieldType = cf.field_type === 'names' ? 'paired_names'
          : cf.field_type === 'long_text' ? 'textarea'
          : cf.field_type === 'date' ? 'date'
          : cf.field_type === 'repeater' ? 'repeater'
          : cf.field_type === 'timeline' ? 'timeline'
          : 'text';
        const preset = cf.typography_preset_id
          ? allTypographyPresets.find((p) => p.id === cf.typography_preset_id)
          : undefined;
        setFieldEdits((prev) => [...prev, {
          layoutFieldId: cf.id,
          fieldKey: cf.field_key,
          fieldType: cfFieldType,
          section: activePanel,
          baseLabel: cf.label,
          basePlaceholder: cf.placeholder,
          baseDefaultValue: cf.default_value,
          label: null,
          placeholder: null,
          defaultValue: null,
          sortOrder: 1000 + cf.sort_order,
          isRequired: false,
          baseYMm: 120,
          baseWidthPct: cf.width_pct,
          yMm: null,
          widthPct: null,
          baseTypoPresetId: cf.typography_preset_id ?? '',
          baseConnectorPresetId: cf.connector_preset_id ?? null,
          baseFontSizePt: cf.max_font_size_pt ?? null,
          baseNamesSpacingMm: cf.names_line_spacing_mm ?? null,
          baseIsAccentColored: cf.is_accent_colored,
          baseConnectorIsAccentColored: cf.connector_is_accent_colored ?? false,
          typoPresetId: null,
          connectorPresetId: null,
          fontSizePt: null,
          namesSpacingMm: null,
          isAccentColored: null,
          connectorIsAccentColored: null,
          strokeWeightPx: null,
          baseStrokeWeightPx: preset ? (cf.stroke_weight_px ?? 0) : (cf.stroke_weight_px || 0.4),
          isHidden: false,
          baseIsHidden: false,
          isRemoved: false,
          namesOnOneLine: cf.names_on_one_line ?? false,
          letterSpacingEm: null,
          baseLetterSpacingEm: preset?.letter_spacing_em ?? 0.1,
          textTransform: null,
          baseTextTransform: cf.text_transform ?? preset?.text_transform ?? 'uppercase',
          connectorFontSizePt: null,
          baseConnectorFontSizePt: null,
          repeaterHeaderPresetId: cf.repeater_header_preset_id ?? null,
          repeaterBodyPresetId: cf.repeater_body_preset_id ?? null,
          repeaterColumns: cf.repeater_columns ?? 1,
          isCustomField: true,
          customFieldId: cf.id,
        }]);
      }
    });
  };

  // Field update handler
  const updateField = (fieldKey: string, patch: Partial<FieldEditState>) => {
    setFieldEdits((prev) =>
      prev.map((f) => (f.fieldKey === fieldKey ? { ...f, ...patch } : f)),
    );
    setSaveStatus('idle');
  };

  // Column layout is now auto-determined by item count — no manual toggle needed

  const resetField = (fieldKey: string) => {
    setFieldEdits((prev) =>
      prev.map((f) => {
        if (f.fieldKey !== fieldKey) return f;
        return {
          ...f,
          label: null,
          placeholder: null,
          defaultValue: null,
          yMm: null,
          widthPct: null,
          typoPresetId: null,
          connectorPresetId: null,
          fontSizePt: null,
          namesSpacingMm: null,
          isAccentColored: null,
          connectorIsAccentColored: null,
          strokeWeightPx: null,
          isHidden: f.baseIsHidden,
          letterSpacingEm: null,
          textTransform: null,
          connectorFontSizePt: null,
        };
      }),
    );
    setSaveStatus('idle');
  };

  // Save handler
  const handleSave = () => {
    const overrideUpdates: FieldOverrideUpdate[] = fieldEdits
      .filter((f) => !f.isCustomField)
      .map((f) => ({
        layoutFieldId: f.layoutFieldId,
        label: f.label,
        placeholder: f.placeholder,
        defaultValue: f.defaultValue,
        yPositionMm: f.yMm,
        widthPct: f.widthPct,
        typographyPresetId: f.typoPresetId,
        connectorPresetId: f.connectorPresetId,
        minFontSizePt: null,
        maxFontSizePt: f.fontSizePt,
        isAccentColored: f.isAccentColored,
        connectorIsAccentColored: f.connectorIsAccentColored,
        isHidden: f.isHidden !== f.baseIsHidden ? f.isHidden : null,
        isRemoved: f.isRemoved ? true : null,
        namesOnOneLine: f.namesOnOneLine ? true : null,
        namesLineSpacingMm: f.namesSpacingMm,
        strokeWeightPx: f.strokeWeightPx,
        letterSpacingEm: f.letterSpacingEm,
        textTransform: f.textTransform,
        connectorFontSizePt: f.connectorFontSizePt,
      }));

    startTransition(async () => {
      // Save template field overrides
      const result = await saveDesignConfig({
        dpiId: dpi.id,
        cardFrontUrl: artworkUrl,
        thumbnailUrl,
        defaultAccentSwatchId: defaultSwatchId || null,
        maxContentHeightPct: 60,
        maxContentWidthPct: 90,
        contentGapMm: 5,
        panelSettings,
        fieldOverrides: overrideUpdates,
      });

      // Save custom field updates
      for (const cf of customFieldsList) {
        await updateCustomField({
          id: cf.id,
          label: cf.label,
          placeholder: cf.placeholder,
          defaultValue: cf.default_value,
          typographyPresetId: cf.typography_preset_id,
          maxFontSizePt: cf.max_font_size_pt,
          widthPct: cf.width_pct,
          isAccentColored: cf.is_accent_colored,
          section: cf.section,
          strokeWeightPx: cf.stroke_weight_px,
          letterSpacingEm: cf.letter_spacing_em,
          textTransform: cf.text_transform,
          connectorPresetId: cf.connector_preset_id,
          namesOnOneLine: cf.names_on_one_line,
          namesLineSpacingMm: cf.names_line_spacing_mm,
          connectorIsAccentColored: cf.connector_is_accent_colored,
          displayFormat: cf.display_format,
          repeaterHeaderPresetId: cf.repeater_header_preset_id,
          repeaterBodyPresetId: cf.repeater_body_preset_id,
        });
      }

      setSaveStatus(result.success ? 'saved' : 'error');
    });
  };

  // Filter fields for active panel
  // On Cover (panel_1), venue_name and venue_address are merged into the date field by the resolver
  const panelFields = fieldEdits.filter((f) => {
    if (f.isRemoved) return false;
    if (f.section !== activePanel) return false;
    if (activePanel === 'panel_1' && (f.fieldKey === 'venue_name' || f.fieldKey === 'venue_address')) return false;
    return true;
  });

  // Above-timeline fields (panel_3_above) — shown when Timeline tab is active
  const aboveTimelineFields = activePanel === 'panel_3'
    ? fieldEdits.filter((f) => !f.isRemoved && f.section === 'panel_3_above')
    : [];

  // Removed fields for the active panel (for restore UI)
  const removedPanelFields = fieldEdits.filter((f) => f.isRemoved && (f.section === activePanel || (activePanel === 'panel_3' && f.section === 'panel_3_above')));

  return (
    <div className="bg-neutral-50">
      <main className="max-w-6xl mx-auto px-6 py-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <Link href="/admin/concertinas" className="text-[10px] text-neutral-400 hover:text-neutral-600 transition-colors">
              &larr; Back to concertinas
            </Link>
            <h1 className="text-lg font-semibold text-neutral-800">{dpi.name}</h1>
            <p className="text-xs text-neutral-400">
              {productTemplate.width_mm}&times;{productTemplate.height_mm}mm &middot; {productTemplate.dpi} DPI
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href={`/products/${dpi.slug}`}
              target="_blank"
              className="px-4 py-2 rounded-lg text-sm font-medium border border-neutral-200 text-neutral-600 hover:bg-neutral-100 transition-colors"
            >
              View Live Listing
            </Link>
            <button
              type="button"
              onClick={() => {
                startTransition(async () => {
                  const result = await duplicateDesign(dpi.id);
                  if (result.success && result.slug) {
                    router.push(`/admin/designs/${result.slug}`);
                  }
                });
              }}
              disabled={isPending}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-neutral-200 text-neutral-600 hover:bg-neutral-100 transition-colors disabled:opacity-50"
            >
              Duplicate
            </button>
            <button
              type="button"
              onClick={() => {
                setTemplateName(dpi.name);
                setTemplateStatus('idle');
                setTemplateError(null);
                setTemplatePrompt(!templatePrompt);
              }}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-neutral-200 text-neutral-600 hover:bg-neutral-100 transition-colors"
            >
              Save as Template
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isPending}
              className={`px-5 py-2 rounded-lg text-sm font-medium transition-all ${
                saveStatus === 'saved'
                  ? 'bg-green-100 text-green-700'
                  : saveStatus === 'error'
                    ? 'bg-red-100 text-red-600'
                    : 'bg-neutral-900 text-white hover:bg-neutral-800'
              } disabled:opacity-50`}
            >
              {isPending ? 'Saving...' : saveStatus === 'saved' ? 'Saved' : saveStatus === 'error' ? 'Error' : 'Save'}
            </button>
          </div>
        </div>

        {/* Save as Template prompt */}
        {templatePrompt && (
          <div className="mb-6 bg-white rounded-lg border border-neutral-200 p-4 flex items-center gap-3">
            <label className="text-xs text-neutral-500 whitespace-nowrap">Template name</label>
            <input
              type="text"
              value={templateName}
              onChange={(e) => { setTemplateName(e.target.value); setTemplateError(null); }}
              placeholder="e.g. Concertina — Classic Layout"
              className="flex-1 rounded border border-neutral-200 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-400"
            />
            <button
              type="button"
              disabled={!templateName.trim() || templateStatus === 'saving'}
              onClick={() => {
                setTemplateStatus('saving');
                setTemplateError(null);
                startTransition(async () => {
                  const result = await createDesignTemplate({
                    name: templateName.trim(),
                    product_template_id: dpi.product_template_id,
                    layout_template_id: dpi.layout_template_id,
                    default_pricing_template_id: dpi.pricing_template_id,
                  });
                  if (result.success) {
                    setTemplateStatus('saved');
                    setTimeout(() => setTemplatePrompt(false), 1500);
                  } else {
                    setTemplateStatus('error');
                    setTemplateError(result.error ?? 'Failed to create template.');
                  }
                });
              }}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap disabled:opacity-40 ${
                templateStatus === 'saved'
                  ? 'bg-green-100 text-green-700'
                  : 'bg-neutral-900 text-white hover:bg-neutral-800'
              }`}
            >
              {templateStatus === 'saving' ? 'Saving...' : templateStatus === 'saved' ? 'Saved!' : 'Create Template'}
            </button>
            <button
              type="button"
              onClick={() => setTemplatePrompt(false)}
              className="text-neutral-300 hover:text-neutral-500 transition-colors text-lg leading-none"
            >
              &times;
            </button>
            {templateError && <p className="text-xs text-red-500">{templateError}</p>}
          </div>
        )}

        {/* Two-column layout */}
        <div className="grid grid-cols-[minmax(260px,1fr)_minmax(340px,1.2fr)] gap-6 items-start">
          {/* LEFT: Preview with drag handle */}
          <div className="sticky top-16">
            <DraggableConcertinaPreview
              effectiveState={effectiveState}
              resolvedLayout={resolvedLayout}
              activePanel={activePanel}
              panelYOffsets={panelYOffsets}
              panelBoundaries={showBoundaryBox ? Object.fromEntries(
                Object.entries(panelSettings).map(([k, v]) => [k, { maxHeightPct: v.maxHeightPct, maxWidthPct: v.maxWidthPct }]),
              ) : {}}
              onFieldClick={(fieldKey) => {
                // Handle RSVP postcard field clicks — switch to RSVP tab and scroll to control
                if (fieldKey.startsWith('panel_4_rsvp_')) {
                  setActivePanel('panel_4');
                  setRsvpPreviewMode('postcard');
                  // Map resolver field keys to admin control field keys
                  const rsvpKeyMap: Record<string, string> = {
                    panel_4_rsvp_name: 'name',
                    panel_4_rsvp_tick_accept: 'tick_accept',
                    panel_4_rsvp_tick_decline: 'tick_decline',
                    panel_4_rsvp_song: 'song',
                    panel_4_rsvp_dietary: 'dietary',
                    panel_4_rsvp_return_address: 'return_addr',
                  };
                  const controlKey = rsvpKeyMap[fieldKey];
                  if (controlKey) {
                    setActiveRsvpField(controlKey);
                    // Scroll to the control after React re-renders
                    requestAnimationFrame(() => {
                      const el = document.querySelector(`[data-rsvp-field="${controlKey}"]`);
                      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    });
                  }
                  return;
                }
                // Find which panel this field belongs to and switch to it
                let field = fieldEdits.find((f) => f.fieldKey === fieldKey);
                // For repeater sub-fields (_header_N, _body_N), find the parent repeater field
                if (!field) {
                  const parentKey = fieldKey.replace(/_(header|body)_\d+$/, '');
                  field = fieldEdits.find((f) => f.fieldKey === parentKey);
                }
                if (field) {
                  // Map sub-sections (e.g. panel_3_above) back to their parent panel tab
                  const panelTab = field.section.startsWith('panel_3') ? 'panel_3' : field.section;
                  setActivePanel(panelTab);
                  setExpandedField(field.fieldKey);
                }
              }}
              onDragY={(deltaMm) => {
                const panel = PANELS.find((p) => p.key === activePanel);
                if (!panel) return;
                // Shift the entire panel's content block via Y offset
                setPanelYOffsets((prev) => {
                  const maxShift = (panel.safe_bottom_mm - panel.safe_top_mm) / 2;
                  const current = prev[activePanel] ?? 0;
                  const newOffset = Math.max(-maxShift, Math.min(maxShift, current + deltaMm));
                  return { ...prev, [activePanel]: Math.round(newOffset * 2) / 2 };
                });
                setSaveStatus('idle');
              }}
            />
          </div>

          {/* RIGHT: Config panels — scrolls independently */}
          <div className="space-y-4 max-h-[calc(100vh-6rem)] overflow-y-auto pr-1">
            {/* Artwork URLs */}
            <section className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3">
              <h2 className="text-sm font-semibold text-neutral-700">Artwork</h2>
              <label>
                <span className="block text-xs text-neutral-500 mb-1">Card Front Image URL</span>
                <input
                  type="text"
                  className={monoInputCls}
                  value={artworkUrl}
                  onChange={(e) => { setArtworkUrl(e.target.value); setSaveStatus('idle'); }}
                />
              </label>
              <label>
                <span className="block text-xs text-neutral-500 mb-1">Thumbnail URL</span>
                <input
                  type="text"
                  className={monoInputCls}
                  value={thumbnailUrl}
                  onChange={(e) => { setThumbnailUrl(e.target.value); setSaveStatus('idle'); }}
                />
              </label>
            </section>

            {/* Default Accent Colour */}
            <section className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3">
              <h2 className="text-sm font-semibold text-neutral-700">Default Accent Colour</h2>
              <div className="flex flex-wrap gap-2">
                {swatches.map((swatch) => (
                  <button
                    key={swatch.id}
                    type="button"
                    title={swatch.name}
                    className={`h-7 w-7 rounded-full transition-all ${
                      defaultSwatchId === swatch.id
                        ? 'ring-2 ring-neutral-900 ring-offset-2'
                        : 'ring-1 ring-neutral-200 hover:ring-neutral-400'
                    }`}
                    style={{ backgroundColor: swatch.hex_value }}
                    onClick={() => { setDefaultSwatchId(swatch.id); setSaveStatus('idle'); }}
                  />
                ))}
              </div>
              <p className="text-[10px] text-neutral-400">
                {defaultSwatch?.name ?? 'None'} — applies to fields with accent colour enabled
              </p>
            </section>

            {/* Panel tabs */}
            <div className="flex border-b border-neutral-200">
              {PANEL_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setActivePanel(tab.key);
                    setExpandedField(null);
                  }}
                  className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
                    activePanel === tab.key
                      ? 'text-neutral-900 border-neutral-900'
                      : 'text-neutral-400 border-transparent hover:text-neutral-600'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Cover panel: date format toggle */}
            {activePanel === 'panel_1' && (
              <section className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3">
                <h2 className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                  Cover Date &amp; Location
                </h2>
                <p className="text-[10px] text-neutral-400">
                  Date and location display as a single line: <span className="font-mono">{dateFormat === 'DD.MM.YY' ? '21.06.27' : '06/21/27'} · Location</span>
                </p>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-neutral-500">Date format</span>
                  <div className="flex rounded-lg border border-neutral-200 overflow-hidden">
                    <button
                      type="button"
                      className={`px-3 py-1.5 text-xs transition-colors ${
                        dateFormat === 'DD.MM.YY'
                          ? 'bg-neutral-900 text-white'
                          : 'bg-white text-neutral-500 hover:bg-neutral-50'
                      }`}
                      onClick={() => { setDateFormat('DD.MM.YY'); setSaveStatus('idle'); }}
                    >
                      DD.MM.YY
                    </button>
                    <button
                      type="button"
                      className={`px-3 py-1.5 text-xs transition-colors ${
                        dateFormat === 'MM/DD/YY'
                          ? 'bg-neutral-900 text-white'
                          : 'bg-white text-neutral-500 hover:bg-neutral-50'
                      }`}
                      onClick={() => { setDateFormat('MM/DD/YY'); setSaveStatus('idle'); }}
                    >
                      MM/DD/YY
                    </button>
                  </div>
                </div>
              </section>
            )}

            {/* RSVP panel controls */}
            {activePanel === 'panel_4' && (
              <section className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3">
                <h2 className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                  RSVP Preview
                </h2>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-neutral-500">Mode</span>
                  <div className="flex rounded-lg border border-neutral-200 overflow-hidden">
                    <button
                      type="button"
                      className={`px-3 py-1.5 text-xs transition-colors ${
                        rsvpPreviewMode === 'online'
                          ? 'bg-neutral-900 text-white'
                          : 'bg-white text-neutral-500 hover:bg-neutral-50'
                      }`}
                      onClick={() => setRsvpPreviewMode('online')}
                    >
                      Online
                    </button>
                    <button
                      type="button"
                      className={`px-3 py-1.5 text-xs transition-colors ${
                        rsvpPreviewMode === 'postcard'
                          ? 'bg-neutral-900 text-white'
                          : 'bg-white text-neutral-500 hover:bg-neutral-50'
                      }`}
                      onClick={() => setRsvpPreviewMode('postcard')}
                    >
                      Postcard
                    </button>
                  </div>
                </div>

                {rsvpPreviewMode === 'online' && (
                  <label className="flex items-center gap-2 text-xs text-neutral-600">
                    <input
                      type="checkbox"
                      checked={rsvpShowQr}
                      onChange={(e) => setRsvpShowQr(e.target.checked)}
                      className="rounded border-neutral-300"
                    />
                    Show QR code
                  </label>
                )}

                {rsvpPreviewMode === 'postcard' && (() => {
                  const rsvpF = panelSettings.panel_4?.rsvpFields ?? {};
                  // Map admin field keys → resolver field keys for optimistic patching
                  const rsvpResolvedKeyMap: Record<string, string> = {
                    name: 'panel_4_rsvp_name',
                    tick_accept: 'panel_4_rsvp_tick_accept',
                    tick_decline: 'panel_4_rsvp_tick_decline',
                    song: 'panel_4_rsvp_song',
                    dietary: 'panel_4_rsvp_dietary',
                    return_addr: 'panel_4_rsvp_return_address',
                  };
                  const updateRsvpField = (fieldKey: string, patch: Partial<RsvpFieldOverride>) => {
                    const prev = panelSettings.panel_4?.rsvpFields ?? {};
                    updatePanelSetting('panel_4', {
                      rsvpFields: { ...prev, [fieldKey]: { ...prev[fieldKey], ...patch } },
                    } as Partial<PanelSettings>);
                    // Optimistic update: patch resolved layout immediately for CSS-only
                    // changes (stroke, font size, letter spacing) so the artboard responds
                    // without waiting for the async resolver.
                    const resolvedKey = rsvpResolvedKeyMap[fieldKey];
                    if (resolvedKey && resolvedLayout) {
                      setResolvedLayout((prev) => {
                        if (!prev) return prev;
                        const fields = prev.front.fields.map((f) => {
                          if (f.field_key !== resolvedKey) return f;
                          return {
                            ...f,
                            ...(patch.strokePx != null ? { resolved_stroke_weight_px: patch.strokePx } : {}),
                            ...(patch.fontSizePt != null ? { resolved_font_size_pt: patch.fontSizePt } : {}),
                            ...(patch.letterSpacingEm != null ? { resolved_letter_spacing_em: patch.letterSpacingEm } : {}),
                          };
                        });
                        return { ...prev, front: { ...prev.front, fields } };
                      });
                    }
                  };
                  const presetOptions = allTypographyPresets.map((p) => ({ id: p.id, name: p.name }));

                  const RsvpFieldControl = ({ label, fieldKey, defaults }: {
                    label: string; fieldKey: string;
                    defaults: { fontSizePt: number; strokePx: number; letterSpacingEm: number };
                  }) => {
                    const f = rsvpF[fieldKey] ?? {};
                    const isActive = activeRsvpField === fieldKey;
                    return (
                      <div
                        data-rsvp-field={fieldKey}
                        className={`pt-2 border-t space-y-1.5 ${isActive ? 'border-amber-400 bg-amber-50/50 -mx-2 px-2 rounded' : 'border-neutral-100'}`}
                        onClick={() => setActiveRsvpField(isActive ? null : fieldKey)}
                      >
                        <p className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider">{label}</p>
                        <div>
                          <label className="block text-[10px] text-neutral-400 mb-0.5">Font preset</label>
                          <select
                            className="w-full rounded border border-neutral-200 px-2 py-1 text-xs"
                            value={f.presetId ?? ''}
                            onChange={(e) => updateRsvpField(fieldKey, { presetId: e.target.value || undefined })}
                          >
                            <option value="">Default</option>
                            {presetOptions.map((p) => (
                              <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                          </select>
                        </div>
                        <SliderControl
                          label="Font size (pt)"
                          value={f.fontSizePt ?? defaults.fontSizePt}
                          min={4} max={24} step={0.5}
                          onChange={(v) => updateRsvpField(fieldKey, { fontSizePt: v })}
                        />
                        <SliderControl
                          label="Stroke weight (px)"
                          value={f.strokePx ?? defaults.strokePx}
                          min={-1} max={2} step={0.05}
                          onChange={(v) => updateRsvpField(fieldKey, { strokePx: v })}
                        />
                        <SliderControl
                          label="Letter spacing (em)"
                          value={f.letterSpacingEm ?? defaults.letterSpacingEm}
                          min={-0.05} max={0.3} step={0.01}
                          onChange={(v) => updateRsvpField(fieldKey, { letterSpacingEm: v })}
                        />
                      </div>
                    );
                  };

                  return (
                    <div className="space-y-3">
                      <label className="flex items-center gap-2 text-xs text-neutral-600">
                        <input type="checkbox" checked={rsvpShowSong} onChange={(e) => setRsvpShowSong(e.target.checked)} className="rounded border-neutral-300" />
                        Song request line
                      </label>
                      <label className="flex items-center gap-2 text-xs text-neutral-600">
                        <input type="checkbox" checked={rsvpShowDietary} onChange={(e) => setRsvpShowDietary(e.target.checked)} className="rounded border-neutral-300" />
                        Dietary requirements line
                      </label>
                      <div>
                        <label className="block text-xs text-neutral-500 mb-1">Return address preview</label>
                        <textarea rows={3} value={rsvpReturnAddress} onChange={(e) => setRsvpReturnAddress(e.target.value)} className="w-full rounded border border-neutral-200 px-2 py-1.5 text-xs" />
                      </div>

                      <RsvpFieldControl label="Name(s) Label" fieldKey="name" defaults={{ fontSizePt: 7.5, strokePx: 0.15, letterSpacingEm: 0.1 }} />
                      <RsvpFieldControl label="Would Love to Attend" fieldKey="tick_accept" defaults={{ fontSizePt: 7.5, strokePx: 0.15, letterSpacingEm: 0.1 }} />
                      <RsvpFieldControl label="Declines with Regret" fieldKey="tick_decline" defaults={{ fontSizePt: 7.5, strokePx: 0.15, letterSpacingEm: 0.1 }} />
                      <RsvpFieldControl label="Song Request" fieldKey="song" defaults={{ fontSizePt: 7.5, strokePx: 0.15, letterSpacingEm: 0.1 }} />
                      <RsvpFieldControl label="Dietary Requirements" fieldKey="dietary" defaults={{ fontSizePt: 7.5, strokePx: 0.15, letterSpacingEm: 0.1 }} />
                      <RsvpFieldControl label="Return Address" fieldKey="return_addr" defaults={{ fontSizePt: 8.6, strokePx: 0.2, letterSpacingEm: 0.1 }} />

                      <div className="pt-2 border-t border-neutral-100 space-y-2">
                        <p className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider">Lines</p>
                        <SliderControl
                          label="Name line offset (mm)"
                          value={panelSettings.panel_4?.rsvpNameLineOffsetMm ?? 1}
                          min={0} max={8} step={0.5}
                          onChange={(v) => updatePanelSetting('panel_4', { rsvpNameLineOffsetMm: v })}
                        />
                        <SliderControl
                          label="Song request line gap (mm)"
                          value={panelSettings.panel_4?.rsvpSongLineGapMm ?? 4}
                          min={1} max={12} step={0.5}
                          onChange={(v) => updatePanelSetting('panel_4', { rsvpSongLineGapMm: v })}
                        />
                        <SliderControl
                          label="Dietary line gap (mm)"
                          value={panelSettings.panel_4?.rsvpDietaryLineGapMm ?? 4}
                          min={1} max={12} step={0.5}
                          onChange={(v) => updatePanelSetting('panel_4', { rsvpDietaryLineGapMm: v })}
                        />
                      </div>
                    </div>
                  );
                })()}

                <p className="text-[10px] text-neutral-400">
                  Preview only — customers toggle these options when personalising.
                </p>
              </section>
            )}

            {/* Per-panel Text Area Limit */}
            <section className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3">
              <h2 className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                Text Area Limit
              </h2>
              <SliderControl
                label="Max content height (%)"
                value={panelSettings[activePanel]?.maxHeightPct ?? 60}
                min={30} max={90} step={1}
                onChange={(v) => { updatePanelSetting(activePanel, { maxHeightPct: v }); flashBoundaryBox(); }}
              />
              <SliderControl
                label="Max content width (%)"
                value={panelSettings[activePanel]?.maxWidthPct ?? 90}
                min={30} max={100} step={1}
                onChange={(v) => { updatePanelSetting(activePanel, { maxWidthPct: v }); flashBoundaryBox(); }}
              />
              <SliderControl
                label="Field gap (mm)"
                value={panelSettings[activePanel]?.gapMm ?? 5}
                min={0} max={15} step={0.5}
                onChange={(v) => updatePanelSetting(activePanel, { gapMm: v })}
              />
              <p className="text-[10px] text-neutral-400">
                Controls spacing and boundaries for this panel only.
              </p>
            </section>

            {/* Field Configuration */}
            <section className="bg-white rounded-lg border border-neutral-200 p-4">
              <h2 className="text-xs font-semibold text-neutral-500 uppercase tracking-wider mb-3">
                Field Configuration
              </h2>
              <p className="text-[10px] text-neutral-400 mb-4">
                Per-design overrides. Empty = inherited from base template.
              </p>

              {/* Panel 3 (Timeline): Two-zone layout — Above / Timeline / Below */}
              {activePanel === 'panel_3' ? (
                <div className="space-y-4">
                  {/* ── Above Timeline zone ───────────────────────── */}
                  <div className="rounded-lg border border-neutral-200 p-3 space-y-2">
                    <p className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider">Above Timeline</p>
                    {aboveTimelineFields.length === 0 ? (
                      <p className="text-[10px] text-neutral-300 py-2 text-center">No fields above the timeline</p>
                    ) : (
                      <div className="space-y-2">
                        {aboveTimelineFields.map((field) => (
                          <FieldConfigRow
                            key={field.fieldKey}
                            field={field}
                            presetMap={presetMap}
                            allPresets={allTypographyPresets}
                            isExpanded={expandedField === field.fieldKey}
                            onToggle={() => setExpandedField(expandedField === field.fieldKey ? null : field.fieldKey)}
                            onUpdate={(patch) => updateField(field.fieldKey, patch)}
                            onReset={() => resetField(field.fieldKey)}
                            onDelete={field.isCustomField ? () => handleDeleteCustomField(field.fieldKey) : undefined}
                            onSaveToBank={() => handleSaveToBank(field)}
                          />
                        ))}
                      </div>
                    )}
                    <select
                      className={`${selectCls} w-full`}
                      value=""
                      disabled={isPending}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === '_from_bank') {
                          setShowBankPicker(true);
                        } else if (v) {
                          handleAddField(v as CustomFieldType, 'panel_3_above');
                        }
                      }}
                    >
                      <option value="">{isPending ? 'Adding...' : '+ Add field above...'}</option>
                      <option value="short_text">Short Text</option>
                      <option value="long_text">Long Text</option>
                      <option value="repeater">Repeater</option>
                      <option value="date">Date</option>
                      <option value="names">Names</option>
                      <option value="_from_bank">From Field Bank...</option>
                    </select>
                  </div>

                  {/* ── Timeline block indicator ──────────────────── */}
                  <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/50">
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-2 h-2 rounded-full bg-emerald-500" />
                      <span className="text-xs font-semibold text-emerald-700">Timeline Block</span>
                      <span className="text-[10px] text-emerald-500 ml-auto">Auto-positioned</span>
                    </div>
                  </div>

                  {/* ── Below Timeline zone ───────────────────────── */}
                  <div className="rounded-lg border border-neutral-200 p-3 space-y-2">
                    <p className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider">Below Timeline</p>
                    {panelFields.length === 0 ? (
                      <p className="text-[10px] text-neutral-300 py-2 text-center">No fields below the timeline</p>
                    ) : (
                      <div className="space-y-2">
                        {panelFields.map((field) => (
                          <FieldConfigRow
                            key={field.fieldKey}
                            field={field}
                            presetMap={presetMap}
                            allPresets={allTypographyPresets}
                            isExpanded={expandedField === field.fieldKey}
                            onToggle={() => setExpandedField(expandedField === field.fieldKey ? null : field.fieldKey)}
                            onUpdate={(patch) => updateField(field.fieldKey, patch)}
                            onReset={() => resetField(field.fieldKey)}
                            onDelete={field.isCustomField ? () => handleDeleteCustomField(field.fieldKey) : undefined}
                            onSaveToBank={() => handleSaveToBank(field)}
                          />
                        ))}
                      </div>
                    )}
                    <select
                      className={`${selectCls} w-full`}
                      value=""
                      disabled={isPending}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === '_from_bank') {
                          setShowBankPicker(true);
                        } else if (v) {
                          handleAddField(v as CustomFieldType);
                        }
                      }}
                    >
                      <option value="">{isPending ? 'Adding...' : '+ Add field below...'}</option>
                      <option value="short_text">Short Text</option>
                      <option value="long_text">Long Text</option>
                      <option value="repeater">Repeater</option>
                      <option value="date">Date</option>
                      <option value="names">Names</option>
                      <option value="_from_bank">From Field Bank...</option>
                    </select>
                  </div>

                  {/* Removed fields for panel 3 */}
                  {removedPanelFields.length > 0 && (
                    <div className="pt-3 border-t border-dashed border-neutral-200">
                      <p className="text-[10px] text-neutral-400 mb-2">Removed fields</p>
                      <div className="space-y-1">
                        {removedPanelFields.map((f) => (
                          <div key={f.fieldKey} className="flex items-center justify-between px-3 py-2 rounded border border-red-100 bg-red-50/30">
                            <span className="text-xs text-neutral-400 line-through">{f.baseLabel}</span>
                            <button
                              type="button"
                              className="text-[10px] text-blue-600 hover:text-blue-800 transition-colors"
                              onClick={() => updateField(f.fieldKey, { isRemoved: false })}
                            >
                              Restore
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
              {panelFields.length === 0 ? (
                <p className="text-xs text-neutral-400 py-4 text-center">
                  No fields on this panel.
                </p>
              ) : (
                <div className="space-y-2">
                  {panelFields.map((field) => (
                    <FieldConfigRow
                      key={field.fieldKey}
                      field={field}
                      presetMap={presetMap}
                      allPresets={allTypographyPresets}
                      isExpanded={expandedField === field.fieldKey}
                      onToggle={() => setExpandedField(expandedField === field.fieldKey ? null : field.fieldKey)}
                      onUpdate={(patch) => updateField(field.fieldKey, patch)}
                      onReset={() => resetField(field.fieldKey)}
                      onDelete={field.isCustomField ? () => handleDeleteCustomField(field.fieldKey) : undefined}
                      onSaveToBank={() => handleSaveToBank(field)}
                    />
                  ))}
                </div>
              )}

              {/* Removed fields restore list */}
              {removedPanelFields.length > 0 && (
                <div className="mt-3 pt-3 border-t border-dashed border-neutral-200">
                  <p className="text-[10px] text-neutral-400 mb-2">Removed fields</p>
                  <div className="space-y-1">
                    {removedPanelFields.map((f) => (
                      <div key={f.fieldKey} className="flex items-center justify-between px-3 py-2 rounded border border-red-100 bg-red-50/30">
                        <span className="text-xs text-neutral-400 line-through">{f.baseLabel}</span>
                        <button
                          type="button"
                          className="text-[10px] text-blue-600 hover:text-blue-800 transition-colors"
                          onClick={() => updateField(f.fieldKey, { isRemoved: false })}
                        >
                          Restore
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Add field inline */}
              <div className="mt-3 pt-3 border-t border-neutral-100">
                <select
                  className={`${selectCls} w-full`}
                  value=""
                  disabled={isPending}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === '_from_bank') {
                      setShowBankPicker(true);
                    } else if (v) {
                      handleAddField(v as CustomFieldType);
                    }
                  }}
                >
                  <option value="">{isPending ? 'Adding...' : '+ Add field...'}</option>
                  <option value="short_text">Short Text</option>
                  <option value="long_text">Long Text</option>
                  <option value="date">Date</option>
                  <option value="names">Names</option>
                  <option value="_from_bank">From Field Bank...</option>
                </select>
              </div>
              </>
              )}
            </section>

            {showBankPicker && (
              <FieldBankPicker
                onSelect={handleInsertFromBank}
                onClose={() => setShowBankPicker(false)}
              />
            )}

            {/* Save to bank modal */}
            {saveToBankField && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={() => setSaveToBankField(null)}>
                <div className="bg-white rounded-lg shadow-xl border border-neutral-200 p-4 w-full max-w-sm space-y-3" onClick={(e) => e.stopPropagation()}>
                  <h3 className="text-sm font-medium text-neutral-800">Save to Field Bank</h3>
                  <input
                    type="text"
                    className="w-full rounded border border-neutral-300 px-3 py-2 text-sm"
                    placeholder="Name for this saved field"
                    value={saveToBankName}
                    onChange={(e) => setSaveToBankName(e.target.value)}
                    autoFocus
                    onKeyDown={(e) => { if (e.key === 'Enter') confirmSaveToBank(); }}
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" className="text-xs text-neutral-400 hover:text-neutral-600 px-3 py-1.5" onClick={() => setSaveToBankField(null)}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="text-xs bg-neutral-900 text-white px-3 py-1.5 rounded hover:bg-neutral-800 disabled:opacity-40"
                      disabled={!saveToBankName.trim() || saveToBankStatus === 'saving'}
                      onClick={confirmSaveToBank}
                    >
                      {saveToBankStatus === 'saving' ? 'Saving...' : saveToBankStatus === 'saved' ? 'Saved!' : 'Save'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* SKU info */}
            <p className="text-xs text-neutral-400 text-center">
              SKU: {dpi.sku} &middot; {productTemplate.name}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

// =============================================================================
// FIELD CONFIG ROW
// =============================================================================

function FieldConfigRow({
  field,
  presetMap,
  allPresets,
  isExpanded,
  onToggle,
  onUpdate,
  onReset,
  onDelete,
  onSaveToBank,
}: {
  field: FieldEditState;
  presetMap: Map<string, TypographyPreset>;
  allPresets: TypographyPreset[];
  isExpanded?: boolean;
  onToggle?: () => void;
  onUpdate: (patch: Partial<FieldEditState>) => void;
  onReset: () => void;
  onDelete?: () => void;
  onSaveToBank?: () => void;
}) {
  const hasAnyOverride =
    field.label !== null || field.placeholder !== null || field.defaultValue !== null ||
    field.yMm !== null || field.widthPct !== null ||
    field.typoPresetId !== null || field.connectorPresetId !== null ||
    field.fontSizePt !== null || field.isAccentColored !== null ||
    field.connectorIsAccentColored !== null ||
    field.namesSpacingMm !== null || field.strokeWeightPx !== null ||
    field.isHidden !== field.baseIsHidden ||
    field.letterSpacingEm !== null || field.textTransform !== null ||
    field.connectorFontSizePt !== null;

  const isPairedNames = field.fieldType === 'paired_names';
  const isTextarea = field.fieldType === 'textarea';
  const isRepeater = field.fieldType === 'repeater';
  const effectivePresetName = presetMap.get(field.typoPresetId ?? field.baseTypoPresetId)?.name ?? 'Unknown';

  // Repeater data: items + style overrides + columns, all stored in defaultValue JSON
  const repeaterData = useMemo(() => {
    if (!isRepeater) return { items: [], columns: 1, headerStyle: {}, bodyStyle: {} };
    try {
      const raw = JSON.parse(field.defaultValue ?? field.baseDefaultValue ?? '[]');
      if (Array.isArray(raw)) {
        return { items: raw as { header: string; body: string }[], columns: field.repeaterColumns, headerStyle: {} as Record<string, unknown>, bodyStyle: {} as Record<string, unknown> };
      }
      return {
        items: (raw.items ?? []) as { header: string; body: string }[],
        columns: raw.columns ?? field.repeaterColumns ?? 1,
        headerStyle: (raw.headerStyle ?? {}) as Record<string, unknown>,
        bodyStyle: (raw.bodyStyle ?? {}) as Record<string, unknown>,
      };
    } catch {
      return { items: [], columns: field.repeaterColumns ?? 1, headerStyle: {} as Record<string, unknown>, bodyStyle: {} as Record<string, unknown> };
    }
  }, [isRepeater, field.defaultValue, field.baseDefaultValue, field.repeaterColumns]);

  const repeaterItems = repeaterData.items.slice(0, 3);
  const updateRepeaterData = (patch: Partial<typeof repeaterData>) => {
    const next = { ...repeaterData, ...patch };
    onUpdate({
      defaultValue: JSON.stringify({ items: next.items, columns: next.columns, headerStyle: next.headerStyle, bodyStyle: next.bodyStyle }),
      repeaterColumns: next.columns,
    });
  };
  const updateRepeaterItems = (items: { header: string; body: string }[]) => {
    updateRepeaterData({ items });
  };

  // Resolve effective header/body preset for displaying slider defaults
  const headerPreset = useMemo(() => {
    const p = field.repeaterHeaderPresetId ? presetMap.get(field.repeaterHeaderPresetId) : null;
    return p ?? { font_size_pt: 7.5, letter_spacing_em: 0.08, line_height_ratio: 1.3, text_transform: 'uppercase' };
  }, [field.repeaterHeaderPresetId, presetMap]);
  const bodyPreset = useMemo(() => {
    const p = field.repeaterBodyPresetId ? presetMap.get(field.repeaterBodyPresetId) : null;
    return p ?? { font_size_pt: 7, letter_spacing_em: -0.04, line_height_ratio: 1.4, text_transform: 'none' };
  }, [field.repeaterBodyPresetId, presetMap]);

  return (
    <div
      className={`rounded-lg border transition-all duration-300 ${
        field.isHidden
          ? 'border-neutral-100 bg-neutral-50 opacity-60'
          : isExpanded
            ? 'border-neutral-300 bg-white'
            : hasAnyOverride
              ? 'border-blue-200 bg-blue-50/30'
              : 'border-neutral-100'
      }`}
    >
      {/* Header */}
      <button
        type="button"
        className="w-full flex items-center justify-between p-3 text-left"
        onClick={onToggle}
      >
        <div className="flex-1 min-w-0">
          <span className={`text-sm font-medium ${field.isHidden ? 'text-neutral-400 line-through' : 'text-neutral-700'}`}>
            {field.label ?? field.baseLabel}
          </span>
          <span className="text-[10px] text-neutral-300 font-mono ml-2">{field.fieldKey}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {field.isHidden && <span className="text-[10px] text-neutral-400">hidden</span>}
          {!field.isHidden && hasAnyOverride && <span className="text-[10px] text-blue-500">overridden</span>}
          <span className="text-xs text-neutral-300">{effectivePresetName}</span>
          <svg className={`h-3.5 w-3.5 text-neutral-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </button>

      {/* Expanded content */}
      {isExpanded && (
        <div className="px-3 pb-3 space-y-3 border-t border-neutral-100 pt-3">
          {/* Actions */}
          <div className="flex items-center gap-2 justify-end">
            {!field.isCustomField && (
              <>
                <button
                  type="button"
                  className={`text-xs transition-colors ${field.isHidden ? 'text-green-600 hover:text-green-800' : 'text-neutral-400 hover:text-neutral-600'}`}
                  onClick={() => onUpdate({ isHidden: !field.isHidden })}
                >
                  {field.isHidden ? 'Show on this design' : 'Hide on this design'}
                </button>
                <button
                  type="button"
                  className="text-xs text-red-400 hover:text-red-600 transition-colors"
                  onClick={() => onUpdate({ isRemoved: true })}
                >
                  Remove field
                </button>
              </>
            )}
            {field.isCustomField && onDelete && (
              <button
                type="button"
                className="text-xs text-red-400 hover:text-red-600 transition-colors"
                onClick={onDelete}
              >
                Delete field
              </button>
            )}
            {hasAnyOverride && !field.isCustomField && (
              <button type="button" className="text-xs text-blue-600 hover:text-blue-800 transition-colors" onClick={onReset}>
                Reset all
              </button>
            )}
            {onSaveToBank && (
              <button
                type="button"
                className="text-xs text-emerald-600 hover:text-emerald-800 transition-colors"
                onClick={onSaveToBank}
              >
                Save to Bank
              </button>
            )}
          </div>

          {/* Label */}
          <label>
            <span className="block text-[10px] text-neutral-400 mb-0.5">
              Label {field.label !== null && <span className="text-blue-500">(overridden)</span>}
            </span>
            <input
              type="text"
              className={numInputCls}
              value={field.label ?? field.baseLabel}
              onChange={(e) => {
                const v = e.target.value;
                onUpdate({ label: v === field.baseLabel ? null : v });
              }}
            />
          </label>

          {/* Repeater items editor */}
          {isRepeater && (
            <div className="space-y-3">
              {/* Column layout toggle */}
              <p className="text-[10px] text-neutral-400 font-medium uppercase tracking-wider">Items (max 3)</p>
              {repeaterItems.map((item, idx) => (
                <div key={idx} className="p-2 bg-neutral-50 rounded border border-neutral-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-neutral-400 font-medium">Item {idx + 1}</span>
                    {repeaterItems.length > 1 && (
                      <button
                        type="button"
                        className="text-[10px] text-red-400 hover:text-red-600"
                        onClick={() => updateRepeaterItems(repeaterItems.filter((_, i) => i !== idx))}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    className={numInputCls}
                    placeholder="Header..."
                    maxLength={50}
                    value={item.header}
                    onChange={(e) => {
                      const next = [...repeaterItems];
                      next[idx] = { ...next[idx], header: e.target.value };
                      updateRepeaterItems(next);
                    }}
                  />
                  <textarea
                    className={`${numInputCls} resize-y`}
                    rows={2}
                    maxLength={repeaterData.columns === 2 ? 120 : 200}
                    placeholder="Body text... (use Enter for line breaks)"
                    value={item.body}
                    onChange={(e) => {
                      const next = [...repeaterItems];
                      next[idx] = { ...next[idx], body: e.target.value };
                      updateRepeaterItems(next);
                    }}
                  />
                </div>
              ))}
              {repeaterItems.length < 3 && (
                <button
                  type="button"
                  className="w-full py-2 text-xs text-neutral-500 border border-dashed border-neutral-200 rounded-lg hover:bg-neutral-50 transition-colors"
                  onClick={() => updateRepeaterItems([...repeaterItems, { header: 'New Heading', body: 'Description text' }])}
                >
                  + Add item
                </button>
              )}

              {/* ── Header Typography ─────────────────────────────── */}
              <div className="border-t border-neutral-100 pt-3 space-y-2">
                <p className="text-[10px] text-neutral-400 font-medium uppercase tracking-wider">Header Typography</p>
                <label>
                  <span className="block text-[10px] text-neutral-400 mb-0.5">Font preset</span>
                  <select
                    className={selectCls}
                    value={field.repeaterHeaderPresetId ?? ''}
                    onChange={(e) => onUpdate({ repeaterHeaderPresetId: e.target.value || null })}
                  >
                    <option value="">Default (Montserrat 7.5pt uppercase)</option>
                    {allPresets.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} &mdash; {p.font_family} {p.font_size_pt}pt</option>
                    ))}
                  </select>
                </label>
                <SliderControl
                  label="Font size (pt)"
                  value={(repeaterData.headerStyle.fontSizePt as number) ?? headerPreset.font_size_pt}
                  min={4} max={24} step={0.5}
                  baseLabel={repeaterData.headerStyle.fontSizePt == null ? `preset: ${headerPreset.font_size_pt}` : undefined}
                  onChange={(v) => updateRepeaterData({ headerStyle: { ...repeaterData.headerStyle, fontSizePt: v } })}
                />
                <SliderControl
                  label="Stroke weight (px)"
                  value={(repeaterData.headerStyle.strokeWeightPx as number) ?? 0}
                  min={-1} max={2} step={0.05}
                  onChange={(v) => updateRepeaterData({ headerStyle: { ...repeaterData.headerStyle, strokeWeightPx: v } })}
                />
                <SliderControl
                  label="Letter spacing (em)"
                  value={(repeaterData.headerStyle.letterSpacingEm as number) ?? headerPreset.letter_spacing_em}
                  min={-0.1} max={0.5} step={0.01}
                  baseLabel={repeaterData.headerStyle.letterSpacingEm == null ? `preset: ${headerPreset.letter_spacing_em}` : undefined}
                  onChange={(v) => updateRepeaterData({ headerStyle: { ...repeaterData.headerStyle, letterSpacingEm: v } })}
                />
                <SliderControl
                  label="Line spacing"
                  value={(repeaterData.headerStyle.lineHeightRatio as number) ?? headerPreset.line_height_ratio}
                  min={0.8} max={2.5} step={0.05}
                  baseLabel={repeaterData.headerStyle.lineHeightRatio == null ? `preset: ${headerPreset.line_height_ratio}` : undefined}
                  onChange={(v) => updateRepeaterData({ headerStyle: { ...repeaterData.headerStyle, lineHeightRatio: v } })}
                />
                <label className="flex items-center gap-2 text-xs text-neutral-600">
                  <input
                    type="checkbox"
                    className="rounded"
                    checked={((repeaterData.headerStyle.textTransform as string) ?? headerPreset.text_transform) === 'uppercase'}
                    onChange={(e) => updateRepeaterData({ headerStyle: { ...repeaterData.headerStyle, textTransform: e.target.checked ? 'uppercase' : 'none' } })}
                  />
                  All caps
                </label>
                <label className="flex items-center gap-2 py-1">
                  <input
                    type="checkbox"
                    className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900/10"
                    checked={(repeaterData.headerStyle.isAccentColored as boolean) ?? field.isAccentColored ?? field.baseIsAccentColored}
                    onChange={(e) => updateRepeaterData({ headerStyle: { ...repeaterData.headerStyle, isAccentColored: e.target.checked } })}
                  />
                  <span className="text-xs text-neutral-500">Accent colour</span>
                </label>
              </div>

              {/* ── Body Typography ───────────────────────────────── */}
              <div className="border-t border-neutral-100 pt-3 space-y-2">
                <p className="text-[10px] text-neutral-400 font-medium uppercase tracking-wider">Body Typography</p>
                <label>
                  <span className="block text-[10px] text-neutral-400 mb-0.5">Font preset</span>
                  <select
                    className={selectCls}
                    value={field.repeaterBodyPresetId ?? ''}
                    onChange={(e) => onUpdate({ repeaterBodyPresetId: e.target.value || null })}
                  >
                    <option value="">Default (Montserrat 9pt)</option>
                    {allPresets.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} &mdash; {p.font_family} {p.font_size_pt}pt</option>
                    ))}
                  </select>
                </label>
                <SliderControl
                  label="Font size (pt)"
                  value={(repeaterData.bodyStyle.fontSizePt as number) ?? bodyPreset.font_size_pt}
                  min={4} max={20} step={0.5}
                  baseLabel={repeaterData.bodyStyle.fontSizePt == null ? `preset: ${bodyPreset.font_size_pt}` : undefined}
                  onChange={(v) => updateRepeaterData({ bodyStyle: { ...repeaterData.bodyStyle, fontSizePt: v } })}
                />
                <span className="block text-[10px] text-neutral-300 -mt-1">Body text wraps to new lines instead of shrinking</span>
                <SliderControl
                  label="Stroke weight (px)"
                  value={(repeaterData.bodyStyle.strokeWeightPx as number) ?? 0}
                  min={-1} max={2} step={0.05}
                  onChange={(v) => updateRepeaterData({ bodyStyle: { ...repeaterData.bodyStyle, strokeWeightPx: v } })}
                />
                <SliderControl
                  label="Letter spacing (em)"
                  value={(repeaterData.bodyStyle.letterSpacingEm as number) ?? bodyPreset.letter_spacing_em}
                  min={-0.1} max={0.5} step={0.01}
                  baseLabel={repeaterData.bodyStyle.letterSpacingEm == null ? `preset: ${bodyPreset.letter_spacing_em}` : undefined}
                  onChange={(v) => updateRepeaterData({ bodyStyle: { ...repeaterData.bodyStyle, letterSpacingEm: v } })}
                />
                <SliderControl
                  label="Line spacing"
                  value={(repeaterData.bodyStyle.lineHeightRatio as number) ?? bodyPreset.line_height_ratio}
                  min={0.8} max={2.5} step={0.05}
                  baseLabel={repeaterData.bodyStyle.lineHeightRatio == null ? `preset: ${bodyPreset.line_height_ratio}` : undefined}
                  onChange={(v) => updateRepeaterData({ bodyStyle: { ...repeaterData.bodyStyle, lineHeightRatio: v } })}
                />
                <label className="flex items-center gap-2 text-xs text-neutral-600">
                  <input
                    type="checkbox"
                    className="rounded"
                    checked={((repeaterData.bodyStyle.textTransform as string) ?? bodyPreset.text_transform) === 'uppercase'}
                    onChange={(e) => updateRepeaterData({ bodyStyle: { ...repeaterData.bodyStyle, textTransform: e.target.checked ? 'uppercase' : 'none' } })}
                  />
                  All caps
                </label>
              </div>
            </div>
          )}

          {/* Default text (not for repeaters) */}
          {!isRepeater && (isPairedNames ? (
            <PairedNamesDefaultInput
              value={field.defaultValue ?? field.baseDefaultValue ?? field.placeholder ?? field.basePlaceholder ?? ''}
              onChange={(v) => {
                const base = field.baseDefaultValue ?? field.basePlaceholder;
                onUpdate({ defaultValue: v === base ? null : v, placeholder: v === base ? null : v });
              }}
            />
          ) : isTextarea ? (
            <label>
              <span className="block text-[10px] text-neutral-400 mb-0.5">
                Default text {field.defaultValue !== null && <span className="text-blue-500">(overridden)</span>}
              </span>
              <textarea
                className={numInputCls}
                rows={4}
                value={field.defaultValue ?? field.baseDefaultValue ?? field.placeholder ?? field.basePlaceholder ?? ''}
                placeholder="Preview text when empty..."
                onChange={(e) => {
                  const v = e.target.value || null;
                  const base = field.baseDefaultValue ?? field.basePlaceholder;
                  const isBase = v === base;
                  onUpdate({ defaultValue: isBase ? null : v, placeholder: isBase ? null : v });
                }}
              />
            </label>
          ) : field.fieldType === 'date' ? (
            <label>
              <span className="block text-[10px] text-neutral-400 mb-0.5">
                Default date {field.defaultValue !== null && <span className="text-blue-500">(overridden)</span>}
              </span>
              <input
                type="date"
                className={numInputCls}
                value={field.defaultValue ?? field.baseDefaultValue ?? ''}
                onChange={(e) => {
                  const v = e.target.value || null;
                  const base = field.baseDefaultValue;
                  const isBase = v === base;
                  onUpdate({ defaultValue: isBase ? null : v, placeholder: isBase ? null : v });
                }}
              />
            </label>
          ) : (
            <label>
              <span className="block text-[10px] text-neutral-400 mb-0.5">
                Default text {field.defaultValue !== null && <span className="text-blue-500">(overridden)</span>}
              </span>
              <input
                type="text"
                className={numInputCls}
                value={field.defaultValue ?? field.baseDefaultValue ?? field.placeholder ?? field.basePlaceholder ?? ''}
                placeholder="Preview text when empty..."
                onChange={(e) => {
                  const v = e.target.value || null;
                  const base = field.baseDefaultValue ?? field.basePlaceholder;
                  const isBase = v === base;
                  onUpdate({ defaultValue: isBase ? null : v, placeholder: isBase ? null : v });
                }}
              />
            </label>
          ))}

          {/* Stroke weight (not for repeaters — they have their own controls) */}
          {!isRepeater && (
            <SliderControl
              label="Stroke weight (px)"
              value={field.strokeWeightPx ?? field.baseStrokeWeightPx}
              min={-1} max={2} step={0.05}
              baseLabel={field.strokeWeightPx === null ? `base: ${field.baseStrokeWeightPx}` : undefined}
              onChange={(v) => onUpdate({ strokeWeightPx: v === field.baseStrokeWeightPx ? null : v })}
            />
          )}

          {/* Accent colour (not for repeaters — handled in repeater section) */}
          {!isRepeater && (
            <label className="flex items-center gap-2 py-1">
              <input
                type="checkbox"
                className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900/10"
                checked={field.isAccentColored ?? field.baseIsAccentColored}
                onChange={(e) => {
                  const v = e.target.checked;
                  onUpdate({ isAccentColored: v === field.baseIsAccentColored ? null : v });
                }}
              />
              <span className="text-xs text-neutral-500">Use accent colour</span>
            </label>
          )}

          {/* Connector accent (paired_names) */}
          {isPairedNames && (
            <label className="flex items-center gap-2 py-1">
              <input
                type="checkbox"
                className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900/10"
                checked={field.connectorIsAccentColored ?? field.baseConnectorIsAccentColored}
                onChange={(e) => {
                  const v = e.target.checked;
                  onUpdate({ connectorIsAccentColored: v === field.baseConnectorIsAccentColored ? null : v });
                }}
              />
              <span className="text-xs text-neutral-500">Connector uses accent colour</span>
            </label>
          )}

          {/* Names on one line (paired_names) */}
          {isPairedNames && (
            <label className="flex items-center gap-2 py-1">
              <input
                type="checkbox"
                className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900/10"
                checked={field.namesOnOneLine}
                onChange={(e) => onUpdate({ namesOnOneLine: e.target.checked })}
              />
              <span className="text-xs text-neutral-500">Names on one line</span>
            </label>
          )}

          {/* Required */}
          <label className="flex items-center gap-2 py-1">
            <input
              type="checkbox"
              className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900/10"
              checked={field.isRequired}
              onChange={(e) => onUpdate({ isRequired: e.target.checked })}
            />
            <span className="text-xs text-neutral-500">Required field</span>
          </label>

          {/* Typography (not for repeaters — they have header/body presets above) */}
          {!isRepeater && (
          <div className="space-y-3 border-t border-neutral-100 pt-3">
            <p className="text-[10px] text-neutral-400 font-medium uppercase tracking-wider">Typography</p>

            {/* Font preset */}
            <label>
              <span className="block text-xs text-neutral-400 mb-0.5">
                Font preset
                {field.typoPresetId === null && (
                  <span className="text-neutral-300 ml-1">(inherited: {presetMap.get(field.baseTypoPresetId)?.name})</span>
                )}
              </span>
              <select
                className={selectCls}
                value={field.typoPresetId ?? ''}
                onChange={(e) => onUpdate({ typoPresetId: e.target.value || null })}
              >
                <option value="">Inherit from template</option>
                {allPresets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} &mdash; {p.font_family} {p.font_size_pt}pt
                  </option>
                ))}
              </select>
            </label>

            {/* Connector preset (paired_names) */}
            {isPairedNames && (
              <label>
                <span className="block text-xs text-neutral-400 mb-0.5">
                  Connector preset
                  {field.connectorPresetId === null && field.baseConnectorPresetId && (
                    <span className="text-neutral-300 ml-1">(inherited: {presetMap.get(field.baseConnectorPresetId)?.name})</span>
                  )}
                </span>
                <select
                  className={selectCls}
                  value={field.connectorPresetId ?? ''}
                  onChange={(e) => onUpdate({ connectorPresetId: e.target.value || null })}
                >
                  <option value="">Inherit from template</option>
                  {allPresets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} &mdash; {p.font_family} {p.font_size_pt}pt
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Font size */}
            <SliderControl
              label="Font size (pt)"
              value={field.fontSizePt ?? field.baseFontSizePt ?? 12}
              min={6} max={100} step={0.5}
              baseLabel={field.fontSizePt === null && field.baseFontSizePt !== null ? `base: ${field.baseFontSizePt}` : undefined}
              onChange={(v) => onUpdate({ fontSizePt: v })}
            />
            <span className="block text-[10px] text-neutral-300 -mt-1">Auto-shrinks up to 20% for long text</span>

            {/* Letter spacing */}
            <SliderControl
              label="Letter spacing (em)"
              value={field.letterSpacingEm ?? field.baseLetterSpacingEm}
              min={-0.1} max={0.5} step={0.01}
              baseLabel={field.letterSpacingEm === null ? `base: ${field.baseLetterSpacingEm}` : undefined}
              onChange={(v) => onUpdate({ letterSpacingEm: v === field.baseLetterSpacingEm ? null : v })}
            />

            {/* All caps */}
            <label className="flex items-center gap-2 text-xs text-neutral-600">
              <input
                type="checkbox"
                className="rounded"
                checked={(field.textTransform ?? field.baseTextTransform) === 'uppercase'}
                onChange={(e) => {
                  const newVal = e.target.checked ? 'uppercase' : 'none';
                  onUpdate({ textTransform: newVal === field.baseTextTransform ? null : newVal });
                }}
              />
              All caps
            </label>

            {/* Names line spacing + connector font size (paired_names) */}
            {isPairedNames && (
              <>
                <SliderControl
                  label="Names line spacing (mm)"
                  value={field.namesSpacingMm ?? field.baseNamesSpacingMm ?? 0.5}
                  min={-10} max={10} step={0.1}
                  baseLabel={field.namesSpacingMm === null && field.baseNamesSpacingMm !== null ? `base: ${field.baseNamesSpacingMm}` : undefined}
                  onChange={(v) => onUpdate({ namesSpacingMm: v })}
                />
                <SliderControl
                  label="Connector (&) font size (pt)"
                  value={field.connectorFontSizePt ?? field.baseConnectorFontSizePt ?? (field.fontSizePt ?? field.baseFontSizePt ?? 12)}
                  min={4} max={80} step={0.5}
                  baseLabel={field.connectorFontSizePt === null ? 'auto (scales with names)' : undefined}
                  onChange={(v) => onUpdate({ connectorFontSizePt: v })}
                />
                {field.connectorFontSizePt !== null && (
                  <button
                    type="button"
                    className="text-[10px] text-blue-500 hover:text-blue-700 -mt-2"
                    onClick={() => onUpdate({ connectorFontSizePt: null })}
                  >
                    Reset to auto
                  </button>
                )}
              </>
            )}
          </div>
          )}
        </div>
      )}
    </div>
  );
}


// =============================================================================
// SLIDER CONTROL
// =============================================================================

function SliderControl({
  label,
  value,
  min,
  max,
  step = 1,
  baseLabel,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  baseLabel?: string;
  onChange: (v: number) => void;
}) {
  const displayValue = Number(value.toFixed(step < 1 ? 2 : 1));
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <span className="text-xs text-neutral-500">
          {label}
          {baseLabel && <span className="text-neutral-300 ml-1">{baseLabel}</span>}
        </span>
        <span className="text-xs font-mono text-neutral-700 tabular-nums">{displayValue}</span>
      </div>
      <input
        type="range"
        className="w-full accent-neutral-700"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
}

// =============================================================================
// PAIRED NAMES INPUT
// =============================================================================

function PairedNamesDefaultInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  // Parse initial values — handle both "Name1 & Name2" strings and JSON objects
  const [name1, setName1] = useState(() => {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && 'name1' in parsed) return parsed.name1 ?? '';
    } catch {}
    const parts = value.split(/\s*&\s*/);
    return parts[0] ?? '';
  });
  const [name2, setName2] = useState(() => {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && 'name2' in parsed) return parsed.name2 ?? '';
    } catch {}
    const parts = value.split(/\s*&\s*/);
    return parts[1] ?? '';
  });

  return (
    <div>
      <span className="block text-[10px] text-neutral-400 mb-0.5">Default names</span>
      <div className="flex items-center gap-2">
        <input
          type="text"
          className={numInputCls}
          value={name1}
          placeholder="Name 1"
          onChange={(e) => {
            setName1(e.target.value);
            onChange(`${e.target.value} & ${name2}`);
          }}
        />
        <span className="text-xs text-neutral-300">&</span>
        <input
          type="text"
          className={numInputCls}
          value={name2}
          placeholder="Name 2"
          onChange={(e) => {
            setName2(e.target.value);
            onChange(`${name1} & ${e.target.value}`);
          }}
        />
      </div>
    </div>
  );
}

// =============================================================================
// DRAGGABLE CONCERTINA PREVIEW — drag handle moves text on active panel
// =============================================================================

function DraggableConcertinaPreview({
  effectiveState,
  resolvedLayout,
  activePanel,
  panelYOffsets,
  panelBoundaries,
  onDragY,
  onFieldClick,
}: {
  effectiveState: ReturnType<typeof buildEffectiveTemplateState>;
  resolvedLayout: Awaited<ReturnType<typeof resolveConcertinaLayout>> | null;
  activePanel: string;
  panelYOffsets: Record<string, number>;
  panelBoundaries: Record<string, { maxHeightPct: number; maxWidthPct: number }>;
  onDragY: (deltaMm: number) => void;
  onFieldClick?: (fieldKey: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<number | null>(null);
  const onDragYRef = useRef(onDragY);
  onDragYRef.current = onDragY;

  const cardHeight = effectiveState.product_template.height_mm;

  // Panel positioning (each panel is 25% of the card height)
  // Map sub-sections (e.g. panel_3_above) to their parent panel for thumb positioning
  const effectivePanelKey = activePanel.startsWith('panel_3') ? 'panel_3' : activePanel;
  const panelIndex = Math.max(0, PANELS.findIndex((p) => p.key === effectivePanelKey));
  const panelTopPct = (panelIndex * 25);

  // Scroll to active panel when tab changes
  useEffect(() => {
    if (!containerRef.current) return;
    const previewEl = containerRef.current;
    const scrollParent = previewEl.closest('.overflow-y-auto, .overflow-auto') ?? window;
    const previewRect = previewEl.getBoundingClientRect();
    const panelTopInPreview = previewRect.height * (panelIndex / 4);
    const targetScrollY = previewRect.top + window.scrollY + panelTopInPreview - 80;
    window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
  }, [activePanel, panelIndex]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    dragStart.current = e.clientY;

    const handleMouseMove = (ev: MouseEvent) => {
      if (dragStart.current === null || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const deltaY = ev.clientY - dragStart.current;
      // Convert pixel delta to mm, scoped to card height
      const deltaMm = (deltaY / rect.height) * cardHeight;
      if (Math.abs(deltaMm) >= 0.5) {
        onDragYRef.current(deltaMm);
        dragStart.current = ev.clientY;
      }
    };

    const handleMouseUp = () => {
      dragStart.current = null;
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }, [cardHeight]);

  const panelLabel = PANEL_TABS.find((t) => t.key === activePanel)?.label ?? 'panel';

  return (
    <>
      <div className="flex gap-2 items-start">
        <div ref={containerRef} className="flex-1 min-w-0">
          {resolvedLayout ? (
            <ConcertinaPreview
              productTemplate={effectiveState.product_template}
              resolvedLayout={resolvedLayout}
              showPanelOverlays={true}
              showPanelLabels={false}
              showSafeZones={false}
              panelYOffsets={panelYOffsets}
              activePanel={activePanel}
              panelBoundaries={panelBoundaries}
              onFieldClick={onFieldClick}
            />
          ) : (
            <div className="aspect-[148/420] bg-neutral-100 rounded-lg animate-pulse" />
          )}
        </div>
        {/* Drag handle — scrollbar-style track alongside the preview */}
        <div className="relative w-5 shrink-0 self-stretch">
          {/* Track background */}
          <div className="absolute inset-0 rounded-full bg-neutral-200/80 border border-neutral-300/50" />
          {/* Thumb — positioned at active panel */}
          <div
            className="absolute left-0 w-full transition-[top] duration-300 cursor-ns-resize"
            style={{
              top: `${panelTopPct}%`,
              height: '25%',
            }}
            onMouseDown={handleMouseDown}
            title={`Drag to move ${panelLabel} text up or down`}
          >
            <div className="w-full h-full rounded-full bg-neutral-400 hover:bg-neutral-500 active:bg-neutral-600 shadow-sm transition-colors flex items-center justify-center">
              <div className="flex flex-col gap-[2px] items-center">
                <div className="w-2.5 h-[1.5px] rounded-full bg-white/70" />
                <div className="w-2.5 h-[1.5px] rounded-full bg-white/70" />
                <div className="w-2.5 h-[1.5px] rounded-full bg-white/70" />
              </div>
            </div>
          </div>
        </div>
      </div>
      <p className="text-center text-[10px] text-neutral-400 mt-2">
        Drag the handle to move {panelLabel.toLowerCase()} text up or down
      </p>
    </>
  );
}

// =============================================================================
// HELPERS
// =============================================================================

function buildPreviewValues(fieldEdits: FieldEditState[]): CustomerFieldValues {
  const values: CustomerFieldValues = { ...CONCERTINA_PREVIEW_VALUES };
  for (const field of fieldEdits) {
    // Only override if there's an explicit default value (not just a placeholder)
    // when the preview constant already provides a value for this key
    const hasExplicitDefault = !!(field.defaultValue ?? field.baseDefaultValue);
    const defaultText = hasExplicitDefault
      ? (field.defaultValue ?? field.baseDefaultValue)
      : (field.placeholder ?? field.basePlaceholder);
    if (!defaultText) continue;
    // Skip placeholder-only overrides for keys already in preview constants
    if (!hasExplicitDefault && field.fieldKey in CONCERTINA_PREVIEW_VALUES) continue;

    if (field.fieldType === 'paired_names') {
      // Handle JSON default values (e.g. {"name1":"...","name2":"...","connector":"..."})
      try {
        const parsed = JSON.parse(defaultText);
        if (parsed && typeof parsed === 'object' && 'name1' in parsed) {
          values[field.fieldKey] = { name1: parsed.name1 ?? '', name2: parsed.name2 ?? '', connector: parsed.connector || '&' };
          continue;
        }
      } catch {}
      // Fallback: "Name1 & Name2" string format
      const parts = defaultText.split(/\s*&\s*/);
      if (parts.length >= 2) {
        values[field.fieldKey] = { name1: parts[0], name2: parts[1], connector: '&' };
      }
    } else {
      values[field.fieldKey] = defaultText;
    }
  }
  return values;
}
