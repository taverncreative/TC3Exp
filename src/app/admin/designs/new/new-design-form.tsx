'use client';

import { useState, useTransition } from 'react';
import type { GlobalColourSwatch } from '@/lib/types/schema';
import { createDesign } from './actions';

interface NewDesignFormProps {
  swatches: GlobalColourSwatch[];
}

export function NewDesignForm({ swatches }: NewDesignFormProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [selectedSwatchId, setSelectedSwatchId] = useState(swatches[0]?.id ?? '');

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugManuallyEdited) {
      setSlug(
        value
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/g, '')
          .replace(/\s+/g, '-')
          .replace(/-+/g, '-')
          .replace(/^-|-$/g, '')
      );
    }
  };

  const handleSubmit = () => {
    setError(null);
    startTransition(async () => {
      const result = await createDesign(name, slug, selectedSwatchId);
      // If successful, the action redirects — we only get here on error
      if (!result.success) {
        setError(result.error ?? 'Something went wrong.');
      }
    });
  };

  return (
    <div className="space-y-5">
      {/* Design name */}
      <label>
        <span className="block text-xs font-medium text-brand-900/60 mb-1">
          Design Name
        </span>
        <input
          type="text"
          className="w-full rounded-lg border border-brand-200 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-900/10"
          placeholder="e.g. Autumn Harvest"
          value={name}
          onChange={(e) => handleNameChange(e.target.value)}
        />
      </label>

      {/* Slug */}
      <label>
        <span className="block text-xs font-medium text-brand-900/60 mb-1">
          Slug
        </span>
        <input
          type="text"
          className="w-full rounded-lg border border-brand-200 bg-white px-3 py-2.5 text-sm font-mono text-brand-900/70 focus:outline-none focus:ring-2 focus:ring-brand-900/10"
          placeholder="e.g. autumn-harvest"
          value={slug}
          onChange={(e) => {
            setSlug(e.target.value);
            setSlugManuallyEdited(true);
          }}
        />
        <p className="text-xs text-brand-900/40 mt-1">
          Images must be at: designs/{slug || '...'}/card-front.png and thumbnail.png
        </p>
      </label>

      {/* Default accent colour */}
      <div>
        <span className="block text-xs font-medium text-brand-900/60 mb-2">
          Default Accent Colour
        </span>
        <div className="flex flex-wrap gap-2">
          {swatches.map((swatch) => (
            <button
              key={swatch.id}
              type="button"
              title={swatch.name}
              className={`h-8 w-8 rounded-full transition-all ${
                selectedSwatchId === swatch.id
                  ? 'ring-2 ring-brand-900 ring-offset-2'
                  : 'ring-1 ring-brand-200 hover:ring-brand-900/30'
              }`}
              style={{ backgroundColor: swatch.hex_value }}
              onClick={() => setSelectedSwatchId(swatch.id)}
            />
          ))}
        </div>
      </div>

      {/* Checklist reminder */}
      <div className="rounded-lg bg-brand-100/50 px-4 py-3 text-xs text-brand-900/50 space-y-1">
        <p className="font-medium text-brand-900/60">Before submitting:</p>
        <p>1. Upload card-front.png to designs/{slug || '...'}/</p>
        <p>2. Upload thumbnail.png to designs/{slug || '...'}/</p>
      </div>

      {/* Error */}
      {error && (
        <p className="text-xs text-red-600 bg-red-50 rounded px-3 py-1.5">
          {error}
        </p>
      )}

      {/* Submit */}
      <button
        type="button"
        onClick={handleSubmit}
        disabled={isPending || !name.trim() || !slug.trim()}
        className={`w-full py-3 rounded-lg text-sm font-medium transition-all ${
          isPending
            ? 'bg-brand-900/50 text-white'
            : 'bg-brand-900 text-white hover:opacity-90 active:scale-[0.99]'
        } disabled:opacity-40`}
      >
        {isPending ? 'Creating...' : 'Create Draft Design'}
      </button>
    </div>
  );
}
