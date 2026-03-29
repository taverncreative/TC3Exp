'use client';

import { useState, useCallback } from 'react';
import { TimelineEditor } from './timeline-editor';
import { RsvpEditor } from './rsvp-editor';
import type { CustomerFieldValues, PairedNamesValue } from '@/lib/types/schema';
import type { PanelWarning } from '@/app/products/[slug]/concertina-page-client';

type PanelNumber = 1 | 2 | 3 | 4;

const PANEL_LABELS: Record<PanelNumber, string> = {
  1: 'Cover',
  2: 'Invitation',
  3: 'Timeline',
  4: 'RSVP',
};

interface ConcertinaFormProps {
  values: CustomerFieldValues;
  onChange: (values: CustomerFieldValues) => void;
  panelWarnings?: PanelWarning[];
}

export function ConcertinaForm({ values, onChange, panelWarnings = [] }: ConcertinaFormProps) {
  const [activePanel, setActivePanel] = useState<PanelNumber>(1);

  const warningsByPanel = new Map(panelWarnings.map((w) => [w.panel, w]));

  const updateField = useCallback(
    (key: string, value: string) => {
      onChange({ ...values, [key]: value });
    },
    [values, onChange],
  );

  const updateNames = useCallback(
    (field: keyof PairedNamesValue, value: string) => {
      const current = (values.couple_names as PairedNamesValue) || {
        name1: '',
        name2: '',
        connector: '&',
      };
      onChange({
        ...values,
        couple_names: { ...current, [field]: value },
      });
    },
    [values, onChange],
  );

  const names = (values.couple_names as PairedNamesValue) || {
    name1: '',
    name2: '',
    connector: '&',
  };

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
            onClick={() => setActivePanel(panel)}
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
        {activePanel === 1 && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Name 1
                </label>
                <input
                  type="text"
                  value={names.name1}
                  onChange={(e) => updateNames('name1', e.target.value)}
                  placeholder="Alice"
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
                  onChange={(e) => updateNames('name2', e.target.value)}
                  placeholder="James"
                  className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date
              </label>
              <input
                type="date"
                value={(values.event_date as string) || ''}
                onChange={(e) => updateField('event_date', e.target.value)}
                className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Venue Name
              </label>
              <input
                type="text"
                value={(values.venue_name as string) || ''}
                onChange={(e) => updateField('venue_name', e.target.value)}
                placeholder="The Orangery"
                maxLength={50}
                className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Venue Address
              </label>
              <textarea
                value={(values.venue_address as string) || ''}
                onChange={(e) => updateField('venue_address', e.target.value)}
                placeholder="123 Garden Lane&#10;Cotswolds, GL7 1AB"
                maxLength={100}
                rows={2}
                className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
              />
            </div>
          </div>
        )}

        {activePanel === 2 && (
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Heading
              </label>
              <input
                type="text"
                value={(values.wording_heading as string) || ''}
                onChange={(e) => updateField('wording_heading', e.target.value)}
                placeholder="Together with their families"
                maxLength={80}
                className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Invitation Wording
              </label>
              <textarea
                value={(values.wording_body as string) || ''}
                onChange={(e) => updateField('wording_body', e.target.value)}
                placeholder="Request the pleasure of your company..."
                maxLength={400}
                rows={6}
                className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
              />
            </div>
          </div>
        )}

        {activePanel === 3 && (
          <TimelineEditor values={values} onChange={onChange} />
        )}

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
