'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type {
  EffectiveTemplateState,
  GlobalColourSwatch,
  CustomerFieldValues,
} from '@/lib/types/schema';
import { LivePreview } from '@/components/live-preview';
import { PersonalisationForm } from '@/components/personalisation-form';
import { AccentSwatchPicker } from '@/components/accent-swatch-picker';
import { savePersonalisationEdit, saveAndConfirmForPrint } from './actions';
import { formatCutoff } from '@/lib/utils/cutoff';

interface EditPersonalisationClientProps {
  orderNumber: string;
  orderItemId: string;
  dpiName: string;
  initialValues: CustomerFieldValues;
  initialAccentSwatchId: string;
  initialAccentHex: string;
  effectiveState: EffectiveTemplateState;
  swatches: GlobalColourSwatch[];
  printCutoffAt: string | null;
}

export function EditPersonalisationClient({
  orderNumber,
  orderItemId,
  dpiName,
  initialValues,
  initialAccentSwatchId,
  initialAccentHex,
  effectiveState,
  swatches,
  printCutoffAt,
}: EditPersonalisationClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingAction, setPendingAction] = useState<'save' | 'confirm' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [values, setValues] = useState<CustomerFieldValues>(initialValues);
  const [accentSwatchId, setAccentSwatchId] = useState(initialAccentSwatchId);
  const [accentHex, setAccentHex] = useState(initialAccentHex);

  const handleAccentSelect = (swatchId: string, hex: string) => {
    setAccentSwatchId(swatchId);
    setAccentHex(hex);
  };

  const handleSave = () => {
    setError(null);
    setPendingAction('save');
    startTransition(async () => {
      const result = await savePersonalisationEdit(
        orderNumber,
        orderItemId,
        values,
        accentSwatchId || null,
      );

      if (result.success) {
        router.push(`/orders/${orderNumber}`);
        router.refresh();
      } else {
        setError(result.error ?? 'Something went wrong.');
      }
      setPendingAction(null);
    });
  };

  const handleSaveAndConfirm = () => {
    setError(null);
    setPendingAction('confirm');
    startTransition(async () => {
      const result = await saveAndConfirmForPrint(
        orderNumber,
        orderItemId,
        values,
        accentSwatchId || null,
      );

      if (result.success) {
        router.push(`/orders/${orderNumber}`);
        router.refresh();
      } else {
        setError(result.error ?? 'Something went wrong.');
      }
      setPendingAction(null);
    });
  };

  const cutoffFormatted = printCutoffAt ? formatCutoff(printCutoffAt) : null;

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-brand-50/95 backdrop-blur-sm border-b border-brand-200/40">
        <div className="max-w-6xl mx-auto px-4 h-12 flex items-center justify-between">
          <Link
            href={`/orders/${orderNumber}`}
            className="text-sm font-medium text-brand-900/70 hover:text-brand-900 transition-colors"
          >
            ← Back to Order
          </Link>
          <span className="text-sm text-brand-900/50">Edit Personalisation</span>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-4 sm:py-6">
        {/* Title */}
        <div className="mb-4">
          <h1 className="text-xl font-medium tracking-tight">
            Edit {dpiName}
          </h1>
          <p className="text-sm text-brand-900/50 mt-0.5">
            Update your personalisation details below
          </p>
        </div>

        <div className="lg:grid lg:grid-cols-5 lg:gap-10">
          {/* Preview */}
          <div className="lg:col-span-3 lg:sticky lg:top-16 lg:self-start">
            <div className="max-w-[260px] mx-auto sm:max-w-xs lg:max-w-md">
              <LivePreview
                productTemplate={effectiveState.product_template}
                fields={effectiveState.fields}
                assets={effectiveState.assets}
                accentRules={effectiveState.accent_rules}
                zones={effectiveState.zones}
                customerValues={values}
                accentHex={accentHex}
              />
            </div>

            {/* Cutoff deadline — shown near the preview */}
            {cutoffFormatted && (
              <div className="mt-3 text-center">
                <p className="text-xs text-brand-900/50">
                  Edit until <span className="font-medium text-brand-900/70">{cutoffFormatted}</span>
                </p>
              </div>
            )}
          </div>

          {/* Controls */}
          <div className="lg:col-span-2 mt-5 lg:mt-0 space-y-5">
            {/* Accent Colour */}
            <AccentSwatchPicker
              swatches={swatches}
              selectedId={accentSwatchId}
              onSelect={handleAccentSelect}
            />

            {/* Personalisation Form */}
            <div className="border-t border-brand-200/60 pt-4">
              <PersonalisationForm
                fields={effectiveState.fields}
                values={values}
                onChange={setValues}
              />
            </div>

            {/* Error */}
            {error && (
              <p className="text-xs text-red-600 bg-red-50 rounded px-3 py-1.5">
                {error}
              </p>
            )}

            {/* Actions */}
            <div className="space-y-2">
              {/* Primary: Save & Confirm for Print */}
              <button
                type="button"
                onClick={handleSaveAndConfirm}
                disabled={isPending}
                className={`w-full py-3.5 rounded-lg text-sm font-medium transition-all ${
                  isPending && pendingAction === 'confirm'
                    ? 'bg-green-700/50 text-white'
                    : 'bg-green-700 text-white hover:bg-green-800 active:scale-[0.99]'
                }`}
              >
                {isPending && pendingAction === 'confirm'
                  ? 'Saving & Confirming...'
                  : 'Save & Confirm for Print'}
              </button>

              {/* Secondary: Save Changes (leaves approval reset) */}
              <button
                type="button"
                onClick={handleSave}
                disabled={isPending}
                className={`w-full py-2.5 rounded-lg text-sm font-medium transition-all border ${
                  isPending && pendingAction === 'save'
                    ? 'border-brand-200/50 text-brand-900/30'
                    : 'border-brand-200 text-brand-900/70 hover:border-brand-900/30 hover:text-brand-900'
                }`}
              >
                {isPending && pendingAction === 'save'
                  ? 'Saving...'
                  : 'Save Changes Only'}
              </button>

              <p className="text-xs text-brand-900/30 text-center">
                &ldquo;Save Changes Only&rdquo; saves your edits but requires separate confirmation before printing
              </p>
            </div>

            <Link
              href={`/orders/${orderNumber}`}
              className="block text-center text-sm text-brand-900/50 hover:text-brand-900 transition-colors"
            >
              Cancel
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
