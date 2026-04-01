'use client';

import { useState, useEffect } from 'react';
import { loadFieldBank } from '@/app/admin/field-bank/actions';
import type { FieldTemplate, CustomFieldType } from '@/lib/types/schema';

const TYPE_LABELS: Record<CustomFieldType, string> = {
  short_text: 'Short Text',
  long_text: 'Long Text',
  repeater: 'Repeater',
  names: 'Names',
  date: 'Date',
  timeline: 'Timeline',
};

const TYPE_COLORS: Record<CustomFieldType, string> = {
  short_text: 'bg-blue-100 text-blue-700',
  long_text: 'bg-indigo-100 text-indigo-700',
  repeater: 'bg-purple-100 text-purple-700',
  names: 'bg-pink-100 text-pink-700',
  date: 'bg-amber-100 text-amber-700',
  timeline: 'bg-emerald-100 text-emerald-700',
};

interface FieldBankPickerProps {
  onSelect: (templateId: string) => void;
  onClose: () => void;
}

export function FieldBankPicker({ onSelect, onClose }: FieldBankPickerProps) {
  const [templates, setTemplates] = useState<FieldTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadFieldBank().then((res) => {
      setTemplates(res.templates ?? []);
      setLoading(false);
    });
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={onClose}>
      <div
        className="bg-white rounded-lg shadow-xl border border-neutral-200 w-full max-w-md max-h-[70vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-100">
          <h3 className="text-sm font-medium text-neutral-800">Field Bank</h3>
          <button
            type="button"
            className="text-neutral-400 hover:text-neutral-600 transition-colors"
            onClick={onClose}
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-3 space-y-2">
          {loading && (
            <p className="text-xs text-neutral-400 text-center py-6">Loading...</p>
          )}
          {!loading && templates.length === 0 && (
            <p className="text-xs text-neutral-400 text-center py-6">
              No saved fields yet. Use &quot;Save to Bank&quot; on any field to add one.
            </p>
          )}
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              className="w-full text-left px-3 py-2.5 rounded-lg border border-neutral-200 hover:border-neutral-400 hover:bg-neutral-50 transition-all"
              onClick={() => onSelect(t.id)}
            >
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-neutral-700">{t.name}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${TYPE_COLORS[t.field_type]}`}>
                  {TYPE_LABELS[t.field_type]}
                </span>
              </div>
              <div className="text-[10px] text-neutral-400 mt-0.5">
                {t.config.width_pct}% width
                {t.config.is_accent_colored && ' · accent'}
                {t.config.typography_preset_id && ` · preset ${t.config.typography_preset_id.slice(0, 8)}...`}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
