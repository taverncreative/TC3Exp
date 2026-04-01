'use client';

import { useState, useCallback, useMemo } from 'react';
import { TimelineEditor } from './timeline-editor';
import { RsvpEditor } from './rsvp-editor';
import type { CustomerFieldValues, PairedNamesValue, EffectiveFieldDefinition } from '@/lib/types/schema';
import type { PanelWarning } from '@/app/products/[slug]/concertina-page-client';

type PanelNumber = 1 | 2 | 3 | 4;

const PANEL_LABELS: Record<PanelNumber, string> = {
  1: 'Cover',
  2: 'Invitation',
  3: 'Timeline',
  4: 'RSVP',
};

const PANEL_KEY_TO_NUMBER: Record<string, PanelNumber> = {
  panel_1: 1,
  panel_2: 2,
  panel_3: 3,
  panel_4: 4,
};

interface ConcertinaFormProps {
  fields: EffectiveFieldDefinition[];
  values: CustomerFieldValues;
  onChange: (values: CustomerFieldValues) => void;
  panelWarnings?: PanelWarning[];
  /** Controlled active panel — when provided, the form uses this instead of internal state */
  activePanel?: number;
  /** Called when the active panel changes */
  onPanelChange?: (panel: number) => void;
  /** Set of field keys currently disabled/hidden by the customer */
  disabledFields?: Set<string>;
  /** Callback to toggle a field's disabled state */
  onToggleField?: (fieldKey: string) => void;
}

/** Fields merged into the date/location line by the resolver — not shown as separate inputs */
const MERGED_FIELD_KEYS = new Set(['venue_name', 'venue_address']);

// ─── Individual field renderers ───────────────────────────────────────────────

function PairedNamesField({
  field,
  values,
  onChange,
}: {
  field: EffectiveFieldDefinition;
  values: CustomerFieldValues;
  onChange: (values: CustomerFieldValues) => void;
}) {
  const names = (values[field.field_key] as PairedNamesValue) || {
    name1: '',
    name2: '',
    connector: field.names_connector || '&',
  };

  const updateName = (part: keyof PairedNamesValue, value: string | boolean) => {
    onChange({
      ...values,
      [field.field_key]: { ...names, [part]: value },
    });
  };

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Name 1
          </label>
          <input
            type="text"
            value={names.name1}
            onChange={(e) => updateName('name1', e.target.value)}
            placeholder={field.placeholder || 'Alice'}
            className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Name 2
          </label>
          <input
            type="text"
            value={names.name2}
            onChange={(e) => updateName('name2', e.target.value)}
            placeholder="James"
            className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
          />
        </div>
      </div>
      {!field.names_on_one_line && (
        <label className="flex items-center gap-2 py-1">
          <input
            type="checkbox"
            className="rounded border-gray-300 text-gray-900 focus:ring-gray-900/10"
            checked={!!names.names_on_two_lines}
            onChange={(e) => updateName('names_on_two_lines', e.target.checked)}
          />
          <span className="text-sm text-gray-600">Split names over two lines</span>
        </label>
      )}
    </>
  );
}

function TextField({
  field,
  values,
  onChange,
  isDisabled,
  onToggle,
}: {
  field: EffectiveFieldDefinition;
  values: CustomerFieldValues;
  onChange: (values: CustomerFieldValues) => void;
  isDisabled?: boolean;
  onToggle?: () => void;
}) {
  const value = (values[field.field_key] as string) || '';

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {field.label}
      </label>
      <div className={isDisabled ? 'opacity-40 pointer-events-none' : ''}>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange({ ...values, [field.field_key]: e.target.value })}
          placeholder={field.placeholder || ''}
          maxLength={field.max_characters ?? undefined}
          className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
        />
      </div>
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          className="mt-1 text-[10px] text-brand-900/35 hover:text-brand-900/60 transition-colors"
        >
          {isDisabled ? 'Show on invitation' : 'Hide from invitation'}
        </button>
      )}
    </div>
  );
}

function TextareaField({
  field,
  values,
  onChange,
  isDisabled,
  onToggle,
}: {
  field: EffectiveFieldDefinition;
  values: CustomerFieldValues;
  onChange: (values: CustomerFieldValues) => void;
  isDisabled?: boolean;
  onToggle?: () => void;
}) {
  const value = (values[field.field_key] as string) || '';

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {field.label}
      </label>
      <div className={isDisabled ? 'opacity-40 pointer-events-none' : ''}>
        <textarea
          value={value}
          onChange={(e) => onChange({ ...values, [field.field_key]: e.target.value })}
          placeholder={field.placeholder || ''}
          maxLength={field.max_characters ?? undefined}
          rows={field.max_lines ?? 3}
          className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
        />
      </div>
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          className="mt-1 text-[10px] text-brand-900/35 hover:text-brand-900/60 transition-colors"
        >
          {isDisabled ? 'Show on invitation' : 'Hide from invitation'}
        </button>
      )}
    </div>
  );
}

function DateField({
  field,
  values,
  onChange,
  isDisabled,
  onToggle,
}: {
  field: EffectiveFieldDefinition;
  values: CustomerFieldValues;
  onChange: (values: CustomerFieldValues) => void;
  isDisabled?: boolean;
  onToggle?: () => void;
}) {
  const value = (values[field.field_key] as string) || '';

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">
        {field.label}
      </label>
      <div className={isDisabled ? 'opacity-40 pointer-events-none' : ''}>
        <input
          type="date"
          value={value}
          onChange={(e) => onChange({ ...values, [field.field_key]: e.target.value })}
          className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
        />
      </div>
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          className="mt-1 text-[10px] text-brand-900/35 hover:text-brand-900/60 transition-colors"
        >
          {isDisabled ? 'Show on invitation' : 'Hide from invitation'}
        </button>
      )}
    </div>
  );
}

function FormField({
  field,
  values,
  onChange,
  isDisabled,
  onToggle,
}: {
  field: EffectiveFieldDefinition;
  values: CustomerFieldValues;
  onChange: (values: CustomerFieldValues) => void;
  isDisabled?: boolean;
  onToggle?: () => void;
}) {
  switch (field.field_type) {
    case 'paired_names':
      return <PairedNamesField field={field} values={values} onChange={onChange} />;
    case 'date':
    case 'time':
      return <DateField field={field} values={values} onChange={onChange} isDisabled={isDisabled} onToggle={onToggle} />;
    case 'textarea':
      return <TextareaField field={field} values={values} onChange={onChange} isDisabled={isDisabled} onToggle={onToggle} />;
    case 'text':
    default:
      return <TextField field={field} values={values} onChange={onChange} isDisabled={isDisabled} onToggle={onToggle} />;
  }
}

// ─── Collapsible section for optional fields ─────────────────────────────────

function CollapsibleSection({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border-t border-brand-200/60 pt-3">
      <button
        type="button"
        className="flex w-full items-center justify-between py-1 text-xs font-medium text-brand-900/50 hover:text-brand-900/70 transition-colors"
        onClick={() => setOpen(!open)}
      >
        <span>{label}</span>
        <svg
          className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && <div className="mt-3 space-y-3">{children}</div>}
    </div>
  );
}

// ─── Main form component ──────────────────────────────────────────────────────

export function ConcertinaForm({
  fields,
  values,
  onChange,
  panelWarnings = [],
  activePanel: controlledPanel,
  onPanelChange,
  disabledFields,
  onToggleField,
}: ConcertinaFormProps) {
  const [internalPanel, setInternalPanel] = useState<PanelNumber>(1);
  const activePanel = (controlledPanel as PanelNumber) ?? internalPanel;

  const handlePanelChange = useCallback((panel: PanelNumber) => {
    setInternalPanel(panel);
    onPanelChange?.(panel);
  }, [onPanelChange]);

  const warningsByPanel = new Map(panelWarnings.map((w) => [w.panel, w]));

  // Group visible fields by panel, excluding hidden/removed/static_copy
  const fieldsByPanel = useMemo(() => {
    const map: Record<PanelNumber, EffectiveFieldDefinition[]> = { 1: [], 2: [], 3: [], 4: [] };
    for (const f of fields) {
      if (f.side !== 'front') continue;
      if (f.is_hidden || f.is_removed) continue;
      if (f.field_type === 'static_copy') continue;
      if (MERGED_FIELD_KEYS.has(f.field_key)) continue;
      const panelNum = PANEL_KEY_TO_NUMBER[f.section];
      if (panelNum) {
        map[panelNum].push(f);
      }
    }
    // Sort by sort_order within each panel
    for (const key of [1, 2, 3, 4] as PanelNumber[]) {
      map[key].sort((a, b) => a.sort_order - b.sort_order);
    }
    return map;
  }, [fields]);

  // Split fields into required (always visible) and optional (collapsible)
  const splitFields = useCallback((panelFields: EffectiveFieldDefinition[]) => {
    const required = panelFields.filter((f) => f.is_required);
    const optional = panelFields.filter((f) => !f.is_required);
    return { required, optional };
  }, []);

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200">
      {/* Panel switcher */}
      <div className="flex border-b border-gray-200" role="tablist" aria-label="Panel editor">
        {([1, 2, 3, 4] as PanelNumber[]).map((panel) => (
          <button
            key={panel}
            type="button"
            role="tab"
            aria-selected={activePanel === panel}
            aria-controls={`panel-${panel}`}
            onClick={() => handlePanelChange(panel)}
            className={`flex-1 px-3 py-2.5 text-sm font-medium transition-colors relative ${
              activePanel === panel
                ? 'text-gray-900 border-b-2 border-gray-900 -mb-px'
                : 'text-gray-400 hover:text-gray-600'
            }`}
          >
            {PANEL_LABELS[panel]}
            {warningsByPanel.has(panel) && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400" aria-label="Has warnings" />
            )}
          </button>
        ))}
      </div>

      {/* Panel content */}
      <div className="p-4" role="tabpanel" id={`panel-${activePanel}`}>
        {/* Panels 1 & 2: dynamic fields from effectiveState */}
        {(activePanel === 1 || activePanel === 2) && (() => {
          const { required, optional } = splitFields(fieldsByPanel[activePanel]);
          return (
            <>
              <div className="space-y-3">
                {required.length === 0 && optional.length === 0 && (
                  <p className="text-sm text-gray-400 italic">No editable fields on this panel</p>
                )}
                {required.map((field) => (
                  <FormField
                    key={field.field_key}
                    field={field}
                    values={values}
                    onChange={onChange}
                    isDisabled={disabledFields?.has(field.field_key)}
                    onToggle={onToggleField ? () => onToggleField(field.field_key) : undefined}
                  />
                ))}
              </div>

              {optional.length > 0 && (
                <CollapsibleSection label="Optional Fields">
                  {optional.map((field) => (
                    <FormField
                      key={field.field_key}
                      field={field}
                      values={values}
                      onChange={onChange}
                      isDisabled={disabledFields?.has(field.field_key)}
                      onToggle={onToggleField ? () => onToggleField(field.field_key) : undefined}
                    />
                  ))}
                </CollapsibleSection>
              )}
            </>
          );
        })()}

        {/* Panel 3: Timeline editor */}
        {activePanel === 3 && (
          <TimelineEditor values={values} onChange={onChange} />
        )}

        {/* Panel 4: RSVP editor */}
        {activePanel === 4 && (
          <RsvpEditor values={values} onChange={onChange} />
        )}

        {/* Inline panel warning */}
        {warningsByPanel.has(activePanel) && (
          <div className="mt-3 px-3 py-2 rounded bg-amber-50 border border-amber-200 text-xs text-amber-700">
            {warningsByPanel.get(activePanel)!.message}
          </div>
        )}
      </div>
    </div>
  );
}
