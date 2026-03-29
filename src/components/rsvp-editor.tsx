'use client';

import { useState } from 'react';
import { RSVP_CONFIG } from '@/lib/engine/concertina-config';
import { isValidQrUrl } from '@/lib/engine/reverse-config';
import type { CustomerFieldValues } from '@/lib/types/schema';
import type { RsvpMode } from '@/lib/engine/concertina-config';

interface RsvpEditorProps {
  values: CustomerFieldValues;
  onChange: (values: CustomerFieldValues) => void;
}

export function RsvpEditor({ values, onChange }: RsvpEditorProps) {
  const mode = (values.rsvp_mode as RsvpMode) || RSVP_CONFIG.defaultMode;
  const [urlTouched, setUrlTouched] = useState(false);

  const updateField = (key: string, value: string) => {
    onChange({ ...values, [key]: value });
  };

  const switchMode = (newMode: RsvpMode) => {
    onChange({ ...values, rsvp_mode: newMode });
  };

  const rsvpUrl = (values.rsvp_url as string) || '';
  const urlInvalid = rsvpUrl !== '' && !isValidQrUrl(rsvpUrl);
  const showUrlError = urlTouched && urlInvalid;

  // Check if postcard mode has at least one option filled
  const hasAnyOption = Array.from(
    { length: RSVP_CONFIG.postcard.maxOptions },
    (_, i) => (values[`rsvp_option_${i}`] as string) || '',
  ).some((v) => v.length > 0);

  return (
    <div className="space-y-4">
      {/* Mode toggle */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          RSVP Mode
        </label>
        <div className="flex gap-2">
          {RSVP_CONFIG.modes.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => switchMode(m)}
              className={`px-3 py-1.5 text-sm rounded border ${
                mode === m
                  ? 'bg-gray-800 text-white border-gray-800'
                  : 'border-gray-300 hover:bg-gray-50'
              }`}
            >
              {m === 'online' ? 'Online' : 'Postcard'}
            </button>
          ))}
        </div>
      </div>

      {/* Online mode */}
      {mode === 'online' && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            RSVP URL
          </label>
          <input
            type="url"
            placeholder="https://example.com/rsvp"
            value={rsvpUrl}
            onChange={(e) => updateField('rsvp_url', e.target.value)}
            onBlur={() => setUrlTouched(true)}
            className={`w-full rounded border px-2 py-1.5 text-sm ${
              showUrlError ? 'border-red-400' : 'border-gray-300'
            }`}
          />
          {showUrlError && (
            <p className="text-xs text-red-500 mt-1">
              Please enter a valid RSVP link
            </p>
          )}
        </div>
      )}

      {/* Postcard mode */}
      {mode === 'postcard' && (
        <>
          <div className="space-y-2">
            <label className="block text-sm font-medium text-gray-700">
              Reply Options
            </label>
            {Array.from({ length: RSVP_CONFIG.postcard.maxOptions }, (_, i) => (
              <input
                key={i}
                type="text"
                placeholder={
                  i === 0
                    ? 'Accepts with pleasure'
                    : i === 1
                      ? 'Declines with regret'
                      : `Option ${i + 1} (optional)`
                }
                value={(values[`rsvp_option_${i}`] as string) || ''}
                onChange={(e) => updateField(`rsvp_option_${i}`, e.target.value)}
                className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
              />
            ))}
            {!hasAnyOption && (
              <p className="text-xs text-amber-600">
                Add at least one RSVP option
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Return Address
            </label>
            <textarea
              placeholder="Mr & Mrs Smith&#10;123 Garden Lane&#10;Cotswolds, GL7 1AB"
              rows={3}
              value={(values.rsvp_return_address as string) || ''}
              onChange={(e) => updateField('rsvp_return_address', e.target.value)}
              className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
            />
          </div>
        </>
      )}
    </div>
  );
}
