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

  const toggleField = (key: string) => {
    const current = values[key] === 'true';
    onChange({ ...values, [key]: current ? 'false' : 'true' });
  };

  const switchMode = (newMode: RsvpMode) => {
    onChange({ ...values, rsvp_mode: newMode });
  };

  const rsvpUrl = (values.rsvp_url as string) || '';
  const urlInvalid = rsvpUrl !== '' && !isValidQrUrl(rsvpUrl);
  const showUrlError = urlTouched && urlInvalid;
  const showQrCode = values.rsvp_show_qr !== 'false'; // default true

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

      {/* Body text — editable in both modes */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">
          RSVP Message
        </label>
        <textarea
          placeholder="Please respond by 1st May 2027"
          rows={3}
          maxLength={200}
          value={(values.rsvp_date as string) || ''}
          onChange={(e) => {
            const text = e.target.value;
            const lines = text.split('\n');
            if (lines.length > 3) return; // hard limit: 3 lines
            updateField('rsvp_date', text);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const text = (values.rsvp_date as string) || '';
              if (text.split('\n').length >= 3) e.preventDefault();
            }
          }}
          className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm"
        />
        <p className="text-xs text-gray-400 mt-0.5">
          Up to 3 lines — e.g. respond-by date, dietary info, song requests
        </p>
      </div>

      {/* Online mode */}
      {mode === 'online' && (
        <>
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

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showQrCode}
              onChange={() => {
                onChange({ ...values, rsvp_show_qr: showQrCode ? 'false' : 'true' });
              }}
              className="rounded border-gray-300"
            />
            Show QR code
          </label>
        </>
      )}

      {/* Postcard mode */}
      {mode === 'postcard' && (
        <>
          <div className="space-y-2">
            <p className="text-xs text-gray-500">
              Tick-box options are pre-set: &ldquo;Would love to attend&rdquo; and &ldquo;Declines with regret&rdquo;
            </p>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={values.rsvp_show_song_request === 'true'}
                onChange={() => toggleField('rsvp_show_song_request')}
                className="rounded border-gray-300"
              />
              Song request line
            </label>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={values.rsvp_show_dietary_reqs === 'true'}
                onChange={() => toggleField('rsvp_show_dietary_reqs')}
                className="rounded border-gray-300"
              />
              Dietary requirements line
            </label>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Return Address
            </label>
            <textarea
              placeholder={"Mr & Mrs Smith\n123 Garden Lane\nCotswolds, GL7 1AB"}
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
