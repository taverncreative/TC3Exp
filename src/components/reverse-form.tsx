/**
 * TC3 — Reverse Side Repeater Form
 *
 * Guided form for the reverse-side content block. Each repeater
 * item has a header and body. Max 4 items. All fields required
 * when an item exists.
 */

'use client';

import type { RepeaterItem } from '@/lib/types/schema';

// =============================================================================
// PROPS
// =============================================================================

interface ReverseRepeaterFormProps {
  items: RepeaterItem[];
  onChange: (items: RepeaterItem[]) => void;
  maxItems?: number;
  verticalOffsetMm: number;
  onOffsetChange: (mm: number) => void;
  /** Offset slider range (dynamic, based on block height) */
  offsetRange: { min: number; max: number };
  /** Whether block exceeds safe zone (too much text) */
  tooMuchText?: boolean;
  /** Field keys with validation errors (e.g. 'header_0', 'body_1', 'qr_url') */
  validationErrors?: string[];
  /** QR code enabled */
  qrEnabled?: boolean;
  /** QR code URL */
  qrUrl?: string;
  /** QR enabled toggle */
  onQrEnabledChange?: (enabled: boolean) => void;
  /** QR URL change */
  onQrUrlChange?: (url: string) => void;
}

// =============================================================================
// COMPONENT
// =============================================================================

export function ReverseRepeaterForm({
  items,
  onChange,
  maxItems = 4,
  verticalOffsetMm,
  onOffsetChange,
  offsetRange,
  tooMuchText = false,
  validationErrors = [],
  qrEnabled = false,
  qrUrl = '',
  onQrEnabledChange,
  onQrUrlChange,
}: ReverseRepeaterFormProps) {
  const updateItem = (index: number, field: 'header' | 'body', value: string) => {
    const next = [...items];
    next[index] = { ...next[index], [field]: value };
    onChange(next);
  };

  const addItem = () => {
    if (items.length >= maxItems) return;
    onChange([...items, { header: '', body: '' }]);
  };

  const removeItem = (index: number) => {
    if (items.length <= 1) return;
    onChange(items.filter((_, i) => i !== index));
  };

  const hasSliderRange = offsetRange.max > offsetRange.min;

  return (
    <div className="space-y-4">
      {/* Heading */}
      <div>
        <h3 className="text-sm font-medium tracking-tight text-brand-900">
          Reverse Side Content
        </h3>
        <p className="text-xs text-brand-900/50 mt-0.5">
          Add up to {maxItems} content sections for the back of your invitation
        </p>
      </div>

      {/* Too much text warning */}
      {tooMuchText && (
        <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
          ⚠ Content may be too long for the available space. Consider shortening your text or removing a section.
        </div>
      )}

      {/* Repeater items */}
      <div className="space-y-3">
        {items.map((item, idx) => {
          const headerKey = `header_${idx}`;
          const bodyKey = `body_${idx}`;
          const headerError = validationErrors.includes(headerKey);
          const bodyError = validationErrors.includes(bodyKey);

          return (
            <div
              key={idx}
              className="border border-brand-200/60 rounded-lg p-3 space-y-2 bg-white"
            >
              {/* Item header bar */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-brand-900/50 uppercase tracking-wider">
                  Section {idx + 1}
                </span>
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    className="text-xs text-red-500/70 hover:text-red-600 transition-colors"
                  >
                    Remove
                  </button>
                )}
              </div>

              {/* Header input */}
              <div>
                <label className="block text-xs font-medium text-brand-900/70 mb-1">
                  Heading
                </label>
                <input
                  type="text"
                  value={item.header}
                  onChange={(e) => updateItem(idx, 'header', e.target.value)}
                  placeholder="e.g. Ceremony, Reception, Dress Code"
                  maxLength={60}
                  className={`w-full rounded-md border px-3 py-2 text-sm bg-white placeholder:text-brand-900/25 focus:outline-none focus:ring-2 focus:ring-brand-900/10 ${
                    headerError ? 'border-red-400 ring-1 ring-red-300' : 'border-brand-200/80'
                  }`}
                />
                {headerError && (
                  <p className="text-xs text-red-500 mt-0.5">Heading is required</p>
                )}
              </div>

              {/* Body input */}
              <div>
                <label className="block text-xs font-medium text-brand-900/70 mb-1">
                  Details
                </label>
                <textarea
                  value={item.body}
                  onChange={(e) => updateItem(idx, 'body', e.target.value)}
                  placeholder="e.g. St Mary's Church, 2:00 PM"
                  maxLength={200}
                  rows={2}
                  className={`w-full rounded-md border px-3 py-2 text-sm bg-white placeholder:text-brand-900/25 focus:outline-none focus:ring-2 focus:ring-brand-900/10 resize-none ${
                    bodyError ? 'border-red-400 ring-1 ring-red-300' : 'border-brand-200/80'
                  }`}
                />
                {bodyError && (
                  <p className="text-xs text-red-500 mt-0.5">Details are required</p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add button */}
      {items.length < maxItems && (
        <button
          type="button"
          onClick={addItem}
          className="w-full py-2 rounded-lg border-2 border-dashed border-brand-200/60 text-sm text-brand-900/50 hover:border-brand-900/30 hover:text-brand-900/70 transition-colors"
        >
          + Add section
        </button>
      )}

      {/* QR Code — independent option */}
      {onQrEnabledChange && (
        <div className="border-t border-brand-200/60 pt-4 space-y-3">
          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <span className="text-sm font-medium text-brand-900">QR code</span>
              <p className="text-xs text-brand-900/40 mt-0.5">
                Add a scannable link to your reverse side
              </p>
            </div>
            <div
              className={`relative w-10 h-5 rounded-full transition-colors ${
                qrEnabled ? 'bg-brand-900' : 'bg-brand-200'
              }`}
              onClick={(e) => {
                e.preventDefault();
                onQrEnabledChange(!qrEnabled);
              }}
            >
              <div
                className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  qrEnabled ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </div>
          </label>
          {qrEnabled && (
            <div>
              <input
                type="url"
                value={qrUrl}
                onChange={(e) => onQrUrlChange?.(e.target.value)}
                placeholder="https://yourweddingwebsite.com"
                className={`w-full rounded-md border px-3 py-2 text-sm bg-white placeholder:text-brand-900/25 focus:outline-none focus:ring-2 focus:ring-brand-900/10 ${
                  validationErrors.includes('qr_url') ? 'border-red-400 ring-1 ring-red-300' : 'border-brand-200/80'
                }`}
              />
              {validationErrors.includes('qr_url') && (
                <p className="text-xs text-red-500 mt-0.5">
                  Please enter a valid URL (https://...)
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Vertical offset slider */}
      {hasSliderRange && (
        <div className="border-t border-brand-200/40 pt-3">
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium text-brand-900/70">
              Vertical position
            </label>
            <span className="text-xs text-brand-900/40">
              {verticalOffsetMm > 0 ? '+' : ''}{verticalOffsetMm.toFixed(1)}mm
            </span>
          </div>
          <input
            type="range"
            min={offsetRange.min}
            max={offsetRange.max}
            step={0.5}
            value={verticalOffsetMm}
            onChange={(e) => onOffsetChange(Number(e.target.value))}
            className="w-full accent-brand-900"
          />
        </div>
      )}
    </div>
  );
}
