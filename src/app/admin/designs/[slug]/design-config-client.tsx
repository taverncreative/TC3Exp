'use client';

import { useState, useEffect, useMemo, useTransition, useRef, useCallback } from 'react';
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
import { LivePreview } from '@/components/live-preview';
import { useRouter } from 'next/navigation';
import { saveDesignConfig, toggleDesignPublish, updateTemplateFields, removeTemplateField, deleteDesign, type FieldOverrideUpdate } from './actions';

// =============================================================================
// TYPES
// =============================================================================

interface FieldEditState {
  layoutFieldId: string;
  fieldKey: string;
  fieldType: string;
  // Label/placeholder/default — per-design overrides (null = inherited from base)
  baseLabel: string;
  basePlaceholder: string | null;
  baseDefaultValue: string | null;
  label: string | null;          // null = inherit base
  placeholder: string | null;   // null = inherit base
  defaultValue: string | null;  // null = inherit base
  // Template-level (shared across designs)
  sortOrder: number;
  section: string;
  isRequired: boolean;
  // Position
  baseYMm: number;
  baseWidthPct: number;
  yMm: number | null;
  widthPct: number | null;
  // Typography
  baseTypoPresetId: string;
  baseConnectorPresetId: string | null;
  baseFontSizePt: number | null;  // base max_font_size_pt (used as single font size)
  baseNamesSpacingMm: number | null;
  baseIsAccentColored: boolean;
  baseConnectorIsAccentColored: boolean;
  typoPresetId: string | null;       // null = inherited
  connectorPresetId: string | null;   // null = inherited
  fontSizePt: number | null;          // null = inherited (maps to max_font_size_pt)
  namesSpacingMm: number | null;      // null = inherited
  isAccentColored: boolean | null;    // null = inherited
  connectorIsAccentColored: boolean | null; // null = inherited
  strokeWeightPx: number | null;     // null = inherited
  baseStrokeWeightPx: number;
  isHidden: boolean;                 // per-design visibility
  baseIsHidden: boolean;             // base template default
  namesOnOneLine: boolean;           // render names on single line
  letterSpacingEm: number | null;    // null = inherited from preset
  baseLetterSpacingEm: number;       // from typography preset
  textTransform: string | null;      // null = inherited from preset
  baseTextTransform: string;         // from typography preset
  connectorFontSizePt: number | null; // null = scale with name font
  baseConnectorFontSizePt: number | null; // from connector preset
}

interface DesignConfigClientProps {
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
  thumbnailUrl: string;
  assetWarnings?: string[];
}

// All fields get typography controls in the config tool.

const FALLBACK_PREVIEW_VALUES: CustomerFieldValues = {
  couple_names: { name1: 'Charlotte', name2: 'William', connector: '&' },
  event_date: '2027-06-21',
  event_time: '14:30',
  venue_name: 'Hedingham Castle',
  venue_address: 'Castle Lane\nHalstead\nEssex CO9 3LS',
  rsvp_text: 'RSVP by 1st May 2027',
  families_line: 'Together with their families',
  invitation_line: 'Request the pleasure of your company',
};

/** Build preview values from field edits — uses default text when set, falls back to hardcoded values */
function buildPreviewValues(fieldEdits: FieldEditState[]): CustomerFieldValues {
  const values: CustomerFieldValues = { ...FALLBACK_PREVIEW_VALUES };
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

// =============================================================================
// =============================================================================
// COMPONENT
// =============================================================================

export function DesignConfigClient({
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
  cardFrontUrl: initialCardFrontUrl,
  thumbnailUrl: initialThumbnailUrl,
  assetWarnings = [],
}: DesignConfigClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isPublishPending, startPublishTransition] = useTransition();
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [isPublished, setIsPublished] = useState(dpi.status === 'published' && dpi.is_active);

  const [cardFrontUrl, setCardFrontUrl] = useState(initialCardFrontUrl);
  const [thumbnailUrl, setThumbnailUrl] = useState(initialThumbnailUrl);
  const [maxContentHeightPct, setMaxContentHeightPct] = useState(dpi.max_content_height_pct ?? 60);
  const [highlightedField, setHighlightedField] = useState<string | null>(null);
  const [showBoundsField, setShowBoundsField] = useState<string | null>(null);
  const [showContentBounds, setShowContentBounds] = useState(false);
  const [activeFieldKey, setActiveFieldKey] = useState<string | null>(null);
  const [maxContentWidthPct, setMaxContentWidthPct] = useState(dpi.max_content_width_pct ?? 90);
  const [contentGapMm, setContentGapMm] = useState(dpi.content_gap_mm ?? 5);
  const [namesVerticalOffsetMm, setNamesVerticalOffsetMm] = useState(0);

  // Per-field override state
  const [fieldEdits, setFieldEdits] = useState<FieldEditState[]>(() =>
    baseFields
      .filter((f) => f.side === 'front')
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((field) => {
        const ov = fieldOverrides.find((o) => o.layout_field_id === field.id);
        return {
          layoutFieldId: field.id,
          fieldKey: field.field_key,
          fieldType: field.field_type,
          baseLabel: field.label,
          basePlaceholder: field.placeholder,
          baseDefaultValue: field.default_value,
          label: ov?.label ?? null,
          placeholder: ov?.placeholder ?? null,
          defaultValue: ov?.default_value ?? null,
          sortOrder: field.sort_order,
          section: field.section,
          isRequired: field.is_required,
          baseYMm: field.y_position_mm,
          baseWidthPct: field.width_pct,
          yMm: ov?.y_position_mm ?? null,
          widthPct: ov?.width_pct ?? null,
          baseTypoPresetId: field.typography_preset_id,
          baseConnectorPresetId: field.connector_preset_id,
          baseFontSizePt: field.max_font_size_pt,
          baseNamesSpacingMm: field.names_line_spacing_mm,
          baseIsAccentColored: field.is_accent_colored,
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
          baseLetterSpacingEm: typographyPresets.find((p) => p.id === field.typography_preset_id)?.letter_spacing_em ?? 0,
          textTransform: ov?.text_transform ?? null,
          baseTextTransform: typographyPresets.find((p) => p.id === field.typography_preset_id)?.text_transform ?? 'none',
          connectorFontSizePt: ov?.connector_font_size_pt ?? null,
          baseConnectorFontSizePt: field.connector_preset_id
            ? typographyPresets.find((p) => p.id === field.connector_preset_id)?.font_size_pt ?? null
            : null,
        };
      })
  );

  // Build preview values from current field edit defaults
  const previewValues = useMemo(() => buildPreviewValues(fieldEdits), [fieldEdits]);

  const [defaultSwatchId, setDefaultSwatchId] = useState(dpi.default_accent_swatch_id);
  const defaultSwatch = swatches.find((s) => s.id === defaultSwatchId) ?? swatches[0];
  const accentHex = defaultSwatch?.hex_value ?? '#1a1a1a';

  // Build working overrides from current edit state
  const workingOverrides: DPIFieldOverride[] = fieldEdits
    .filter((f) =>
      f.label !== null || f.placeholder !== null || f.defaultValue !== null ||
      f.yMm !== null || f.widthPct !== null ||
      f.typoPresetId !== null || f.connectorPresetId !== null ||
      f.fontSizePt !== null || f.namesSpacingMm !== null ||
      f.isAccentColored !== null || f.strokeWeightPx !== null ||
      f.isHidden !== f.baseIsHidden || f.namesOnOneLine ||
      f.letterSpacingEm !== null || f.textTransform !== null ||
      f.connectorFontSizePt !== null
    )
    .map((f) => ({
      id: '',
      dpi_id: dpi.id,
      layout_field_id: f.layoutFieldId,
      label: f.label,
      y_position_mm: f.yMm,
      width_pct: f.widthPct,
      x_center_mm: null,
      typography_preset_id: f.typoPresetId,
      max_characters: null,
      max_lines: null,
      is_accent_colored: f.isAccentColored,
      connector_is_accent_colored: f.connectorIsAccentColored,
      is_hidden: f.isHidden !== f.baseIsHidden ? f.isHidden : null,
      names_on_one_line: f.namesOnOneLine || null,
      min_font_size_pt: null,
      max_font_size_pt: f.fontSizePt,
      placeholder: f.placeholder,
      default_value: f.defaultValue,
      names_connector: null,
      connector_preset_id: f.connectorPresetId,
      names_line_spacing_mm: f.namesSpacingMm,
      stroke_weight_px: f.strokeWeightPx,
      display_format: null,
      letter_spacing_em: f.letterSpacingEm,
      text_transform: f.textTransform,
      connector_font_size_pt: f.connectorFontSizePt,
      created_at: '',
      updated_at: '',
    }));

  const workingAssets: DPIPlacedAsset[] = placedAssets.map((a) => ({
    ...a,
    asset_url: cardFrontUrl,
  }));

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
        placedAssets: workingAssets,
        typographyPresets: [...typographyPresets, ...allTypographyPresets.filter(
          (ap) => !typographyPresets.some((tp) => tp.id === ap.id)
        )],
        defaultAccentSwatch: defaultSwatch,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fieldEdits, cardFrontUrl]
  );

  const updateField = (layoutFieldId: string, patch: Partial<FieldEditState>) => {
    setFieldEdits((prev) =>
      prev.map((f) => (f.layoutFieldId === layoutFieldId ? { ...f, ...patch } : f))
    );
    setSaveStatus('idle');
  };

  const handleFieldClick = useCallback((fieldKey: string) => {
    // Scroll to the field config section, expand it, and highlight it
    setActiveFieldKey(fieldKey);
    const el = document.getElementById(`field-config-${fieldKey}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedField(fieldKey);
      setTimeout(() => setHighlightedField(null), 1500);
    }
  }, []);

  const resetField = (layoutFieldId: string) => {
    setFieldEdits((prev) =>
      prev.map((f) =>
        f.layoutFieldId === layoutFieldId
          ? {
              ...f,
              yMm: null, widthPct: null,
              typoPresetId: null, connectorPresetId: null,
              fontSizePt: null, isAccentColored: null,
              namesSpacingMm: null, strokeWeightPx: null,
              letterSpacingEm: null, textTransform: null,
              connectorFontSizePt: null,
            }
          : f
      )
    );
    setSaveStatus('idle');
  };

  const handleRemoveField = (layoutFieldId: string) => {
    if (!confirm('Remove this field from the template? This affects all designs using this template.')) return;
    startTransition(async () => {
      const result = await removeTemplateField(layoutFieldId);
      if (result.success) {
        setFieldEdits((prev) => prev.filter((f) => f.layoutFieldId !== layoutFieldId));
        setSaveStatus('idle');
      } else {
        setSaveStatus('error');
      }
    });
  };

  const handleSave = () => {
    startTransition(async () => {
      // Save DPI-level overrides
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
        namesOnOneLine: f.namesOnOneLine || null,
        namesLineSpacingMm: f.namesSpacingMm,
        strokeWeightPx: f.strokeWeightPx,
        letterSpacingEm: f.letterSpacingEm,
        textTransform: f.textTransform,
        connectorFontSizePt: f.connectorFontSizePt,
      }));

      const result = await saveDesignConfig({
        dpiId: dpi.id,
        cardFrontUrl,
        thumbnailUrl,
        defaultAccentSwatchId: defaultSwatchId,
        maxContentHeightPct,
        maxContentWidthPct,
        contentGapMm,
        fieldOverrides: overrideUpdates,
      });

      if (!result.success) {
        setSaveStatus('error');
        return;
      }

      // Save template-level field changes (sort_order, is_required only — label/placeholder/default are per-design overrides now)
      const templateUpdates = fieldEdits.map((f) => ({
        id: f.layoutFieldId,
        sort_order: f.sortOrder,
        isRequired: f.isRequired,
      }));

      const templateResult = await updateTemplateFields(templateUpdates);
      setSaveStatus(templateResult.success ? 'saved' : 'error');
    });
  };

  // Preset lookup
  const presetMap = useMemo(() => {
    const map = new Map<string, TypographyPreset>();
    for (const p of allTypographyPresets) map.set(p.id, p);
    for (const p of typographyPresets) map.set(p.id, p);
    return map;
  }, [allTypographyPresets, typographyPresets]);

  return (
    <div className="min-h-screen bg-neutral-50">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-neutral-900 text-white">
        <div className="max-w-7xl mx-auto px-4 h-12 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/admin/designs" className="text-xs font-mono text-neutral-400 hover:text-white transition-colors">
              ADMIN
            </Link>
            <span className="text-xs text-neutral-600">›</span>
            <span className="text-sm font-medium">{dpi.name}</span>
          </div>
          <div className="flex items-center gap-3">
            {isPublished ? (
              <Link href={`/products/${dpi.slug}`} className="text-xs text-neutral-400 hover:text-white transition-colors" target="_blank">
                View Product Page
              </Link>
            ) : (
              <span className="text-xs text-neutral-500">Draft</span>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={isPending}
              className={`px-4 py-1.5 rounded text-xs font-medium transition-all ${
                saveStatus === 'saved' ? 'bg-green-600 text-white'
                : saveStatus === 'error' ? 'bg-red-600 text-white'
                : 'bg-white text-neutral-900 hover:bg-neutral-100'
              } ${isPending ? 'opacity-50' : ''}`}
            >
              {isPending ? 'Saving...' : saveStatus === 'saved' ? 'Saved' : saveStatus === 'error' ? 'Error — Retry' : 'Save Changes'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="lg:grid lg:grid-cols-2 lg:gap-8">
          {/* Left: Live Preview with drag handle */}
          <div className="lg:sticky lg:top-16 lg:self-start">
            <div className="max-w-sm mx-auto">
              <DraggablePreview
                effectiveState={effectiveState}
                accentHex={accentHex}
                previewValues={previewValues}
                onFieldClick={handleFieldClick}
                showBoundsField={showBoundsField}
                maxContentHeightPct={maxContentHeightPct}
                maxContentWidthPct={maxContentWidthPct}
                contentGapMm={contentGapMm}
                showContentBounds={showContentBounds}
                namesYOffsetMm={namesVerticalOffsetMm}
                onDragY={(deltaMm) => {
                  // Move overline and names together in one state update
                  setFieldEdits((prev) =>
                    prev.map((f) => {
                      if (f.fieldKey === 'families_line' || f.fieldType === 'paired_names') {
                        const currentY = f.yMm ?? f.baseYMm;
                        const newY = Math.max(5, Math.min(150, currentY + deltaMm));
                        return { ...f, yMm: Math.round(newY * 2) / 2 };
                      }
                      return f;
                    })
                  );
                  setSaveStatus('idle');
                }}
              />
            </div>
            <p className="text-center text-[10px] text-neutral-300 mt-2">Drag the handle to move text up or down</p>
          </div>

          {/* Right: Config Controls */}
          <div className="mt-6 lg:mt-0 space-y-6">
            {/* Asset warnings */}
            {assetWarnings.length > 0 && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3 space-y-1">
                <p className="text-xs font-medium text-amber-800">Missing Assets</p>
                {assetWarnings.map((w) => (
                  <p key={w} className="text-xs text-amber-700">{w}</p>
                ))}
              </div>
            )}

            {/* Artwork URLs */}
            <section className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3">
              <h2 className="text-sm font-semibold text-neutral-700">Artwork</h2>
              <label>
                <span className="block text-xs text-neutral-500 mb-1">Card Front Image URL</span>
                <input
                  type="text"
                  className={monoInputCls}
                  value={cardFrontUrl}
                  onChange={(e) => { setCardFrontUrl(e.target.value); setSaveStatus('idle'); }}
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

            {/* Max Content Area */}
            <section className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3">
              <h2 className="text-sm font-semibold text-neutral-700">Text Area Limit</h2>
              <SliderControl
                label="Max content height (%)"
                value={maxContentHeightPct}
                min={30} max={90} step={1}
                onChange={(v) => { setMaxContentHeightPct(v); setSaveStatus('idle'); }}
                onFocus={() => setShowContentBounds(true)}
                onBlur={() => setShowContentBounds(false)}
              />
              <SliderControl
                label="Max content width (%)"
                value={maxContentWidthPct}
                min={30} max={100} step={1}
                onChange={(v) => { setMaxContentWidthPct(v); setSaveStatus('idle'); }}
                onFocus={() => setShowContentBounds(true)}
                onBlur={() => setShowContentBounds(false)}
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

            {/* Field Overrides */}
            <section className="bg-white rounded-lg border border-neutral-200 p-4 space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-neutral-700">Field Configuration</h2>
                <p className="text-xs text-neutral-400 mt-0.5">Per-design overrides. Empty = inherited from base template.</p>
              </div>

              {fieldEdits.map((field) => (
                <FieldConfigRow
                  key={field.layoutFieldId}
                  field={field}
                  presetMap={presetMap}
                  allPresets={allTypographyPresets}
                  allowTypographyOverride={true}
                  isHighlighted={highlightedField === field.fieldKey}
                  isExpanded={activeFieldKey === field.fieldKey}
                  onToggle={() => setActiveFieldKey(activeFieldKey === field.fieldKey ? null : field.fieldKey)}
                  onUpdate={(patch) => updateField(field.layoutFieldId, patch)}
                  onReset={() => resetField(field.layoutFieldId)}
                  onRemove={() => handleRemoveField(field.layoutFieldId)}
                  namesVerticalOffsetMm={field.fieldType === 'paired_names' ? namesVerticalOffsetMm : undefined}
                  onNamesVerticalOffsetChange={field.fieldType === 'paired_names' ? setNamesVerticalOffsetMm : undefined}
                />
              ))}
            </section>

            {/* Publish */}
            <section className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3">
              <h2 className="text-sm font-semibold text-neutral-700">Visibility</h2>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-neutral-700">
                    {isPublished ? 'Published — visible to customers' : 'Draft — not visible to customers'}
                  </p>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    {isPublished ? `Live at /products/${dpi.slug}` : 'Publish when artwork and positions are finalised'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isPublishPending}
                  onClick={() => {
                    const newState = !isPublished;
                    startPublishTransition(async () => {
                      const result = await toggleDesignPublish(dpi.id, newState);
                      if (result.success) setIsPublished(newState);
                    });
                  }}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    isPublished ? 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200' : 'bg-green-700 text-white hover:bg-green-800'
                  } ${isPublishPending ? 'opacity-50' : ''}`}
                >
                  {isPublishPending ? '...' : isPublished ? 'Unpublish' : 'Publish'}
                </button>
              </div>
            </section>

            {/* Delete */}
            <section className="bg-white rounded-lg border border-red-100 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-red-600 font-medium">Delete Design</p>
                  <p className="text-xs text-neutral-400 mt-0.5">Permanently remove this design and all its overrides</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!confirm(`Delete "${dpi.name}"? This cannot be undone.`)) return;
                    startTransition(async () => {
                      const result = await deleteDesign(dpi.id);
                      if (result.success) {
                        router.push('/admin/designs');
                      } else {
                        alert(`Delete failed: ${result.error}`);
                      }
                    });
                  }}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-red-50 text-red-600 hover:bg-red-100 transition-all"
                >
                  Delete
                </button>
              </div>
            </section>

            <p className="text-xs text-neutral-400 text-center">
              SKU: {dpi.sku} — {productTemplate.name} — {productTemplate.width_mm}×{productTemplate.height_mm}mm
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
  allowTypographyOverride,
  isHighlighted,
  isExpanded,
  onToggle,
  onUpdate,
  onReset,
  onRemove,
  namesVerticalOffsetMm,
  onNamesVerticalOffsetChange,
}: {
  field: FieldEditState;
  presetMap: Map<string, TypographyPreset>;
  allPresets: TypographyPreset[];
  allowTypographyOverride: boolean;
  isHighlighted?: boolean;
  isExpanded?: boolean;
  onToggle?: () => void;
  onUpdate: (patch: Partial<FieldEditState>) => void;
  onReset: () => void;
  namesVerticalOffsetMm?: number;
  onNamesVerticalOffsetChange?: (v: number) => void;
  onRemove?: () => void;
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
      id={`field-config-${field.fieldKey}`}
      className={`rounded-lg border transition-all duration-300 ${
        field.isHidden
          ? 'border-neutral-100 bg-neutral-50 opacity-60'
          : isHighlighted
            ? 'border-blue-400 bg-blue-100/50 ring-2 ring-blue-400/30'
            : isExpanded
              ? 'border-neutral-300 bg-white'
              : hasAnyOverride
                ? 'border-blue-200 bg-blue-50/30'
                : 'border-neutral-100'
      }`}
    >
      {/* Header — always visible, click to expand/collapse */}
      <button
        type="button"
        className="w-full flex items-center justify-between p-3 text-left"
        onClick={onToggle}
      >
        <div className="flex-1 min-w-0">
          <span className={`text-sm font-medium ${field.isHidden ? 'text-neutral-400 line-through' : 'text-neutral-700'}`}>{field.label ?? field.baseLabel}</span>
          <span className="text-[10px] text-neutral-300 font-mono ml-2">{field.fieldKey}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {field.isHidden && (
            <span className="text-[10px] text-neutral-400">hidden</span>
          )}
          {!field.isHidden && hasAnyOverride && (
            <span className="text-[10px] text-blue-500">overridden</span>
          )}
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
            {onRemove && !field.isRequired && (
              <button type="button" className="text-xs text-red-400 hover:text-red-600 transition-colors" onClick={onRemove}>
                Remove from template
              </button>
            )}
          </div>

          {/* Label (per-design override) */}
          <label>
            <span className="block text-[10px] text-neutral-400 mb-0.5">Label {field.label !== null && <span className="text-blue-500">(overridden)</span>}</span>
            <input
              type="text" className={numInputCls}
              value={field.label ?? field.baseLabel}
              onChange={(e) => {
                const v = e.target.value;
                onUpdate({ label: v === field.baseLabel ? null : v });
              }}
            />
          </label>

          {/* Default text — per-design override */}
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
              <span className="block text-[10px] text-neutral-400 mb-0.5">Default text {field.defaultValue !== null && <span className="text-blue-500">(overridden)</span>}</span>
              <input
                type="text" className={numInputCls}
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

          {/* Accent colour toggle */}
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

          {/* Connector accent colour toggle (paired_names only) */}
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

          {/* Names on one line toggle (paired_names only) */}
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

          {/* Required toggle */}
          <label className="flex items-center gap-2 py-1">
            <input
              type="checkbox"
              className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900/10"
              checked={field.isRequired}
              onChange={(e) => onUpdate({ isRequired: e.target.checked })}
            />
            <span className="text-xs text-neutral-500">Required field</span>
          </label>

          {/* Typography controls — always shown when expanded */}
          {allowTypographyOverride && (
            <div className="space-y-3 border-t border-neutral-100 pt-3">
              <p className="text-[10px] text-neutral-400 font-medium uppercase tracking-wider">Typography</p>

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
                      {p.name} — {p.font_family} {p.font_size_pt}pt
                    </option>
                  ))}
                </select>
              </label>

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
                        {p.name} — {p.font_family} {p.font_size_pt}pt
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

              {/* All Caps */}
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

              {/* Names line spacing + connector font size (paired_names only) */}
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
                  {onNamesVerticalOffsetChange && (
                    <SliderControl
                      label="Names vertical offset (mm)"
                      value={namesVerticalOffsetMm ?? 0}
                      min={-20} max={20} step={0.5}
                      baseLabel="0 = default position"
                      onChange={onNamesVerticalOffsetChange}
                    />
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
// DRAGGABLE PREVIEW — click and drag to move text up/down
// =============================================================================

function DraggablePreview({
  effectiveState,
  accentHex,
  onDragY,
  onFieldClick,
  showBoundsField,
  maxContentHeightPct,
  maxContentWidthPct,
  contentGapMm,
  showContentBounds,
  previewValues,
  namesYOffsetMm,
}: {
  effectiveState: ReturnType<typeof buildEffectiveTemplateState>;
  accentHex: string;
  onDragY: (deltaMm: number) => void;
  onFieldClick?: (fieldKey: string) => void;
  showBoundsField?: string | null;
  maxContentHeightPct?: number;
  maxContentWidthPct?: number;
  contentGapMm?: number;
  showContentBounds?: boolean;
  previewValues?: CustomerFieldValues;
  namesYOffsetMm?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<number | null>(null);
  // Use a ref for the callback so the mousemove listener always has the latest version
  const onDragYRef = useRef(onDragY);
  onDragYRef.current = onDragY;
  const cardHeightRef = useRef(effectiveState.product_template.height_mm);
  cardHeightRef.current = effectiveState.product_template.height_mm;

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    dragStart.current = e.clientY;

    const handleMouseMove = (ev: MouseEvent) => {
      if (dragStart.current === null || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const deltaY = ev.clientY - dragStart.current;
      const deltaMm = (deltaY / rect.height) * cardHeightRef.current;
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
  }, []);

  return (
    <div className="flex gap-2 items-stretch">
      {/* Preview */}
      <div ref={containerRef} className="flex-1">
        <LivePreview
          productTemplate={effectiveState.product_template}
          fields={effectiveState.fields}
          assets={effectiveState.assets}
          accentRules={effectiveState.accent_rules}
          zones={effectiveState.zones}
          customerValues={previewValues ?? FALLBACK_PREVIEW_VALUES}
          accentHex={accentHex}
          onFieldClick={onFieldClick}
          showBoundsField={showBoundsField}
          maxContentHeightPct={maxContentHeightPct}
          maxContentWidthPct={maxContentWidthPct}
          contentGapMm={contentGapMm}
          showContentBounds={showContentBounds}
          isAdminPreview
          namesYOffsetMm={namesYOffsetMm}
        />
      </div>
      {/* Vertical scroll track */}
      <div
        className="w-4 rounded-full bg-neutral-200 cursor-ns-resize flex items-center justify-center hover:bg-neutral-300 transition-colors shrink-0"
        onMouseDown={handleMouseDown}
        title="Drag to move all text up or down"
      >
        <div className="w-1 h-8 rounded-full bg-neutral-400" />
      </div>
    </div>
  );
}

// =============================================================================
// PAIRED NAMES DEFAULT INPUT — two name fields + connector
// =============================================================================

function PairedNamesDefaultInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string | null) => void;
}) {
  // Parse initial "Name1 & Name2" into local state so spaces aren't
  // eaten by the regex on every keystroke.
  const [local, setLocal] = useState(() => {
    const parts = value ? value.split(/\s*&\s*/) : ['', ''];
    return { name1: parts[0] ?? '', name2: parts[1] ?? '' };
  });

  // Sync from parent if the external value changes (e.g. reset)
  const prevValue = useRef(value);
  useEffect(() => {
    if (value !== prevValue.current) {
      prevValue.current = value;
      const parts = value ? value.split(/\s*&\s*/) : ['', ''];
      setLocal({ name1: parts[0] ?? '', name2: parts[1] ?? '' });
    }
  }, [value]);

  const update = (n1: string, n2: string) => {
    setLocal({ name1: n1, name2: n2 });
    const combined = n1 && n2 ? `${n1} & ${n2}` : n1 || n2 || null;
    prevValue.current = combined ?? '';
    onChange(combined);
  };

  return (
    <div>
      <span className="block text-[10px] text-neutral-400 mb-0.5">Default names</span>
      <div className="flex items-center gap-2">
        <input
          type="text"
          className={numInputCls}
          placeholder="First name"
          value={local.name1}
          onChange={(e) => update(e.target.value, local.name2)}
        />
        <span className="text-xs text-neutral-300 shrink-0">&</span>
        <input
          type="text"
          className={numInputCls}
          placeholder="Second name"
          value={local.name2}
          onChange={(e) => update(local.name1, e.target.value)}
        />
      </div>
    </div>
  );
}

// =============================================================================
// SLIDER CONTROL
// =============================================================================

function SliderControl({
  label, value, min, max, step, baseLabel, onChange, onFocus, onBlur,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  baseLabel?: string;
  onChange: (v: number) => void;
  onFocus?: () => void;
  onBlur?: () => void;
}) {
  return (
    <div className="space-y-0.5">
      <div className="flex items-baseline justify-between">
        <span className="text-xs text-neutral-400">
          {label}
          {baseLabel && <span className="text-neutral-300 ml-1">{baseLabel}</span>}
        </span>
        <span className="text-xs font-mono text-neutral-500">{value}</span>
      </div>
      <input
        type="range"
        min={min} max={max} step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        onMouseDown={onFocus}
        onMouseUp={onBlur}
        onTouchStart={onFocus}
        onTouchEnd={onBlur}
        className="w-full h-1.5 rounded-full appearance-none bg-neutral-200 accent-neutral-900 cursor-pointer"
      />
    </div>
  );
}

// =============================================================================
// SHARED STYLES
// =============================================================================

const numInputCls = 'w-full rounded border border-neutral-200 px-2 py-1.5 text-sm text-neutral-700 font-mono focus:outline-none focus:ring-2 focus:ring-neutral-900/10';
const monoInputCls = 'w-full rounded border border-neutral-200 px-3 py-2 text-sm font-mono text-neutral-700 focus:outline-none focus:ring-2 focus:ring-neutral-900/10';
const selectCls = 'w-full rounded border border-neutral-200 px-2 py-1.5 text-sm text-neutral-700 focus:outline-none focus:ring-2 focus:ring-neutral-900/10 bg-white';
