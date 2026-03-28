'use client';

import { useState } from 'react';
import type {
  EffectiveFieldDefinition,
  CustomerFieldValues,
  PairedNamesValue,
} from '@/lib/types/schema';

interface PersonalisationFormProps {
  fields: EffectiveFieldDefinition[];
  values: CustomerFieldValues;
  onChange: (values: CustomerFieldValues) => void;
  validationErrors?: string[];
}

export function PersonalisationForm({
  fields,
  values,
  onChange,
  validationErrors = [],
}: PersonalisationFormProps) {
  const frontFields = fields.filter(
    (f) => f.side === 'front' && f.field_type !== 'static_copy' && !f.is_hidden
  );

  // Split by required: required fields always visible, optional in collapsed section
  const mainFields = frontFields.filter((f) => f.is_required);
  const detailFields = frontFields.filter((f) => !f.is_required);

  const updateValue = (key: string, val: string | PairedNamesValue) => {
    onChange({ ...values, [key]: val });
  };

  return (
    <div className="space-y-4">
      {/* Main fields — always visible */}
      <div className="space-y-3">
        {mainFields.map((field) => (
          <FieldInput
            key={field.field_key}
            field={field}
            value={values[field.field_key]}
            onChange={(val) => updateValue(field.field_key, val)}
            hasError={validationErrors.includes(field.field_key)}
          />
        ))}
      </div>

      {/* Details fields — collapsible */}
      {detailFields.length > 0 && (
        <CollapsibleSection label="Optional Fields">
          <div className="space-y-3">
            {detailFields.map((field) => (
              <FieldInput
                key={field.field_key}
                field={field}
                value={values[field.field_key]}
                onChange={(val) => updateValue(field.field_key, val)}
              />
            ))}
          </div>
        </CollapsibleSection>
      )}
    </div>
  );
}

// =============================================================================
// FIELD INPUT
// =============================================================================

function FieldInput({
  field,
  value,
  onChange,
  hasError,
}: {
  field: EffectiveFieldDefinition;
  value: string | PairedNamesValue | undefined;
  onChange: (val: string | PairedNamesValue) => void;
  hasError?: boolean;
}) {
  let input: React.ReactNode;

  switch (field.field_type) {
    case 'paired_names':
      input = (
        <PairedNamesInput
          field={field}
          value={value as PairedNamesValue | undefined}
          onChange={onChange}
        />
      );
      break;
    case 'date':
      input = (
        <DateInput
          field={field}
          value={value as string | undefined}
          onChange={(v) => onChange(v)}
        />
      );
      break;
    case 'time':
      input = (
        <TimeInput
          field={field}
          value={value as string | undefined}
          onChange={(v) => onChange(v)}
        />
      );
      break;
    case 'textarea':
      input = (
        <TextareaInput
          field={field}
          value={value as string | undefined}
          onChange={(v) => onChange(v)}
        />
      );
      break;
    default:
      input = (
        <TextInput
          field={field}
          value={value as string | undefined}
          onChange={(v) => onChange(v)}
        />
      );
  }

  return (
    <div className={hasError ? 'rounded-lg ring-1 ring-red-300 p-0.5' : ''}>
      {input}
      {hasError && (
        <p className="text-[10px] text-red-400 mt-0.5 ml-1">This field is required</p>
      )}
    </div>
  );
}

// =============================================================================
// INPUT COMPONENTS
// =============================================================================

const inputClasses =
  'w-full rounded-lg border border-brand-200 bg-white px-3 py-2.5 text-sm text-brand-900 placeholder:text-brand-200 focus:outline-none focus:ring-2 focus:ring-brand-900/10 focus:border-brand-900/30 transition-colors';

const inputErrorClasses =
  'w-full rounded-lg border border-red-300 bg-red-50/30 px-3 py-2.5 text-sm text-brand-900 placeholder:text-red-300 focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-red-400 transition-colors';

const labelClasses = 'block text-xs font-medium text-brand-900/60 mb-1';

function TextInput({
  field,
  value,
  onChange,
}: {
  field: EffectiveFieldDefinition;
  value: string | undefined;
  onChange: (val: string) => void;
}) {
  return (
    <label>
      <span className={labelClasses}>{field.label}</span>
      <input
        type="text"
        className={inputClasses}
        placeholder={field.placeholder ?? ''}
        value={value ?? ''}
        maxLength={field.max_characters ?? undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function TextareaInput({
  field,
  value,
  onChange,
}: {
  field: EffectiveFieldDefinition;
  value: string | undefined;
  onChange: (val: string) => void;
}) {
  return (
    <label>
      <span className={labelClasses}>{field.label}</span>
      <textarea
        className={`${inputClasses} resize-none`}
        placeholder={field.placeholder ?? ''}
        value={value ?? ''}
        rows={field.max_lines ?? 3}
        maxLength={field.max_characters ?? undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function PairedNamesInput({
  field,
  value,
  onChange,
}: {
  field: EffectiveFieldDefinition;
  value: PairedNamesValue | undefined;
  onChange: (val: PairedNamesValue) => void;
}) {
  const current: PairedNamesValue = value ?? {
    name1: '',
    name2: '',
    connector: field.names_connector ?? '&',
  };

  const update = (patch: Partial<PairedNamesValue>) => {
    onChange({ ...current, ...patch });
  };

  return (
    <div>
      <span className={labelClasses}>{field.label}</span>
      <div className="flex items-center gap-2">
        <input
          type="text"
          className={inputClasses}
          placeholder="First name"
          value={current.name1}
          onChange={(e) => update({ name1: e.target.value })}
        />
        <span className="text-sm text-brand-900/40 shrink-0">
          {current.connector}
        </span>
        <input
          type="text"
          className={inputClasses}
          placeholder="Second name"
          value={current.name2}
          onChange={(e) => update({ name2: e.target.value })}
        />
      </div>
    </div>
  );
}

function DateInput({
  field,
  value,
  onChange,
}: {
  field: EffectiveFieldDefinition;
  value: string | undefined;
  onChange: (val: string) => void;
}) {
  return (
    <label>
      <span className={labelClasses}>{field.label}</span>
      <input
        type="date"
        className={inputClasses}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function TimeInput({
  field,
  value,
  onChange,
}: {
  field: EffectiveFieldDefinition;
  value: string | undefined;
  onChange: (val: string) => void;
}) {
  return (
    <label>
      <span className={labelClasses}>{field.label}</span>
      <input
        type="time"
        className={inputClasses}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

// =============================================================================
// COLLAPSIBLE SECTION
// =============================================================================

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
      {open && <div className="mt-3">{children}</div>}
    </div>
  );
}
