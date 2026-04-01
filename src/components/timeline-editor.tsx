'use client';

import { useState } from 'react';
import { TIMELINE_ICONS, TIMELINE_CONFIG } from '@/lib/engine/concertina-config';
import type { CustomerFieldValues } from '@/lib/types/schema';

interface TimelineEditorProps {
  values: CustomerFieldValues;
  onChange: (values: CustomerFieldValues) => void;
}

/** Count how many timeline events exist in the current values */
function countEvents(values: CustomerFieldValues): number {
  let count = 0;
  for (let i = 0; i < TIMELINE_CONFIG.maxEvents; i++) {
    const title = values[`timeline_title_${i}`];
    const time = values[`timeline_time_${i}`];
    if (typeof title !== 'string' && typeof time !== 'string') break;
    count++;
  }
  return count;
}


export function TimelineEditor({ values, onChange }: TimelineEditorProps) {
  const eventCount = countEvents(values);
  const showTimeline = values['show_timeline'] !== 'false';

  const toggleTimeline = () => {
    onChange({ ...values, show_timeline: showTimeline ? 'false' : 'true' });
  };

  const updateTitle = (index: number, value: string) => {
    onChange({ ...values, [`timeline_title_${index}`]: value.slice(0, TIMELINE_CONFIG.maxTitleChars) });
  };

  const updateTime = (index: number, value: string) => {
    onChange({ ...values, [`timeline_time_${index}`]: value.slice(0, TIMELINE_CONFIG.maxTimeChars) });
  };

  const updateIcon = (index: number, value: string) => {
    onChange({ ...values, [`timeline_icon_${index}`]: value });
  };

  const addEvent = () => {
    if (eventCount >= TIMELINE_CONFIG.maxEvents) return;
    const i = eventCount;
    onChange({
      ...values,
      [`timeline_title_${i}`]: '',
      [`timeline_time_${i}`]: '',
      [`timeline_icon_${i}`]: TIMELINE_ICONS[0].key,
    });
  };

  const removeEvent = (index: number) => {
    if (eventCount <= TIMELINE_CONFIG.minEvents) return;
    // Shift all events after the removed one down by one
    const next = { ...values };
    for (let i = index; i < eventCount - 1; i++) {
      next[`timeline_title_${i}`] = next[`timeline_title_${i + 1}`] as string;
      next[`timeline_time_${i}`] = next[`timeline_time_${i + 1}`] as string;
      next[`timeline_icon_${i}`] = next[`timeline_icon_${i + 1}`] as string;
    }
    // Remove the last slot
    const last = eventCount - 1;
    delete next[`timeline_title_${last}`];
    delete next[`timeline_time_${last}`];
    delete next[`timeline_icon_${last}`];
    onChange(next);
  };

  return (
    <div className="space-y-4">
      {/* Show Timeline toggle */}
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          className="rounded border-gray-300 text-gray-900 focus:ring-gray-900/10"
          checked={showTimeline}
          onChange={toggleTimeline}
        />
        <span className="text-sm font-medium text-gray-700">Show Timeline</span>
      </label>

      {showTimeline && (
        <>
          <p className="text-xs text-gray-400">
            One word events look best, e.g. Ceremony, Dinner
          </p>

          <div className="space-y-2">
            {Array.from({ length: eventCount }, (_, i) => (
              <div key={i} className="flex gap-2 items-center">
                <select
                  value={(values[`timeline_icon_${i}`] as string) || TIMELINE_ICONS[0].key}
                  onChange={(e) => updateIcon(i, e.target.value)}
                  aria-label={`Event ${i + 1} icon`}
                  className="w-24 shrink-0 rounded border border-gray-300 px-1.5 py-1.5 text-xs"
                >
                  {TIMELINE_ICONS.map((icon) => (
                    <option key={icon.key} value={icon.key}>{icon.label}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Event"
                  aria-label={`Event ${i + 1} title`}
                  maxLength={TIMELINE_CONFIG.maxTitleChars}
                  value={(values[`timeline_title_${i}`] as string) || ''}
                  onChange={(e) => updateTitle(i, e.target.value)}
                  className="flex-1 rounded border border-gray-300 px-2 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Time"
                  aria-label={`Event ${i + 1} time`}
                  maxLength={TIMELINE_CONFIG.maxTimeChars}
                  value={(values[`timeline_time_${i}`] as string) || ''}
                  onChange={(e) => updateTime(i, e.target.value)}
                  className="w-24 shrink-0 rounded border border-gray-300 px-2 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={() => removeEvent(i)}
                  disabled={eventCount <= TIMELINE_CONFIG.minEvents}
                  aria-label={`Remove event ${i + 1}`}
                  className="w-7 h-7 flex items-center justify-center rounded text-gray-400 hover:text-gray-600 hover:bg-gray-100 disabled:opacity-20 disabled:pointer-events-none shrink-0"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addEvent}
            disabled={eventCount >= TIMELINE_CONFIG.maxEvents}
            className="w-full py-1.5 text-xs rounded border border-dashed border-gray-300 text-gray-500 hover:bg-gray-50 disabled:opacity-30 disabled:pointer-events-none"
          >
            Add Event
          </button>

          {eventCount >= 8 && (
            <p className="text-xs text-amber-600">Keep titles short for best results</p>
          )}
        </>
      )}
    </div>
  );
}
