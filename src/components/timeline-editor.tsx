'use client';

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

  const updateTitle = (index: number, value: string) => {
    onChange({ ...values, [`timeline_title_${index}`]: value.slice(0, TIMELINE_CONFIG.maxTitleChars) });
  };

  const updateTime = (index: number, value: string) => {
    onChange({ ...values, [`timeline_time_${index}`]: value.slice(0, TIMELINE_CONFIG.maxTimeChars) });
  };

  const updateIcon = (index: number, value: string) => {
    const valid = TIMELINE_ICONS.some((icon) => icon.key === value);
    if (!valid) return;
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

  const removeEvent = () => {
    if (eventCount <= TIMELINE_CONFIG.minEvents) return;
    const i = eventCount - 1;
    const next = { ...values };
    delete next[`timeline_title_${i}`];
    delete next[`timeline_time_${i}`];
    delete next[`timeline_icon_${i}`];
    onChange(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-gray-700">
          Timeline Events ({eventCount})
        </h3>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={removeEvent}
            disabled={eventCount <= TIMELINE_CONFIG.minEvents}
            aria-label="Remove last timeline event"
            className="px-2 py-1 text-xs rounded border border-gray-300 disabled:opacity-30 hover:bg-gray-50"
          >
            Remove
          </button>
          <button
            type="button"
            onClick={addEvent}
            disabled={eventCount >= TIMELINE_CONFIG.maxEvents}
            aria-label="Add timeline event"
            className="px-2 py-1 text-xs rounded border border-gray-300 disabled:opacity-30 hover:bg-gray-50"
          >
            Add
          </button>
        </div>
      </div>

      {Array.from({ length: eventCount }, (_, i) => (
        <div key={i} className="flex gap-2 items-start">
          <span className="text-xs text-gray-400 pt-2 w-4 shrink-0">{i + 1}</span>
          <select
            value={(values[`timeline_icon_${i}`] as string) || TIMELINE_ICONS[0].key}
            onChange={(e) => updateIcon(i, e.target.value)}
            aria-label={`Event ${i + 1} icon`}
            className="w-28 shrink-0 rounded border border-gray-300 px-2 py-1.5 text-sm"
          >
            {TIMELINE_ICONS.map((icon) => (
              <option key={icon.key} value={icon.key}>
                {icon.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Title"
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
            className="w-28 shrink-0 rounded border border-gray-300 px-2 py-1.5 text-sm"
          />
        </div>
      ))}

      {/* Density hints */}
      {eventCount === 7 && (
        <p className="text-xs text-amber-600">Shorter titles work best</p>
      )}
      {eventCount >= TIMELINE_CONFIG.maxEvents && (
        <p className="text-xs text-amber-600">Maximum events — keep titles short for best results</p>
      )}
    </div>
  );
}
