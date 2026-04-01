'use client';

import { useState, useEffect, useTransition } from 'react';
import { createBrowserClient } from '@/lib/supabase/client';
import { deleteFieldTemplate } from './actions';
import type { FieldTemplate } from '@/lib/types/schema';

const TYPE_BADGE: Record<string, { bg: string; text: string }> = {
  short_text: { bg: 'bg-blue-50 text-blue-700', text: 'Short Text' },
  long_text: { bg: 'bg-indigo-50 text-indigo-700', text: 'Long Text' },
  repeater: { bg: 'bg-purple-50 text-purple-700', text: 'Repeater' },
  names: { bg: 'bg-pink-50 text-pink-700', text: 'Names' },
  timeline: { bg: 'bg-emerald-50 text-emerald-700', text: 'Timeline' },
};

export default function FieldBankPage() {
  const [templates, setTemplates] = useState<FieldTemplate[]>([]);
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createBrowserClient();
    supabase
      .from('field_templates')
      .select('*')
      .order('name')
      .then(({ data }: { data: FieldTemplate[] | null }) => {
        if (data) setTemplates(data);
      });
  }, []);

  const handleDelete = (template: FieldTemplate) => {
    if (!window.confirm(`Delete field template "${template.name}"?`)) return;
    startTransition(async () => {
      const result = await deleteFieldTemplate(template.id);
      if (result.success) {
        setTemplates((prev) => prev.filter((t) => t.id !== template.id));
        setStatus(`"${template.name}" deleted`);
      } else {
        setStatus(result.error ?? 'Delete failed');
      }
    });
  };

  return (
    <div className="bg-neutral-50">
      <main className="max-w-3xl mx-auto px-6 py-6 space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-sm font-semibold text-neutral-700">Field Bank</h1>
          <p className="text-xs text-neutral-400 mt-0.5">Reusable field configurations</p>
        </div>

        {status && (
          <p className="text-xs text-neutral-500">{status}</p>
        )}

        {/* Templates grid */}
        {templates.length === 0 ? (
          <div className="bg-white rounded-lg border border-neutral-200 p-8 text-center">
            <p className="text-sm text-neutral-400">No field templates saved yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {templates.map((template) => {
              const badge = TYPE_BADGE[template.field_type] ?? {
                bg: 'bg-neutral-100 text-neutral-600',
                text: template.field_type,
              };
              const presetId = template.config.typography_preset_id;

              return (
                <div
                  key={template.id}
                  className="bg-white rounded-lg border border-neutral-200 p-3 space-y-2"
                >
                  {/* Name + delete */}
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-neutral-700">{template.name}</p>
                    <button
                      type="button"
                      onClick={() => handleDelete(template)}
                      disabled={isPending}
                      className="text-xs text-red-400 hover:text-red-600 transition-colors shrink-0"
                    >
                      Delete
                    </button>
                  </div>

                  {/* Badges row */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* Field type badge */}
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${badge.bg}`}
                    >
                      {badge.text}
                    </span>

                    {/* Tags */}
                    {template.tags?.map((tag) => (
                      <span
                        key={tag}
                        className="inline-block rounded-full bg-neutral-100 text-neutral-500 px-2 py-0.5 text-[10px]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  {/* Config summary */}
                  <div className="flex items-center gap-2 text-[10px] text-neutral-400 font-mono">
                    {presetId && (
                      <span title={presetId}>preset: {presetId.slice(0, 8)}</span>
                    )}
                    <span>{template.config.width_pct}% w</span>
                    {template.config.is_accent_colored && (
                      <span className="inline-block w-2 h-2 rounded-full bg-amber-400" title="Accent colored" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
