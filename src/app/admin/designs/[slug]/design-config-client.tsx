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
  DPICustomField,
  CustomFieldType,
  RepeaterItem,
} from '@/lib/types/schema';
import { buildEffectiveTemplateState } from '@/lib/engine/merge-overrides';
import { createDesignTemplate } from '@/app/admin/design-templates/actions';
import { LivePreview } from '@/components/live-preview';
import { useRouter } from 'next/navigation';
import { saveDesignConfig, toggleDesignPublish, updateTemplateFields, removeTemplateField, deleteDesign, addCustomField, updateCustomField, deleteCustomField, reorderCustomFields, type FieldOverrideUpdate } from './actions';
import { duplicateDesign } from '@/app/admin/design-intake/actions';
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
  isRemoved: boolean;                // per-design removal (field completely gone)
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
  customFields: DPICustomField[];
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
  customFields: initialCustomFields,
}: DesignConfigClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isPublishPending, startPublishTransition] = useTransition();
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [templatePrompt, setTemplatePrompt] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateStatus, setTemplateStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [templateError, setTemplateError] = useState<string | null>(null);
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
  const [customFieldsList, setCustomFieldsList] = useState<DPICustomField[]>(initialCustomFields);
  const [addingFieldType, setAddingFieldType] = useState<CustomFieldType | null>(null);
  const [showBankPicker, setShowBankPicker] = useState(false);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [dragCustomIdx, setDragCustomIdx] = useState<number | null>(null);

  // Save to bank state
  const [saveToBankConfig, setSaveToBankConfig] = useState<{ fieldType: CustomFieldType; config: FieldTemplateConfig; sourceFieldKey: string } | null>(null);
  const [saveToBankName, setSaveToBankName] = useState('');
  const [saveToBankStatus, setSaveToBankStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const confirmSaveToBank = () => {
    if (!saveToBankConfig || !saveToBankName.trim()) return;
    setSaveToBankStatus('saving');
    startTransition(async () => {
      const result = await saveFieldToBank({
        name: saveToBankName.trim(),
        fieldType: saveToBankConfig.fieldType,
        config: saveToBankConfig.config,
        sourceDpiId: dpi.id,
        sourceFieldKey: saveToBankConfig.sourceFieldKey,
      });
      if (result.success) {
        setSaveToBankStatus('saved');
        setTimeout(() => setSaveToBankConfig(null), 1200);
      } else {
        setSaveToBankStatus('error');
      }
    });
  };

  // Save custom field to bank
  const handleSaveCustomFieldToBank = (cf: DPICustomField) => {
    const config: FieldTemplateConfig = {
      label: cf.label,
      placeholder: cf.placeholder,
      default_value: cf.default_value,
      section: cf.section ?? 'main',
      width_pct: cf.width_pct,
      is_accent_colored: cf.is_accent_colored,
      typography_preset_id: cf.typography_preset_id,
      max_font_size_pt: cf.max_font_size_pt,
      stroke_weight_px: cf.stroke_weight_px ?? 0,
      letter_spacing_em: cf.letter_spacing_em ?? null,
      text_transform: cf.text_transform ?? null,
      repeater_header_preset_id: cf.repeater_header_preset_id ?? null,
      repeater_body_preset_id: cf.repeater_body_preset_id ?? null,
      repeater_columns: cf.repeater_columns ?? 1,
      connector_preset_id: cf.connector_preset_id ?? null,
      names_connector: cf.names_connector ?? null,
      names_on_one_line: cf.names_on_one_line ?? false,
      names_line_spacing_mm: cf.names_line_spacing_mm ?? null,
      connector_is_accent_colored: cf.connector_is_accent_colored ?? false,
    };
    setSaveToBankConfig({ fieldType: cf.field_type, config, sourceFieldKey: cf.field_key });
    setSaveToBankName(cf.label);
    setSaveToBankStatus('idle');
  };

  // Insert field from bank
  const handleInsertFromBank = (templateId: string) => {
    setShowBankPicker(false);
    startTransition(async () => {
      const result = await insertFieldFromBank({ dpiId: dpi.id, templateId });
      if (result.success && result.field) {
        setCustomFieldsList((prev) => [...prev, result.field as DPICustomField]);
      }
    });
  };

  // Save template field to bank
  const handleSaveTemplateFieldToBank = (field: FieldEditState) => {
    const cfType: CustomFieldType =
      field.fieldType === 'paired_names' ? 'names'
        : field.fieldType === 'textarea' || field.fieldType === 'long_text' ? 'long_text'
          : 'short_text';
    const config: FieldTemplateConfig = {
      label: field.label ?? field.baseLabel,
      placeholder: field.placeholder ?? field.basePlaceholder,
      default_value: field.defaultValue ?? field.baseDefaultValue,
      section: field.section ?? 'main',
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
    setSaveToBankConfig({ fieldType: cfType, config, sourceFieldKey: field.fieldKey });
    setSaveToBankName(field.label ?? field.baseLabel);
    setSaveToBankStatus('idle');
  };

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
          isRemoved: ov?.is_removed ?? false,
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

  // Build preview values from current field edit defaults + custom fields
  const previewValues = useMemo(() => {
    const values = buildPreviewValues(fieldEdits);
    // Add custom field default values for preview
    for (const cf of customFieldsList) {
      if (cf.field_type === 'repeater') {
        try {
          const items: RepeaterItem[] = cf.default_value ? JSON.parse(cf.default_value) : [];
          items.forEach((item, idx) => {
            values[`${cf.field_key}_header_${idx}`] = item.header;
            values[`${cf.field_key}_body_${idx}`] = item.body;
          });
        } catch { /* empty */ }
      } else if (cf.default_value) {
        values[cf.field_key] = cf.default_value;
      } else if (cf.placeholder) {
        values[cf.field_key] = cf.placeholder;
      }
    }
    return values;
  }, [fieldEdits, customFieldsList]);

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
      is_removed: f.isRemoved ? true : null,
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
        customFields: customFieldsList,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fieldEdits, cardFrontUrl, customFieldsList]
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
        isRemoved: f.isRemoved ? true : null,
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
    <div className="bg-neutral-50">
      <main className="max-w-7xl mx-auto px-6 py-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <Link href="/admin/designs" className="text-[10px] text-neutral-400 hover:text-neutral-600 transition-colors">
              &larr; Back to designs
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
              placeholder="e.g. 5×7 Portrait — Centred Floral"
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

              {fieldEdits.filter((f) => !f.isRemoved).map((field) => (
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
                  onSaveToBank={() => handleSaveTemplateFieldToBank(field)}
                />
              ))}

              {/* Removed fields restore list */}
              {fieldEdits.filter((f) => f.isRemoved).length > 0 && (
                <div className="mt-3 pt-3 border-t border-dashed border-neutral-200">
                  <p className="text-[10px] text-neutral-400 mb-2">Removed fields</p>
                  <div className="space-y-1">
                    {fieldEdits.filter((f) => f.isRemoved).map((f) => (
                      <div key={f.layoutFieldId} className="flex items-center justify-between px-3 py-2 rounded border border-red-100 bg-red-50/30">
                        <span className="text-xs text-neutral-400 line-through">{f.baseLabel}</span>
                        <button
                          type="button"
                          className="text-[10px] text-blue-600 hover:text-blue-800 transition-colors"
                          onClick={() => updateField(f.layoutFieldId, { isRemoved: false })}
                        >
                          Restore
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Custom Fields */}
            <section className="bg-white rounded-lg border border-neutral-200 p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-neutral-700">Custom Fields</h2>
                  <p className="text-xs text-neutral-400 mt-0.5">Add extra fields unique to this design. Shown after template fields.</p>
                </div>
                {!addingFieldType && (
                  <div className="relative">
                    <select
                      className={`${selectCls} pr-8`}
                      value=""
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === '_from_bank') {
                          setShowBankPicker(true);
                        } else if (v) {
                          setAddingFieldType(v as CustomFieldType);
                          setNewFieldLabel('');
                        }
                      }}
                    >
                      <option value="">+ Add field...</option>
                      <option value="short_text">Short Text</option>
                      <option value="long_text">Long Text</option>
                      <option value="repeater">Repeater</option>
                      <option value="timeline">Timeline</option>
                      <option value="_from_bank">From Field Bank...</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Add field prompt */}
              {addingFieldType && (
                <div className="flex items-center gap-2 p-3 bg-neutral-50 rounded-lg border border-neutral-200">
                  <span className="text-xs text-neutral-500 shrink-0">
                    {addingFieldType === 'short_text' ? 'Short Text' : addingFieldType === 'long_text' ? 'Long Text' : addingFieldType === 'timeline' ? 'Timeline' : 'Repeater'}
                  </span>
                  <input
                    type="text"
                    className={numInputCls}
                    placeholder="Field label..."
                    value={newFieldLabel}
                    autoFocus
                    onChange={(e) => setNewFieldLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newFieldLabel.trim()) {
                        const label = newFieldLabel.trim();
                        startTransition(async () => {
                          const result = await addCustomField({ dpiId: dpi.id, fieldType: addingFieldType!, label });
                          if (result.success && result.field) {
                            setCustomFieldsList((prev) => [...prev, result.field as DPICustomField]);
                            setAddingFieldType(null);
                            setNewFieldLabel('');
                          }
                        });
                      }
                      if (e.key === 'Escape') { setAddingFieldType(null); setNewFieldLabel(''); }
                    }}
                  />
                  <button
                    type="button"
                    disabled={!newFieldLabel.trim() || isPending}
                    onClick={() => {
                      const label = newFieldLabel.trim();
                      if (!label) return;
                      startTransition(async () => {
                        const result = await addCustomField({ dpiId: dpi.id, fieldType: addingFieldType!, label });
                        if (result.success && result.field) {
                          setCustomFieldsList((prev) => [...prev, result.field as DPICustomField]);
                          setAddingFieldType(null);
                          setNewFieldLabel('');
                        }
                      });
                    }}
                    className="px-3 py-1.5 rounded text-xs font-medium bg-neutral-900 text-white hover:bg-neutral-800 disabled:opacity-40 whitespace-nowrap"
                  >
                    {isPending ? '...' : 'Add'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAddingFieldType(null); setNewFieldLabel(''); }}
                    className="text-neutral-300 hover:text-neutral-500 text-lg leading-none"
                  >
                    &times;
                  </button>
                </div>
              )}

              {/* Custom field list */}
              {customFieldsList.map((cf, idx) => (
                <CustomFieldCard
                  key={cf.id}
                  field={cf}
                  allPresets={allTypographyPresets}
                  presetMap={presetMap}
                  isDragging={dragCustomIdx === idx}
                  onDragStart={() => setDragCustomIdx(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragCustomIdx === null || dragCustomIdx === idx) return;
                    // Reorder in local state
                    setCustomFieldsList((prev) => {
                      const next = [...prev];
                      const [moved] = next.splice(dragCustomIdx, 1);
                      next.splice(idx, 0, moved);
                      return next;
                    });
                    setDragCustomIdx(idx);
                  }}
                  onDragEnd={() => {
                    setDragCustomIdx(null);
                    // Persist new order
                    startTransition(async () => {
                      await reorderCustomFields(dpi.id, customFieldsList.map((f) => f.id));
                    });
                  }}
                  onUpdate={(patch) => {
                    setCustomFieldsList((prev) =>
                      prev.map((f) => (f.id === cf.id ? { ...f, ...patch } : f))
                    );
                    startTransition(async () => {
                      await updateCustomField({ id: cf.id, ...patch });
                    });
                  }}
                  onDelete={() => {
                    if (!confirm(`Delete "${cf.label}"?`)) return;
                    setCustomFieldsList((prev) => prev.filter((f) => f.id !== cf.id));
                    startTransition(async () => {
                      await deleteCustomField(cf.id);
                    });
                  }}
                  onSaveToBank={() => handleSaveCustomFieldToBank(cf)}
                />
              ))}

              {customFieldsList.length === 0 && !addingFieldType && (
                <p className="text-xs text-neutral-300 text-center py-2">No custom fields added yet</p>
              )}

              {showBankPicker && (
                <FieldBankPicker
                  onSelect={handleInsertFromBank}
                  onClose={() => setShowBankPicker(false)}
                />
              )}
            </section>

            {/* Save to bank modal */}
            {saveToBankConfig && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={() => setSaveToBankConfig(null)}>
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
                    <button type="button" className="text-xs text-neutral-400 hover:text-neutral-600 px-3 py-1.5" onClick={() => setSaveToBankConfig(null)}>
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
  onSaveToBank,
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
            <button
              type="button"
              className="text-xs text-red-400 hover:text-red-600 transition-colors"
              onClick={() => onUpdate({ isRemoved: true })}
            >
              Remove field
            </button>
            {onRemove && !field.isRequired && (
              <button type="button" className="text-xs text-red-400 hover:text-red-600 transition-colors" onClick={onRemove}>
                Remove from template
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
          ) : isTextarea ? (
            <label>
              <span className="block text-[10px] text-neutral-400 mb-0.5">Default text {field.defaultValue !== null && <span className="text-blue-500">(overridden)</span>}</span>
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
            min={-1} max={2} step={0.05}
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
// CUSTOM FIELD CARD
// =============================================================================

function CustomFieldCard({
  field,
  allPresets,
  presetMap,
  isDragging,
  onDragStart,
  onDragOver,
  onDragEnd,
  onUpdate,
  onDelete,
  onSaveToBank,
}: {
  field: DPICustomField;
  allPresets: TypographyPreset[];
  presetMap: Map<string, TypographyPreset>;
  isDragging: boolean;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onUpdate: (patch: Partial<DPICustomField>) => void;
  onDelete: () => void;
  onSaveToBank: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const typeLabel =
    field.field_type === 'short_text' ? 'Short Text'
    : field.field_type === 'long_text' ? 'Long Text'
    : field.field_type === 'timeline' ? 'Timeline'
    : field.field_type === 'names' ? 'Names'
    : field.field_type === 'date' ? 'Date'
    : 'Repeater';

  // Parse repeater items
  const repeaterItems: RepeaterItem[] = field.field_type === 'repeater'
    ? (() => { try { return JSON.parse(field.default_value || '[]'); } catch { return []; } })()
    : [];

  const updateRepeaterItems = (items: RepeaterItem[]) => {
    onUpdate({ default_value: JSON.stringify(items) } as Partial<DPICustomField>);
  };

  return (
    <div
      draggable
      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; onDragStart(); }}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      className={`rounded-lg border transition-all ${
        isDragging ? 'border-blue-400 bg-blue-50 opacity-60' : 'border-neutral-200 bg-white'
      }`}
    >
      {/* Header */}
      <div className="flex items-center p-3 gap-2">
        {/* Drag handle */}
        <div className="cursor-grab active:cursor-grabbing text-neutral-300 hover:text-neutral-500 shrink-0" title="Drag to reorder">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
            <circle cx="3" cy="2" r="1"/><circle cx="9" cy="2" r="1"/>
            <circle cx="3" cy="6" r="1"/><circle cx="9" cy="6" r="1"/>
            <circle cx="3" cy="10" r="1"/><circle cx="9" cy="10" r="1"/>
          </svg>
        </div>

        <button type="button" className="flex-1 text-left min-w-0" onClick={() => setExpanded(!expanded)}>
          <span className="text-sm font-medium text-neutral-700">{field.label}</span>
          <span className="text-[10px] text-neutral-300 ml-2">{typeLabel}</span>
          <span className="text-[10px] text-neutral-200 font-mono ml-2">{field.field_key}</span>
        </button>

        <button
          type="button"
          onClick={onDelete}
          className="text-neutral-300 hover:text-red-500 transition-colors shrink-0"
          title="Delete field"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
        </button>

        <svg className={`h-3.5 w-3.5 text-neutral-400 transition-transform shrink-0 ${expanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} onClick={() => setExpanded(!expanded)} style={{ cursor: 'pointer' }}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </div>

      {/* Expanded content */}
      {expanded && (
        <div className="px-3 pb-3 space-y-3 border-t border-neutral-100 pt-3">
          <div className="flex justify-end">
            <button
              type="button"
              className="text-xs text-emerald-600 hover:text-emerald-800 transition-colors"
              onClick={onSaveToBank}
            >
              Save to Bank
            </button>
          </div>
          {/* Label */}
          <label>
            <span className="block text-[10px] text-neutral-400 mb-0.5">Label</span>
            <input
              type="text"
              className={numInputCls}
              value={field.label}
              onChange={(e) => onUpdate({ label: e.target.value } as Partial<DPICustomField>)}
            />
          </label>

          {/* Short/Long text: placeholder + default */}
          {(field.field_type === 'short_text' || field.field_type === 'long_text') && (
            <>
              <label>
                <span className="block text-[10px] text-neutral-400 mb-0.5">Placeholder</span>
                <input
                  type="text"
                  className={numInputCls}
                  value={field.placeholder ?? ''}
                  placeholder="Placeholder text..."
                  onChange={(e) => onUpdate({ placeholder: e.target.value || null } as Partial<DPICustomField>)}
                />
              </label>
              <label>
                <span className="block text-[10px] text-neutral-400 mb-0.5">Default value (preview)</span>
                {field.field_type === 'long_text' ? (
                  <textarea
                    className={`${numInputCls} resize-y`}
                    rows={3}
                    value={field.default_value ?? ''}
                    placeholder="Default text for preview..."
                    onChange={(e) => onUpdate({ default_value: e.target.value || null } as Partial<DPICustomField>)}
                  />
                ) : (
                  <input
                    type="text"
                    className={numInputCls}
                    value={field.default_value ?? ''}
                    placeholder="Default text for preview..."
                    onChange={(e) => onUpdate({ default_value: e.target.value || null } as Partial<DPICustomField>)}
                  />
                )}
              </label>

              {/* Typography preset */}
              <label>
                <span className="block text-[10px] text-neutral-400 mb-0.5">
                  Font preset
                  {!field.typography_preset_id && <span className="text-neutral-300 ml-1">(default: Montserrat 10pt)</span>}
                </span>
                <select
                  className={selectCls}
                  value={field.typography_preset_id ?? ''}
                  onChange={(e) => onUpdate({ typography_preset_id: e.target.value || null } as Partial<DPICustomField>)}
                >
                  <option value="">Default (Montserrat 10pt)</option>
                  {allPresets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.font_family} {p.font_size_pt}pt
                    </option>
                  ))}
                </select>
              </label>

              {/* Accent colour */}
              <label className="flex items-center gap-2 py-1">
                <input
                  type="checkbox"
                  className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900/10"
                  checked={field.is_accent_colored}
                  onChange={(e) => onUpdate({ is_accent_colored: e.target.checked } as Partial<DPICustomField>)}
                />
                <span className="text-xs text-neutral-500">Use accent colour</span>
              </label>
            </>
          )}

          {/* Timeline config */}
          {field.field_type === 'timeline' && (
            <div className="space-y-3">
              <p className="text-xs text-neutral-500">
                Adds an interactive timeline to Panel 3. Customers can customise event names, times, and icons (3–9 events).
              </p>
              <div className="p-2.5 bg-neutral-50 rounded border border-neutral-100 space-y-2">
                <p className="text-[10px] text-neutral-400 font-medium uppercase tracking-wider">Default Events</p>
                <p className="text-xs text-neutral-500">Ceremony, Drinks, Dinner, First Dance, Cake, Party, Carriages</p>
              </div>
              <div className="p-2.5 bg-neutral-50 rounded border border-neutral-100 space-y-1.5">
                <p className="text-[10px] text-neutral-400 font-medium uppercase tracking-wider">Icon Bank</p>
                <p className="text-xs text-neutral-500">Icons loaded from <span className="font-mono text-[10px]">/public/icons/</span> — add SVGs named by key (e.g. church.svg, cake.svg)</p>
              </div>
            </div>
          )}

          {/* Repeater items */}
          {field.field_type === 'repeater' && (
            <div className="space-y-3">
              <p className="text-[10px] text-neutral-400 font-medium uppercase tracking-wider">Repeater Items</p>
              {repeaterItems.map((item, idx) => (
                <div key={idx} className="p-2 bg-neutral-50 rounded border border-neutral-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-neutral-400 font-medium">Item {idx + 1}</span>
                    <button
                      type="button"
                      className="text-[10px] text-red-400 hover:text-red-600"
                      onClick={() => {
                        const next = repeaterItems.filter((_, i) => i !== idx);
                        updateRepeaterItems(next);
                      }}
                    >
                      Remove
                    </button>
                  </div>
                  <input
                    type="text"
                    className={numInputCls}
                    placeholder="Header..."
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
                    placeholder="Body text..."
                    value={item.body}
                    onChange={(e) => {
                      const next = [...repeaterItems];
                      next[idx] = { ...next[idx], body: e.target.value };
                      updateRepeaterItems(next);
                    }}
                  />
                </div>
              ))}
              <button
                type="button"
                className="w-full py-2 text-xs text-neutral-500 border border-dashed border-neutral-200 rounded-lg hover:bg-neutral-50 transition-colors"
                onClick={() => {
                  const next = [...repeaterItems, { header: 'New Heading', body: 'Description text' }];
                  updateRepeaterItems(next);
                }}
              >
                + Add item
              </button>

              {/* Repeater typography presets */}
              <div className="border-t border-neutral-100 pt-3 space-y-2">
                <p className="text-[10px] text-neutral-400 font-medium uppercase tracking-wider">Repeater Typography</p>
                <label>
                  <span className="block text-[10px] text-neutral-400 mb-0.5">
                    Header preset
                    {!field.repeater_header_preset_id && <span className="text-neutral-300 ml-1">(default: Montserrat 7.5pt uppercase)</span>}
                  </span>
                  <select
                    className={selectCls}
                    value={field.repeater_header_preset_id ?? ''}
                    onChange={(e) => onUpdate({ repeater_header_preset_id: e.target.value || null } as Partial<DPICustomField>)}
                  >
                    <option value="">Default (Montserrat 7.5pt uppercase)</option>
                    {allPresets.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} — {p.font_family} {p.font_size_pt}pt</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="block text-[10px] text-neutral-400 mb-0.5">
                    Body preset
                    {!field.repeater_body_preset_id && <span className="text-neutral-300 ml-1">(default: Montserrat 9pt)</span>}
                  </span>
                  <select
                    className={selectCls}
                    value={field.repeater_body_preset_id ?? ''}
                    onChange={(e) => onUpdate({ repeater_body_preset_id: e.target.value || null } as Partial<DPICustomField>)}
                  >
                    <option value="">Default (Montserrat 9pt)</option>
                    {allPresets.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} — {p.font_family} {p.font_size_pt}pt</option>
                    ))}
                  </select>
                </label>

                {/* Accent colour for headers */}
                <label className="flex items-center gap-2 py-1">
                  <input
                    type="checkbox"
                    className="rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900/10"
                    checked={field.is_accent_colored}
                    onChange={(e) => onUpdate({ is_accent_colored: e.target.checked } as Partial<DPICustomField>)}
                  />
                  <span className="text-xs text-neutral-500">Headers use accent colour</span>
                </label>

                {/* Column layout */}
                <div className="flex items-center gap-3 pt-1">
                  <span className="text-xs text-neutral-500">Columns</span>
                  <div className="flex rounded-lg border border-neutral-200 overflow-hidden">
                    <button
                      type="button"
                      className={`px-3 py-1.5 text-xs transition-colors ${
                        (field.repeater_columns ?? 1) === 1
                          ? 'bg-neutral-900 text-white'
                          : 'bg-white text-neutral-500 hover:bg-neutral-50'
                      }`}
                      onClick={() => onUpdate({ repeater_columns: 1 } as Partial<DPICustomField>)}
                    >
                      1 Column
                    </button>
                    <button
                      type="button"
                      className={`px-3 py-1.5 text-xs transition-colors ${
                        field.repeater_columns === 2
                          ? 'bg-neutral-900 text-white'
                          : 'bg-white text-neutral-500 hover:bg-neutral-50'
                      }`}
                      onClick={() => onUpdate({ repeater_columns: 2 } as Partial<DPICustomField>)}
                    >
                      2 Columns
                    </button>
                  </div>
                </div>
              </div>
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
