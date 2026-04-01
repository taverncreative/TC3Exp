'use client';

import { useState, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArtboardPreview } from '@/components/artboard-preview';
import { derivePanels } from '@/lib/engine/derive-panels';
import { validateFoldLines } from '@/lib/engine/derive-panels';
import { createArtboardTemplate } from './actions';
import type { FoldLineSpec, DerivedPanel } from '@/lib/types/artboard';
import type { FieldTemplate } from '@/lib/types/schema';

// =============================================================================
// CONSTANTS
// =============================================================================

const INCH_TO_MM = 25.4;

const TYPE_COLORS: Record<string, string> = {
  short_text: 'bg-blue-100 text-blue-700',
  long_text: 'bg-indigo-100 text-indigo-700',
  repeater: 'bg-purple-100 text-purple-700',
  names: 'bg-pink-100 text-pink-700',
  date: 'bg-amber-100 text-amber-700',
  timeline: 'bg-emerald-100 text-emerald-700',
};

// =============================================================================
// TYPES
// =============================================================================

interface PanelFieldEntry {
  id: string; // unique within this session
  field_template_id: string;
  field_template_name: string;
  field_type: string;
  sort_order: number;
}

interface PanelState {
  panel_key: string;
  side: 'front' | 'back';
  fields: PanelFieldEntry[];
}

// =============================================================================
// MAIN COMPONENT
// =============================================================================

interface ArtboardCreatorClientProps {
  fieldTemplates: FieldTemplate[];
}

export function ArtboardCreatorClient({ fieldTemplates }: ArtboardCreatorClientProps) {
  const router = useRouter();

  // Canvas settings
  const [name, setName] = useState('');
  const [widthValue, setWidthValue] = useState(127);
  const [heightValue, setHeightValue] = useState(177.8);
  const [unit, setUnit] = useState<'mm' | 'inch'>('mm');
  const [bleedMm, setBleedMm] = useState(3);
  const [dpi, setDpi] = useState(300);
  const [twoSided, setTwoSided] = useState(false);

  // Fold lines
  const [foldLines, setFoldLines] = useState<FoldLineSpec[]>([]);
  const [newFoldAxis, setNewFoldAxis] = useState<'x' | 'y'>('x');
  const [newFoldPosition, setNewFoldPosition] = useState('');

  // Panel field assignments
  const [panelFields, setPanelFields] = useState<Map<string, PanelState>>(new Map());
  const [focusedPanel, setFocusedPanel] = useState<string | null>(null);
  const [addingFieldToPanel, setAddingFieldToPanel] = useState<string | null>(null);

  // Save state
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Computed values
  const widthMm = unit === 'inch' ? widthValue * INCH_TO_MM : widthValue;
  const heightMm = unit === 'inch' ? heightValue * INCH_TO_MM : heightValue;

  const panels = useMemo(
    () => derivePanels(widthMm, heightMm, foldLines),
    [widthMm, heightMm, foldLines],
  );

  const foldErrors = useMemo(
    () => validateFoldLines(widthMm, heightMm, foldLines),
    [widthMm, heightMm, foldLines],
  );

  // ── Handlers ──

  const addFoldLine = useCallback(() => {
    const pos = parseFloat(newFoldPosition);
    if (isNaN(pos) || pos <= 0) return;
    const positionMm = unit === 'inch' ? pos * INCH_TO_MM : pos;
    const newFold: FoldLineSpec = {
      id: crypto.randomUUID(),
      axis: newFoldAxis,
      position_mm: Math.round(positionMm * 100) / 100,
    };
    setFoldLines((prev) => [...prev, newFold]);
    setNewFoldPosition('');
  }, [newFoldAxis, newFoldPosition, unit]);

  const removeFoldLine = useCallback((id: string) => {
    setFoldLines((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const addFieldToPanel = useCallback((panelKey: string, template: FieldTemplate) => {
    setPanelFields((prev) => {
      const next = new Map(prev);
      const existing = next.get(panelKey) ?? { panel_key: panelKey, side: 'front' as const, fields: [] };
      const newField: PanelFieldEntry = {
        id: crypto.randomUUID(),
        field_template_id: template.id,
        field_template_name: template.name,
        field_type: template.field_type,
        sort_order: existing.fields.length,
      };
      next.set(panelKey, { ...existing, fields: [...existing.fields, newField] });
      return next;
    });
    setAddingFieldToPanel(null);
  }, []);

  const removeFieldFromPanel = useCallback((panelKey: string, fieldId: string) => {
    setPanelFields((prev) => {
      const next = new Map(prev);
      const existing = next.get(panelKey);
      if (!existing) return prev;
      const fields = existing.fields
        .filter((f) => f.id !== fieldId)
        .map((f, i) => ({ ...f, sort_order: i }));
      next.set(panelKey, { ...existing, fields });
      return next;
    });
  }, []);

  const moveField = useCallback((panelKey: string, fieldId: string, direction: 'up' | 'down') => {
    setPanelFields((prev) => {
      const next = new Map(prev);
      const existing = next.get(panelKey);
      if (!existing) return prev;
      const idx = existing.fields.findIndex((f) => f.id === fieldId);
      if (idx < 0) return prev;
      const newIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (newIdx < 0 || newIdx >= existing.fields.length) return prev;
      const fields = [...existing.fields];
      [fields[idx], fields[newIdx]] = [fields[newIdx], fields[idx]];
      next.set(panelKey, { ...existing, fields: fields.map((f, i) => ({ ...f, sort_order: i })) });
      return next;
    });
  }, []);

  const handleSave = useCallback(async () => {
    if (!name.trim()) {
      setError('Please enter a template name.');
      return;
    }
    if (widthMm <= 0 || heightMm <= 0) {
      setError('Dimensions must be positive.');
      return;
    }
    if (foldErrors.length > 0) {
      setError(foldErrors[0]);
      return;
    }

    setSaving(true);
    setError(null);

    const panelsInput = panels.map((panel) => {
      const state = panelFields.get(panel.key);
      return {
        panel_key: panel.key,
        side: state?.side ?? ('front' as const),
        fields: (state?.fields ?? []).map((f) => ({
          field_template_id: f.field_template_id,
          sort_order: f.sort_order,
        })),
      };
    });

    const result = await createArtboardTemplate({
      name: name.trim(),
      width_mm: widthMm,
      height_mm: heightMm,
      bleed_mm: bleedMm,
      dpi,
      two_sided: twoSided,
      fold_lines: foldLines,
      panels: panelsInput,
    });

    setSaving(false);

    if (result.success) {
      router.push('/admin/design-templates');
    } else {
      setError(result.error ?? 'Failed to save.');
    }
  }, [name, widthMm, heightMm, bleedMm, dpi, twoSided, foldLines, panels, panelFields, foldErrors, router]);

  // ── Render ──

  return (
    <main className="flex h-full">
      {/* Left: Canvas Settings */}
      <div className="w-64 shrink-0 border-r border-neutral-200 bg-neutral-50 p-4 overflow-y-auto space-y-5">
        <div>
          <h1 className="text-sm font-semibold text-neutral-800">Artboard Creator</h1>
          <p className="text-[10px] text-neutral-400 mt-0.5">Define canvas, folds, and fields</p>
        </div>

        {/* Template name */}
        <div>
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-500 mb-1">Template Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Gatefold Invitation"
            className="w-full rounded border border-neutral-300 bg-white px-2 py-1.5 text-xs text-neutral-800 focus:outline-none focus:border-neutral-500"
          />
        </div>

        {/* Dimensions */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Dimensions</label>
            <button
              onClick={() => setUnit((u) => u === 'mm' ? 'inch' : 'mm')}
              className="text-[9px] font-medium text-neutral-400 hover:text-neutral-600 uppercase"
            >
              {unit}
            </button>
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="text-[9px] text-neutral-400 block mb-0.5">Width</label>
              <input
                type="number"
                value={unit === 'inch' ? Math.round(widthValue / INCH_TO_MM * 100) / 100 : widthValue}
                onChange={(e) => {
                  const v = parseFloat(e.target.value) || 0;
                  setWidthValue(unit === 'inch' ? v * INCH_TO_MM : v);
                }}
                className="w-full rounded border border-neutral-300 bg-white px-2 py-1 text-xs text-neutral-800 focus:outline-none focus:border-neutral-500"
                step={unit === 'inch' ? 0.25 : 1}
              />
            </div>
            <div className="flex-1">
              <label className="text-[9px] text-neutral-400 block mb-0.5">Height</label>
              <input
                type="number"
                value={unit === 'inch' ? Math.round(heightValue / INCH_TO_MM * 100) / 100 : heightValue}
                onChange={(e) => {
                  const v = parseFloat(e.target.value) || 0;
                  setHeightValue(unit === 'inch' ? v * INCH_TO_MM : v);
                }}
                className="w-full rounded border border-neutral-300 bg-white px-2 py-1 text-xs text-neutral-800 focus:outline-none focus:border-neutral-500"
                step={unit === 'inch' ? 0.25 : 1}
              />
            </div>
          </div>
        </div>

        {/* Bleed + DPI */}
        <div className="flex gap-2">
          <div className="flex-1">
            <label className="text-[9px] text-neutral-400 block mb-0.5">Bleed (mm)</label>
            <input
              type="number"
              value={bleedMm}
              onChange={(e) => setBleedMm(parseFloat(e.target.value) || 0)}
              className="w-full rounded border border-neutral-300 bg-white px-2 py-1 text-xs text-neutral-800 focus:outline-none focus:border-neutral-500"
              min={0}
              step={0.5}
            />
          </div>
          <div className="flex-1">
            <label className="text-[9px] text-neutral-400 block mb-0.5">DPI</label>
            <input
              type="number"
              value={dpi}
              onChange={(e) => setDpi(parseInt(e.target.value) || 300)}
              className="w-full rounded border border-neutral-300 bg-white px-2 py-1 text-xs text-neutral-800 focus:outline-none focus:border-neutral-500"
              min={72}
              step={1}
            />
          </div>
        </div>

        {/* Two-sided */}
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={twoSided}
            onChange={(e) => setTwoSided(e.target.checked)}
            className="rounded border-neutral-300"
          />
          <span className="text-xs text-neutral-700">Two-sided (front + back)</span>
        </label>

        {/* Fold lines */}
        <div>
          <label className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 mb-1 block">Fold Lines</label>
          {foldLines.map((fold) => (
            <div key={fold.id} className="flex items-center gap-1 mb-1">
              <span className="text-[9px] font-medium text-neutral-500 w-6">
                {fold.axis === 'x' ? 'V' : 'H'}
              </span>
              <span className="text-xs text-neutral-700 flex-1">
                {fold.position_mm.toFixed(1)}mm
              </span>
              <button
                onClick={() => removeFoldLine(fold.id)}
                className="text-[9px] text-red-400 hover:text-red-600"
              >
                Remove
              </button>
            </div>
          ))}
          <div className="flex gap-1 mt-2">
            <select
              value={newFoldAxis}
              onChange={(e) => setNewFoldAxis(e.target.value as 'x' | 'y')}
              className="rounded border border-neutral-300 bg-white px-1 py-1 text-[10px] text-neutral-700"
            >
              <option value="x">Vertical</option>
              <option value="y">Horizontal</option>
            </select>
            <input
              type="number"
              value={newFoldPosition}
              onChange={(e) => setNewFoldPosition(e.target.value)}
              placeholder={unit}
              className="flex-1 rounded border border-neutral-300 bg-white px-2 py-1 text-xs text-neutral-800 focus:outline-none focus:border-neutral-500"
              step={unit === 'inch' ? 0.25 : 1}
              min={0}
            />
            <button
              onClick={addFoldLine}
              className="rounded bg-neutral-800 px-2 py-1 text-[10px] font-medium text-white hover:bg-neutral-700"
            >
              Add
            </button>
          </div>
          {foldErrors.length > 0 && (
            <p className="text-[9px] text-red-500 mt-1">{foldErrors[0]}</p>
          )}
        </div>

        {/* Save */}
        <div className="pt-3 border-t border-neutral-200">
          {error && <p className="text-[10px] text-red-500 mb-2">{error}</p>}
          <button
            onClick={handleSave}
            disabled={saving}
            className="w-full rounded bg-neutral-900 px-3 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save as Design Template'}
          </button>
        </div>
      </div>

      {/* Centre: Preview */}
      <div className="flex-1 flex items-center justify-center bg-neutral-100 p-6 overflow-auto">
        <div className="w-full max-w-lg">
          <ArtboardPreview
            widthMm={widthMm}
            heightMm={heightMm}
            foldLines={foldLines}
            panels={panels}
            focusedPanel={focusedPanel}
            showPanelLabels={true}
            onPanelClick={setFocusedPanel}
            designMode={true}
          />
          <div className="flex items-center justify-center gap-3 mt-3">
            <span className="text-[10px] text-neutral-400">
              {widthMm.toFixed(1)} x {heightMm.toFixed(1)} mm
            </span>
            <span className="text-[10px] text-neutral-400">
              {panels.length} panel{panels.length !== 1 ? 's' : ''}
            </span>
            <span className="text-[10px] text-neutral-400">
              {foldLines.length} fold{foldLines.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Right: Panel Fields */}
      <div className="w-72 shrink-0 border-l border-neutral-200 bg-neutral-50 p-4 overflow-y-auto">
        <h2 className="text-xs font-semibold text-neutral-800 mb-3">Panel Fields</h2>

        {panels.length === 0 && (
          <p className="text-[10px] text-neutral-400">No panels yet. Add fold lines to create panels.</p>
        )}

        {panels.map((panel) => {
          const state = panelFields.get(panel.key);
          const fields = state?.fields ?? [];
          const isExpanded = focusedPanel === panel.key || focusedPanel == null;

          return (
            <div
              key={panel.key}
              className={`mb-3 rounded-lg border transition-colors ${
                focusedPanel === panel.key
                  ? 'border-neutral-400 bg-white'
                  : 'border-neutral-200 bg-white/50'
              }`}
            >
              {/* Panel header */}
              <button
                className="w-full flex items-center justify-between px-3 py-2"
                onClick={() => setFocusedPanel(focusedPanel === panel.key ? null : panel.key)}
              >
                <span className="text-xs font-medium text-neutral-700">{panel.label}</span>
                <span className="text-[9px] text-neutral-400">
                  {panel.width_mm.toFixed(0)} x {panel.height_mm.toFixed(0)}mm
                </span>
              </button>

              {/* Panel fields */}
              {isExpanded && (
                <div className="px-3 pb-3 space-y-1">
                  {fields.map((field, idx) => (
                    <div key={field.id} className="flex items-center gap-1 py-1">
                      <span className={`text-[8px] px-1 py-0.5 rounded font-medium ${TYPE_COLORS[field.field_type] ?? 'bg-neutral-100 text-neutral-600'}`}>
                        {field.field_type}
                      </span>
                      <span className="text-[10px] text-neutral-700 flex-1 truncate">
                        {field.field_template_name}
                      </span>
                      <div className="flex gap-0.5">
                        <button
                          onClick={() => moveField(panel.key, field.id, 'up')}
                          disabled={idx === 0}
                          className="text-[9px] text-neutral-400 hover:text-neutral-600 disabled:opacity-30"
                        >
                          Up
                        </button>
                        <button
                          onClick={() => moveField(panel.key, field.id, 'down')}
                          disabled={idx === fields.length - 1}
                          className="text-[9px] text-neutral-400 hover:text-neutral-600 disabled:opacity-30"
                        >
                          Dn
                        </button>
                        <button
                          onClick={() => removeFieldFromPanel(panel.key, field.id)}
                          className="text-[9px] text-red-400 hover:text-red-600"
                        >
                          x
                        </button>
                      </div>
                    </div>
                  ))}

                  {/* Add field button / picker */}
                  {addingFieldToPanel === panel.key ? (
                    <div className="mt-2 border border-neutral-200 rounded bg-white max-h-40 overflow-y-auto">
                      {fieldTemplates.length === 0 && (
                        <p className="text-[10px] text-neutral-400 p-2">No field templates in bank.</p>
                      )}
                      {fieldTemplates.map((ft) => (
                        <button
                          key={ft.id}
                          onClick={() => addFieldToPanel(panel.key, ft)}
                          className="w-full text-left px-2 py-1.5 hover:bg-neutral-50 flex items-center gap-2 border-b border-neutral-100 last:border-b-0"
                        >
                          <span className={`text-[8px] px-1 py-0.5 rounded font-medium ${TYPE_COLORS[ft.field_type] ?? 'bg-neutral-100 text-neutral-600'}`}>
                            {ft.field_type}
                          </span>
                          <span className="text-[10px] text-neutral-700 truncate">{ft.name}</span>
                        </button>
                      ))}
                      <button
                        onClick={() => setAddingFieldToPanel(null)}
                        className="w-full text-[9px] text-neutral-400 hover:text-neutral-600 py-1"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setAddingFieldToPanel(panel.key)}
                      className="text-[10px] text-neutral-500 hover:text-neutral-700 font-medium mt-1"
                    >
                      + Add Field
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </main>
  );
}
