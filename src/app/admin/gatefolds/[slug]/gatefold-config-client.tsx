'use client';

import { useState, useMemo, useTransition, useCallback, useEffect } from 'react';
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
  ResolvedLayout,
} from '@/lib/types/schema';
import { buildEffectiveTemplateState } from '@/lib/engine/merge-overrides';
import { resolveGatefoldLayout } from '@/lib/engine/resolve-gatefold-layout';
import { GatefoldPreview, type GatefoldSide } from '@/components/gatefold-preview';
import { GATEFOLD_PANELS } from '@/lib/engine/gatefold-config';
import { TimelineEditor } from '@/components/timeline-editor';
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
  label: string | null;
  sortOrder: number;
  baseYMm: number;
  baseWidthPct: number;
  yMm: number | null;
  widthPct: number | null;
  baseTypoPresetId: string;
  typoPresetId: string | null;
  fontSizePt: number | null;
  baseFontSizePt: number | null;
  isAccentColored: boolean | null;
  baseIsAccentColored: boolean;
  strokeWeightPx: number | null;
  baseStrokeWeightPx: number;
  isHidden: boolean;
  baseIsHidden: boolean;
  letterSpacingEm: number | null;
  baseLetterSpacingEm: number;
}

const GATEFOLD_TABS = [
  { key: 'front', label: 'Front' },
  { key: 'inside_left', label: 'Inside Left' },
  { key: 'inside_centre', label: 'Inside Centre' },
  { key: 'inside_right', label: 'Inside Right' },
] as const;

const GATEFOLD_PREVIEW_VALUES: CustomerFieldValues = {
  couple_names: { name1: 'Charlotte', name2: 'William', connector: '&' },
  event_date: '2027-06-21',
  venue_name: 'Kent, UK',
  tagline: "We're getting married!",
  wording_heading: 'Together with their families',
  wording_names: { name1: 'Charlotte', name2: 'William', connector: '&' },
  wording_body:
    'Charlotte Rose Smith\nand William James Brown\nrequest the pleasure of your company\nat their wedding celebration\non Saturday, the twenty-first of June\ntwo thousand and twenty-seven\nat The Grand Hall, Kent',
  guest_section_heading: 'Guest Information',
  guest_info_header_0: 'Dress Code',
  guest_info_body_0: 'Black tie optional',
  guest_info_header_1: 'Dietary',
  guest_info_body_1: 'Please let us know of any\ndietary requirements',
  guest_info_header_2: 'Transport',
  guest_info_body_2: 'Free parking is available\nat the venue',
  show_timeline: 'true',
  timeline_title_0: 'Ceremony', timeline_time_0: '2:00 PM', timeline_icon_0: 'Church-Ceremony',
  timeline_title_1: 'Drinks', timeline_time_1: '3:00 PM', timeline_icon_1: 'ChampagneToast-Reception',
  timeline_title_2: 'Dinner', timeline_time_2: '5:00 PM', timeline_icon_2: 'PlaceSetting-Dinner',
  timeline_title_3: 'First Dance', timeline_time_3: '8:00 PM', timeline_icon_3: 'CoupleDancing-FirstDance',
  timeline_title_4: 'Cake', timeline_time_4: '8:30 PM', timeline_icon_4: 'TieredCake-Reception',
  timeline_title_5: 'Party', timeline_time_5: '9:00 PM', timeline_icon_5: 'PartyPopper-Celebration',
};

const numInputCls = 'w-full rounded border border-neutral-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900/10';
const selectCls = 'w-full rounded border border-neutral-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900/10';

// =============================================================================
// COMPONENT
// =============================================================================

interface GatefoldConfigClientProps {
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

export function GatefoldConfigClient({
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
}: GatefoldConfigClientProps) {
  const [isPending, startTransition] = useTransition();
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [activeTab, setActiveTab] = useState<string>('inside_centre');
  const [expandedField, setExpandedField] = useState<string | null>(null);

  const [artworkUrl, setArtworkUrl] = useState(cardFrontUrl);
  const [defaultSwatchId, setDefaultSwatchId] = useState(dpi.default_accent_swatch_id ?? swatches[0]?.id ?? '');

  type GatefoldPanelSettings = {
    maxHeightPct: number; maxWidthPct: number; gapMm: number;
  };
  const defaultSettings: GatefoldPanelSettings = { maxHeightPct: 85, maxWidthPct: 85, gapMm: 5 };
  const [panelSettings, setPanelSettings] = useState<Record<string, GatefoldPanelSettings>>(() => {
    const saved = (dpi as unknown as Record<string, unknown>).panel_settings as Record<string, GatefoldPanelSettings> | undefined;
    return {
      front: saved?.front ?? { ...defaultSettings },
      inside_left: saved?.inside_left ?? { ...defaultSettings },
      inside_centre: saved?.inside_centre ?? { ...defaultSettings },
      inside_right: saved?.inside_right ?? { ...defaultSettings },
    };
  });

  const updatePanelSetting = (panelKey: string, patch: Partial<GatefoldPanelSettings>) => {
    setPanelSettings((prev) => ({
      ...prev,
      [panelKey]: { ...prev[panelKey], ...patch },
    }));
    setSaveStatus('idle');
  };

  const defaultSwatch = swatches.find((s) => s.id === defaultSwatchId) ?? swatches[0];

  // Preview values state (admin can edit timeline events)
  const [previewValues, setPreviewValues] = useState<CustomerFieldValues>(GATEFOLD_PREVIEW_VALUES);

  // Preview side toggle
  const [previewSide, setPreviewSide] = useState<GatefoldSide>('inside');

  // Field edit states
  const fieldEditStates = useMemo<FieldEditState[]>(() => {
    return baseFields.map((bf) => {
      const ov = fieldOverrides.find((o) => o.layout_field_id === bf.id);
      const preset = typographyPresets.find((p) => p.id === bf.typography_preset_id);
      return {
        layoutFieldId: bf.id,
        fieldKey: bf.field_key,
        fieldType: bf.field_type,
        section: bf.section ?? 'front',
        baseLabel: bf.label,
        label: ov?.label ?? null,
        sortOrder: bf.sort_order,
        baseYMm: bf.y_position_mm,
        baseWidthPct: bf.width_pct,
        yMm: ov?.y_position_mm ?? null,
        widthPct: ov?.width_pct ?? null,
        baseTypoPresetId: bf.typography_preset_id,
        typoPresetId: ov?.typography_preset_id ?? null,
        fontSizePt: ov?.max_font_size_pt ?? null,
        baseFontSizePt: preset?.font_size_pt ?? null,
        isAccentColored: ov?.is_accent_colored ?? null,
        baseIsAccentColored: bf.is_accent_colored,
        strokeWeightPx: ov?.stroke_weight_px ?? null,
        baseStrokeWeightPx: bf.stroke_weight_px ?? 0,
        isHidden: ov?.is_hidden ?? bf.is_hidden,
        baseIsHidden: bf.is_hidden,
        letterSpacingEm: ov?.letter_spacing_em ?? null,
        baseLetterSpacingEm: preset?.letter_spacing_em ?? 0,
      };
    });
  }, [baseFields, fieldOverrides, typographyPresets]);

  const [fieldStates, setFieldStates] = useState<FieldEditState[]>(fieldEditStates);

  const updateFieldState = (fieldKey: string, patch: Partial<FieldEditState>) => {
    setFieldStates((prev) =>
      prev.map((f) => (f.fieldKey === fieldKey ? { ...f, ...patch } : f)),
    );
    setSaveStatus('idle');
  };

  // Compute effective template state
  const effectiveState = useMemo(() => {
    const workingOverrides: DPIFieldOverride[] = fieldStates
      .filter((f) => f.typoPresetId || f.yMm != null || f.widthPct != null || f.fontSizePt != null || f.isAccentColored != null || f.strokeWeightPx != null || f.letterSpacingEm != null)
      .map((f) => ({
        id: `ov-${f.layoutFieldId}`,
        dpi_id: dpi.id,
        layout_field_id: f.layoutFieldId,
        label: f.label,
        y_position_mm: f.yMm,
        x_center_mm: null,
        width_pct: f.widthPct,
        typography_preset_id: f.typoPresetId,
        max_characters: null,
        max_lines: null,
        is_accent_colored: f.isAccentColored,
        connector_is_accent_colored: null,
        min_font_size_pt: null,
        max_font_size_pt: f.fontSizePt,
        placeholder: null,
        default_value: null,
        names_connector: null,
        connector_preset_id: null,
        names_line_spacing_mm: null,
        names_on_one_line: null,
        stroke_weight_px: f.strokeWeightPx,
        display_format: null,
        is_hidden: f.isHidden,
        is_removed: false,
        letter_spacing_em: f.letterSpacingEm,
        text_transform: null,
        connector_font_size_pt: null,
        created_at: '',
        updated_at: '',
      }));

    return buildEffectiveTemplateState({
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
      customFields,
    });
  }, [fieldStates, productTemplate, baseFields, baseZones, baseAccentRules, baseAssetSlots, typographyPresets, allTypographyPresets, placedAssets, zoneOverrides, dpi, customFields, defaultSwatch]);

  // Resolve layout
  const [resolvedLayout, setResolvedLayout] = useState<ResolvedLayout | null>(null);

  useEffect(() => {
    const accent = defaultSwatch?.hex_value ?? null;
    resolveGatefoldLayout(effectiveState, previewValues, accent, {
      panelSettings: Object.fromEntries(
        Object.entries(panelSettings).map(([k, v]) => [k, v]),
      ),
    }).then(setResolvedLayout);
  }, [effectiveState, previewValues, defaultSwatch, panelSettings]);

  // Save handler
  const handleSave = useCallback(() => {
    const overrides: FieldOverrideUpdate[] = fieldStates
      .filter((f) => {
        return f.typoPresetId || f.yMm != null || f.widthPct != null
          || f.fontSizePt != null || f.isAccentColored != null
          || f.strokeWeightPx != null || f.isHidden !== f.baseIsHidden
          || f.letterSpacingEm != null || f.label;
      })
      .map((f) => ({
        layoutFieldId: f.layoutFieldId,
        label: f.label,
        placeholder: null,
        defaultValue: null,
        yPositionMm: f.yMm,
        widthPct: f.widthPct,
        typographyPresetId: f.typoPresetId,
        connectorPresetId: null,
        minFontSizePt: null,
        maxFontSizePt: f.fontSizePt,
        isAccentColored: f.isAccentColored,
        connectorIsAccentColored: null,
        isHidden: f.isHidden,
        isRemoved: false,
        namesOnOneLine: null,
        namesLineSpacingMm: null,
        strokeWeightPx: f.strokeWeightPx,
        letterSpacingEm: f.letterSpacingEm,
        textTransform: null,
        connectorFontSizePt: null,
      }));

    startTransition(async () => {
      try {
        await saveDesignConfig({
          dpiId: dpi.id,
          cardFrontUrl: artworkUrl,
          thumbnailUrl: '',
          defaultAccentSwatchId: defaultSwatchId,
          maxContentHeightPct: 90,
          maxContentWidthPct: 90,
          contentGapMm: 3,
          panelSettings,
          fieldOverrides: overrides,
        });
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2000);
      } catch {
        setSaveStatus('error');
      }
    });
  }, [fieldStates, dpi.id, artworkUrl, defaultSwatchId, panelSettings]);

  // Map active tab to preview side
  useEffect(() => {
    if (activeTab === 'front') {
      setPreviewSide('front');
    } else {
      setPreviewSide('inside');
    }
  }, [activeTab]);

  // Fields for the active tab
  const activeFields = fieldStates.filter((f) => {
    if (activeTab === 'front') return f.section === 'front';
    return f.section === activeTab;
  });

  return (
    <main className="flex min-h-screen">
      {/* Left: Controls */}
      <div className="w-[420px] shrink-0 border-r border-neutral-100 overflow-y-auto bg-white">
        <div className="sticky top-0 z-10 bg-white border-b border-neutral-100 px-4 py-3">
          <div className="flex items-center justify-between">
            <div>
              <Link href="/admin/gatefolds" className="text-xs text-neutral-400 hover:text-neutral-600">
                ← Gatefolds
              </Link>
              <h1 className="text-sm font-semibold text-neutral-800 mt-0.5">{dpi.name}</h1>
            </div>
            <button
              onClick={handleSave}
              disabled={isPending}
              className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                saveStatus === 'saved'
                  ? 'bg-green-100 text-green-700'
                  : saveStatus === 'error'
                  ? 'bg-red-100 text-red-700'
                  : 'bg-neutral-900 text-white hover:bg-neutral-800'
              }`}
            >
              {isPending ? 'Saving...' : saveStatus === 'saved' ? 'Saved' : saveStatus === 'error' ? 'Error' : 'Save'}
            </button>
          </div>
        </div>

        {/* Tab bar */}
        <div className="flex border-b border-neutral-100">
          {GATEFOLD_TABS.map((tab) => (
            <button
              key={tab.key}
              className={`flex-1 py-2 text-xs font-medium transition-colors ${
                activeTab === tab.key
                  ? 'text-neutral-900 border-b-2 border-neutral-900'
                  : 'text-neutral-400 hover:text-neutral-600'
              }`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Panel settings */}
        <div className="px-4 py-3 border-b border-neutral-100 space-y-2">
          <h3 className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">Panel Layout</h3>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[10px] text-neutral-400">Height %</label>
              <input
                type="number"
                className={numInputCls}
                value={panelSettings[activeTab]?.maxHeightPct ?? 85}
                onChange={(e) => updatePanelSetting(activeTab, { maxHeightPct: Number(e.target.value) })}
                min={50} max={100} step={1}
              />
            </div>
            <div>
              <label className="text-[10px] text-neutral-400">Width %</label>
              <input
                type="number"
                className={numInputCls}
                value={panelSettings[activeTab]?.maxWidthPct ?? 85}
                onChange={(e) => updatePanelSetting(activeTab, { maxWidthPct: Number(e.target.value) })}
                min={50} max={100} step={1}
              />
            </div>
            <div>
              <label className="text-[10px] text-neutral-400">Gap mm</label>
              <input
                type="number"
                className={numInputCls}
                value={panelSettings[activeTab]?.gapMm ?? 5}
                onChange={(e) => updatePanelSetting(activeTab, { gapMm: Number(e.target.value) })}
                min={0} max={20} step={0.5}
              />
            </div>
          </div>
        </div>

        {/* Field controls */}
        <div className="px-4 py-3 space-y-2">
          <h3 className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">Fields</h3>

          {activeFields.length === 0 && activeTab !== 'inside_right' && (
            <p className="text-xs text-neutral-400">No configurable fields on this panel.</p>
          )}

          {activeFields.map((field) => (
            <FieldControl
              key={field.fieldKey}
              field={field}
              isExpanded={expandedField === field.fieldKey}
              onToggle={() => setExpandedField(expandedField === field.fieldKey ? null : field.fieldKey)}
              onUpdate={(patch) => updateFieldState(field.fieldKey, patch)}
              typographyPresets={allTypographyPresets}
            />
          ))}

          {/* Timeline editor on inside right */}
          {activeTab === 'inside_right' && (
            <div className="pt-3 border-t border-neutral-100">
              <h3 className="text-xs font-semibold text-neutral-500 uppercase tracking-wide mb-2">Vertical Timeline</h3>
              <TimelineEditor
                values={previewValues}
                onChange={(newValues) => setPreviewValues((prev) => ({ ...prev, ...newValues }))}
              />
            </div>
          )}

          {/* Guest info repeater on inside left */}
          {activeTab === 'inside_left' && (
            <div className="pt-3 border-t border-neutral-100">
              <h3 className="text-xs font-semibold text-neutral-500 uppercase tracking-wide mb-2">Guest Info Items</h3>
              <GuestInfoEditor
                values={previewValues}
                onChange={(newValues) => setPreviewValues((prev) => ({ ...prev, ...newValues }))}
              />
            </div>
          )}
        </div>

        {/* Global settings */}
        <div className="px-4 py-3 border-t border-neutral-100 space-y-3">
          <h3 className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">Global Settings</h3>

          <div>
            <label className="text-xs text-neutral-500">Accent Colour</label>
            <select
              className={selectCls}
              value={defaultSwatchId}
              onChange={(e) => { setDefaultSwatchId(e.target.value); setSaveStatus('idle'); }}
            >
              {swatches.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.hex_value})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-neutral-500">Front Artwork URL</label>
            <input
              type="text"
              className={numInputCls}
              value={artworkUrl}
              onChange={(e) => { setArtworkUrl(e.target.value); setSaveStatus('idle'); }}
              placeholder="https://..."
            />
          </div>
        </div>
      </div>

      {/* Right: Preview */}
      <div className="flex-1 bg-neutral-50 p-8 flex items-start justify-center overflow-y-auto">
        <div className="w-full max-w-4xl">
          {resolvedLayout && (
            <GatefoldPreview
              productTemplate={{
                width_mm: productTemplate.width_mm,
                height_mm: productTemplate.height_mm,
                bleed_mm: productTemplate.bleed_mm,
                dpi: productTemplate.dpi,
                orientation: productTemplate.orientation,
              }}
              resolvedLayout={resolvedLayout}
              activeSide={previewSide}
              onSideChange={setPreviewSide}
              showFoldLines={previewSide === 'inside'}
              showPanelLabels={previewSide === 'inside'}
              focusPanel={previewSide === 'inside' ? activeTab : undefined}
              onPanelClick={(key) => setActiveTab(key)}
              onFieldClick={(key) => {
                // Find the field's section and activate that tab
                const field = fieldStates.find((f) => f.fieldKey === key);
                if (field) {
                  setActiveTab(field.section);
                  setExpandedField(key);
                }
              }}
            />
          )}
        </div>
      </div>
    </main>
  );
}

// =============================================================================
// FIELD CONTROL
// =============================================================================

function FieldControl({
  field,
  isExpanded,
  onToggle,
  onUpdate,
  typographyPresets,
}: {
  field: FieldEditState;
  isExpanded: boolean;
  onToggle: () => void;
  onUpdate: (patch: Partial<FieldEditState>) => void;
  typographyPresets: TypographyPreset[];
}) {
  return (
    <div className="border border-neutral-100 rounded-lg overflow-hidden">
      <button
        className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-neutral-50 transition-colors"
        onClick={onToggle}
      >
        <span className="text-xs font-medium text-neutral-700">
          {field.label ?? field.baseLabel}
        </span>
        <span className="text-[10px] text-neutral-400">
          {isExpanded ? '−' : '+'}
        </span>
      </button>

      {isExpanded && (
        <div className="px-3 pb-3 space-y-2 border-t border-neutral-50">
          {/* Typography preset */}
          <div>
            <label className="text-[10px] text-neutral-400">Typography</label>
            <select
              className={selectCls}
              value={field.typoPresetId ?? field.baseTypoPresetId}
              onChange={(e) => onUpdate({ typoPresetId: e.target.value || null })}
            >
              {typographyPresets.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {/* Font size */}
            <div>
              <label className="text-[10px] text-neutral-400">Font Size pt</label>
              <input
                type="number"
                className={numInputCls}
                value={field.fontSizePt ?? field.baseFontSizePt ?? ''}
                onChange={(e) => onUpdate({ fontSizePt: e.target.value ? Number(e.target.value) : null })}
                min={4} max={72} step={0.5}
              />
            </div>

            {/* Stroke weight */}
            <div>
              <label className="text-[10px] text-neutral-400">Stroke px</label>
              <input
                type="number"
                className={numInputCls}
                value={field.strokeWeightPx ?? field.baseStrokeWeightPx}
                onChange={(e) => onUpdate({ strokeWeightPx: Number(e.target.value) })}
                min={-2} max={2} step={0.05}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {/* Letter spacing */}
            <div>
              <label className="text-[10px] text-neutral-400">Tracking em</label>
              <input
                type="number"
                className={numInputCls}
                value={field.letterSpacingEm ?? field.baseLetterSpacingEm}
                onChange={(e) => onUpdate({ letterSpacingEm: Number(e.target.value) })}
                min={-0.1} max={0.5} step={0.01}
              />
            </div>

            {/* Width % */}
            <div>
              <label className="text-[10px] text-neutral-400">Width %</label>
              <input
                type="number"
                className={numInputCls}
                value={field.widthPct ?? field.baseWidthPct}
                onChange={(e) => onUpdate({ widthPct: Number(e.target.value) })}
                min={20} max={100} step={1}
              />
            </div>
          </div>

          {/* Accent colored toggle */}
          <label className="flex items-center gap-2 text-xs text-neutral-600">
            <input
              type="checkbox"
              checked={field.isAccentColored ?? field.baseIsAccentColored}
              onChange={(e) => onUpdate({ isAccentColored: e.target.checked })}
            />
            Accent coloured
          </label>

          {/* Hidden toggle */}
          <label className="flex items-center gap-2 text-xs text-neutral-600">
            <input
              type="checkbox"
              checked={field.isHidden}
              onChange={(e) => onUpdate({ isHidden: e.target.checked })}
            />
            Hidden
          </label>
        </div>
      )}
    </div>
  );
}

// =============================================================================
// GUEST INFO EDITOR
// =============================================================================

function GuestInfoEditor({
  values,
  onChange,
}: {
  values: CustomerFieldValues;
  onChange: (newValues: CustomerFieldValues) => void;
}) {
  // Count existing items
  let itemCount = 0;
  for (let i = 0; i < 8; i++) {
    if (typeof values[`guest_info_header_${i}`] === 'string' || typeof values[`guest_info_body_${i}`] === 'string') {
      itemCount = i + 1;
    }
  }

  const addItem = () => {
    if (itemCount >= 8) return;
    onChange({
      [`guest_info_header_${itemCount}`]: '',
      [`guest_info_body_${itemCount}`]: '',
    });
  };

  const removeItem = (idx: number) => {
    const patch: CustomerFieldValues = {};
    // Shift items down
    for (let i = idx; i < itemCount - 1; i++) {
      patch[`guest_info_header_${i}`] = values[`guest_info_header_${i + 1}`] ?? '';
      patch[`guest_info_body_${i}`] = values[`guest_info_body_${i + 1}`] ?? '';
    }
    // Clear the last slot
    patch[`guest_info_header_${itemCount - 1}`] = undefined as unknown as string;
    patch[`guest_info_body_${itemCount - 1}`] = undefined as unknown as string;
    onChange(patch);
  };

  return (
    <div className="space-y-3">
      {Array.from({ length: itemCount }, (_, i) => (
        <div key={i} className="space-y-1 border border-neutral-100 rounded p-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-medium text-neutral-500">Item {i + 1}</span>
            <button
              className="text-[10px] text-red-400 hover:text-red-600"
              onClick={() => removeItem(i)}
            >
              Remove
            </button>
          </div>
          <input
            type="text"
            className={numInputCls}
            placeholder="Heading (accent coloured)"
            value={(values[`guest_info_header_${i}`] as string) ?? ''}
            onChange={(e) => onChange({ [`guest_info_header_${i}`]: e.target.value })}
          />
          <textarea
            className={numInputCls}
            placeholder="Body text"
            rows={2}
            value={(values[`guest_info_body_${i}`] as string) ?? ''}
            onChange={(e) => onChange({ [`guest_info_body_${i}`]: e.target.value })}
          />
        </div>
      ))}

      {itemCount < 8 && (
        <button
          className="w-full py-1.5 text-xs text-neutral-500 border border-dashed border-neutral-200 rounded hover:bg-neutral-50"
          onClick={addItem}
        >
          + Add Guest Info Item
        </button>
      )}
    </div>
  );
}
