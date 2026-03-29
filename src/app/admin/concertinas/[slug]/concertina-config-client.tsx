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
} from '@/lib/types/schema';
import { buildEffectiveTemplateState } from '@/lib/engine/merge-overrides';
import { resolveConcertinaLayout } from '@/lib/engine/resolve-concertina-layout';
import { ConcertinaPreview } from '@/components/concertina-preview';
import { PANELS } from '@/lib/engine/concertina-config';
import { saveDesignConfig, type FieldOverrideUpdate } from '@/app/admin/designs/[slug]/actions';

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
  namesOnOneLine: boolean;
  letterSpacingEm: number | null;
  baseLetterSpacingEm: number;
  textTransform: string | null;
  baseTextTransform: string;
  connectorFontSizePt: number | null;
  baseConnectorFontSizePt: number | null;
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
  venue_name: 'Hedingham Castle',
  venue_address: 'Castle Lane\nHalstead\nEssex CO9 3LS',
  wording_heading: 'Together with their families',
  wording_body:
    'Charlotte Rose Smith and William James Brown\nrequest the pleasure of your company\nat their wedding celebration\non Saturday, the twenty-first of June\ntwo thousand and twenty-seven',
  guest_info_heading: 'Guest Information',
  guest_info_col1: 'Please let us know of any\ndietary requirements',
  guest_info_col2: 'Free parking is available\nat the venue',
  rsvp_heading: 'RSVP',
  rsvp_date: 'Please respond by 1st May 2027',
  timeline_title_0: 'Ceremony', timeline_time_0: '2:00 PM', timeline_icon_0: 'church',
  timeline_title_1: 'Drinks Reception', timeline_time_1: '3:00 PM', timeline_icon_1: 'champagne',
  timeline_title_2: 'Wedding Breakfast', timeline_time_2: '5:00 PM', timeline_icon_2: 'dinner',
  timeline_title_3: 'First Dance', timeline_time_3: '8:00 PM', timeline_icon_3: 'dancing',
  timeline_title_4: 'Carriages', timeline_time_4: '11:00 PM', timeline_icon_4: 'car',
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
}: ConcertinaConfigClientProps) {
  const [isPending, startTransition] = useTransition();
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [activePanel, setActivePanel] = useState<string>('panel_2');
  const [expandedField, setExpandedField] = useState<string | null>(null);

  // Global settings state
  const [artworkUrl, setArtworkUrl] = useState(cardFrontUrl);
  const [thumbnailUrl, setThumbnailUrl] = useState(dpi.preview_image_url ?? '');
  const [defaultSwatchId, setDefaultSwatchId] = useState(dpi.default_accent_swatch_id ?? swatches[0]?.id ?? '');
  const [maxContentHeightPct, setMaxContentHeightPct] = useState(dpi.max_content_height_pct ?? 60);
  const [maxContentWidthPct, setMaxContentWidthPct] = useState(dpi.max_content_width_pct ?? 90);
  const [contentGapMm, setContentGapMm] = useState(dpi.content_gap_mm ?? 5);

  const defaultSwatch = swatches.find((s) => s.id === defaultSwatchId) ?? swatches[0];

  // Per-panel Y offset for code-computed panels (timeline, RSVP)
  const [panelYOffsets, setPanelYOffsets] = useState<Record<string, number>>({
    panel_1: 0, panel_2: 0, panel_3: 0, panel_4: 0,
  });

  // Date format toggle (DD.MM.YY vs MM/DD/YY)
  const dateField = baseFields.find((f) => f.field_key === 'event_date');
  const [dateFormat, setDateFormat] = useState<string>(dateField?.display_format ?? 'DD.MM.YY');

  const presetMap = useMemo(
    () => new Map([...typographyPresets, ...allTypographyPresets].map((p) => [p.id, p])),
    [typographyPresets, allTypographyPresets],
  );

  // Per-field override state
  const [fieldEdits, setFieldEdits] = useState<FieldEditState[]>(() =>
    baseFields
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
          namesOnOneLine: ov?.names_on_one_line ?? field.names_on_one_line ?? false,
          letterSpacingEm: ov?.letter_spacing_em ?? null,
          baseLetterSpacingEm: preset?.letter_spacing_em ?? 0,
          textTransform: ov?.text_transform ?? null,
          baseTextTransform: preset?.text_transform ?? 'none',
          connectorFontSizePt: ov?.connector_font_size_pt ?? null,
          baseConnectorFontSizePt: null,
        };
      }),
  );

  // Build working overrides for live preview
  const workingOverrides: DPIFieldOverride[] = useMemo(
    () =>
      fieldEdits.map((f) => ({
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
      }),
    [workingOverrides, productTemplate, baseFields, baseZones, baseAssetSlots, baseAccentRules, zoneOverrides, placedAssets, typographyPresets, allTypographyPresets, defaultSwatch],
  );

  // Resolve concertina layout for preview
  const [resolvedLayout, setResolvedLayout] = useState<Awaited<ReturnType<typeof resolveConcertinaLayout>> | null>(null);

  // Re-resolve layout when effective state changes
  useMemo(() => {
    const previewValues = buildPreviewValues(fieldEdits);
    resolveConcertinaLayout(effectiveState, previewValues, swatches[0]?.hex_value ?? null)
      .then(setResolvedLayout)
      .catch(() => {});
  }, [effectiveState, fieldEdits, swatches]);

  // Field update handler
  const updateField = (fieldKey: string, patch: Partial<FieldEditState>) => {
    setFieldEdits((prev) =>
      prev.map((f) => (f.fieldKey === fieldKey ? { ...f, ...patch } : f)),
    );
    setSaveStatus('idle');
  };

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
    const overrideUpdates: FieldOverrideUpdate[] = fieldEdits.map((f) => ({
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
      namesOnOneLine: f.namesOnOneLine ? true : null,
      namesLineSpacingMm: f.namesSpacingMm,
      strokeWeightPx: f.strokeWeightPx,
      letterSpacingEm: f.letterSpacingEm,
      textTransform: f.textTransform,
      connectorFontSizePt: f.connectorFontSizePt,
    }));

    startTransition(async () => {
      const result = await saveDesignConfig({
        dpiId: dpi.id,
        cardFrontUrl: artworkUrl,
        thumbnailUrl,
        defaultAccentSwatchId: defaultSwatchId || null,
        maxContentHeightPct,
        maxContentWidthPct,
        contentGapMm,
        fieldOverrides: overrideUpdates,
      });
      setSaveStatus(result.success ? 'saved' : 'error');
    });
  };

  // Filter fields for active panel
  const panelFields = fieldEdits.filter((f) => f.section === activePanel);

  return (
    <div className="min-h-screen bg-neutral-50">
      <main className="max-w-6xl mx-auto px-4 py-6">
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

        {/* Two-column layout */}
        <div className="grid grid-cols-[minmax(260px,1fr)_minmax(340px,1.2fr)] gap-6 items-start">
          {/* LEFT: Preview with drag handle */}
          <div className="sticky top-16">
            <DraggableConcertinaPreview
              effectiveState={effectiveState}
              resolvedLayout={resolvedLayout}
              activePanel={activePanel}
              panelYOffsets={panelYOffsets}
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

          {/* RIGHT: Config panels */}
          <div className="space-y-4">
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

            {/* Text Area Limit */}
            <section className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3">
              <h2 className="text-sm font-semibold text-neutral-700">Text Area Limit</h2>
              <SliderControl
                label="Max content height (%)"
                value={maxContentHeightPct}
                min={30} max={90} step={1}
                onChange={(v) => { setMaxContentHeightPct(v); setSaveStatus('idle'); }}
              />
              <SliderControl
                label="Max content width (%)"
                value={maxContentWidthPct}
                min={30} max={100} step={1}
                onChange={(v) => { setMaxContentWidthPct(v); setSaveStatus('idle'); }}
              />
              <SliderControl
                label="Field gap (mm)"
                value={contentGapMm}
                min={1} max={10} step={0.5}
                onChange={(v) => { setContentGapMm(v); setSaveStatus('idle'); }}
              />
              <p className="text-[10px] text-neutral-400">
                Text auto-shrinks up to 25% if it exceeds these boundaries. A warning appears if shrinking is not enough.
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
                  Cover Date &amp; Venue
                </h2>
                <p className="text-[10px] text-neutral-400">
                  Date and venue display as a single line: <span className="font-mono">{dateFormat === 'DD.MM.YY' ? '21.06.27' : '06/21/27'} | Venue Name</span>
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

            {/* Field Configuration */}
            <section className="bg-white rounded-lg border border-neutral-200 p-4">
              <h2 className="text-xs font-semibold text-neutral-500 uppercase tracking-wider mb-3">
                Field Configuration
              </h2>
              <p className="text-[10px] text-neutral-400 mb-4">
                Per-design overrides. Empty = inherited from base template.
              </p>

              {panelFields.length === 0 ? (
                <p className="text-xs text-neutral-400 py-4 text-center">
                  {activePanel === 'panel_3'
                    ? 'Timeline fields are code-generated. Configure via timeline engine settings.'
                    : activePanel === 'panel_4'
                      ? 'RSVP fields are code-generated. Configure via RSVP engine settings.'
                      : 'No fields on this panel.'}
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
                    />
                  ))}
                </div>
              )}
            </section>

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
}: {
  field: FieldEditState;
  presetMap: Map<string, TypographyPreset>;
  allPresets: TypographyPreset[];
  isExpanded?: boolean;
  onToggle?: () => void;
  onUpdate: (patch: Partial<FieldEditState>) => void;
  onReset: () => void;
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
  const effectivePresetName = presetMap.get(field.typoPresetId ?? field.baseTypoPresetId)?.name ?? 'Unknown';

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
            <button
              type="button"
              className={`text-xs transition-colors ${field.isHidden ? 'text-green-600 hover:text-green-800' : 'text-neutral-400 hover:text-neutral-600'}`}
              onClick={() => onUpdate({ isHidden: !field.isHidden })}
            >
              {field.isHidden ? 'Show on this design' : 'Hide on this design'}
            </button>
            {hasAnyOverride && (
              <button type="button" className="text-xs text-blue-600 hover:text-blue-800 transition-colors" onClick={onReset}>
                Reset all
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

          {/* Default text */}
          {isPairedNames ? (
            <PairedNamesDefaultInput
              value={field.defaultValue ?? field.baseDefaultValue ?? field.placeholder ?? field.basePlaceholder ?? ''}
              onChange={(v) => {
                const base = field.baseDefaultValue ?? field.basePlaceholder;
                onUpdate({ defaultValue: v === base ? null : v, placeholder: v === base ? null : v });
              }}
            />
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
          )}

          {/* Stroke weight */}
          <SliderControl
            label="Stroke weight (px)"
            value={field.strokeWeightPx ?? field.baseStrokeWeightPx}
            min={0} max={2} step={0.1}
            baseLabel={field.strokeWeightPx === null ? `base: ${field.baseStrokeWeightPx}` : undefined}
            onChange={(v) => onUpdate({ strokeWeightPx: v === field.baseStrokeWeightPx ? null : v })}
          />

          {/* Accent colour */}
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

          {/* Typography */}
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
  const parts = value.split(/\s*&\s*/);
  const name1 = parts[0] ?? '';
  const name2 = parts[1] ?? '';

  return (
    <div>
      <span className="block text-[10px] text-neutral-400 mb-0.5">Default names</span>
      <div className="flex items-center gap-2">
        <input
          type="text"
          className={numInputCls}
          value={name1}
          placeholder="Name 1"
          onChange={(e) => onChange(`${e.target.value} & ${name2}`)}
        />
        <span className="text-xs text-neutral-300">&</span>
        <input
          type="text"
          className={numInputCls}
          value={name2}
          placeholder="Name 2"
          onChange={(e) => onChange(`${name1} & ${e.target.value}`)}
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
  onDragY,
}: {
  effectiveState: ReturnType<typeof buildEffectiveTemplateState>;
  resolvedLayout: Awaited<ReturnType<typeof resolveConcertinaLayout>> | null;
  activePanel: string;
  panelYOffsets: Record<string, number>;
  onDragY: (deltaMm: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<number | null>(null);
  const onDragYRef = useRef(onDragY);
  onDragYRef.current = onDragY;

  const cardHeight = effectiveState.product_template.height_mm;

  // Panel positioning (each panel is 25% of the card height)
  const panelIndex = PANELS.findIndex((p) => p.key === activePanel);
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
      <div className="relative flex gap-2 items-start">
        <div ref={containerRef} className="flex-1">
          {resolvedLayout ? (
            <ConcertinaPreview
              productTemplate={effectiveState.product_template}
              resolvedLayout={resolvedLayout}
              showPanelOverlays={true}
              showSafeZones={false}
              panelYOffsets={panelYOffsets}
            />
          ) : (
            <div className="aspect-[148/420] bg-neutral-100 rounded-lg animate-pulse" />
          )}
        </div>
        {/* Drag handle — positioned alongside the active panel */}
        <div className="absolute right-0 w-4 shrink-0 transition-all duration-300"
          style={{
            top: `${panelTopPct}%`,
            height: '25%',
          }}
        >
          <div
            className="w-full h-full rounded-full bg-neutral-200 cursor-ns-resize flex items-center justify-center hover:bg-neutral-300 transition-colors"
            onMouseDown={handleMouseDown}
            title={`Drag to move ${panelLabel} text up or down`}
          >
            <div className="w-1 h-8 rounded-full bg-neutral-400" />
          </div>
        </div>
      </div>
      <p className="text-center text-[10px] text-neutral-300 mt-2">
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
    const defaultText = field.defaultValue ?? field.baseDefaultValue ?? field.placeholder ?? field.basePlaceholder;
    if (!defaultText) continue;

    if (field.fieldType === 'paired_names') {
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
