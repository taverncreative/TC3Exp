'use client';

import { useState, useTransition, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type {
  EffectiveTemplateState,
  GlobalColourSwatch,
  CustomerFieldValues,
  RepeaterItem,
} from '@/lib/types/schema';
import {
  parseRepeaterItemsRaw,
  parseQrState,
  repeaterItemsToValues,
  getOffsetRange,
  clampOffset,
  DEFAULT_REVERSE_CONFIG,
} from '@/lib/engine/reverse-config';
import { LivePreview } from '@/components/live-preview';
import { ReversePreview } from '@/components/reverse-preview';
import { PersonalisationForm } from '@/components/personalisation-form';
import { ReverseRepeaterForm } from '@/components/reverse-form';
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
  /** Whether reverse was part of the purchased item */
  hasReverse?: boolean;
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
  hasReverse = false,
}: EditPersonalisationClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingAction, setPendingAction] = useState<'save' | 'confirm' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Split initial values: front values vs reverse values
  const initialFrontValues: CustomerFieldValues = {};
  for (const [key, val] of Object.entries(initialValues)) {
    if (!key.startsWith('reverse_')) {
      initialFrontValues[key] = val;
    }
  }

  const [values, setValues] = useState<CustomerFieldValues>(initialFrontValues);
  const [accentSwatchId, setAccentSwatchId] = useState(initialAccentSwatchId);
  const [accentHex, setAccentHex] = useState(initialAccentHex);

  // Reverse state — only used when hasReverse (purchased with reverse)
  const [reverseItems, setReverseItems] = useState<RepeaterItem[]>(() =>
    hasReverse ? parseRepeaterItemsRaw(initialValues) : [{ header: '', body: '' }]
  );
  const [reverseOffsetMm, setReverseOffsetMm] = useState(() => {
    const raw = initialValues['reverse_vertical_offset_mm'];
    return typeof raw === 'string' ? parseFloat(raw) || 0 : 0;
  });
  const [reverseBlockHeightPct, setReverseBlockHeightPct] = useState(0);
  const [reverseBackgroundEnabled, setReverseBackgroundEnabled] = useState(() => {
    const raw = initialValues['reverse_background_enabled'];
    return raw !== 'false'; // default true when key absent or 'true'
  });
  const [reverseQrEnabled, setReverseQrEnabled] = useState(() => {
    const qr = parseQrState(initialValues);
    return qr.enabled;
  });
  const [reverseQrUrl, setReverseQrUrl] = useState(() => {
    const qr = parseQrState(initialValues);
    return qr.url;
  });
  const [designStep, setDesignStep] = useState<'front' | 'reverse'>('front');

  const handleAccentSelect = (swatchId: string, hex: string) => {
    setAccentSwatchId(swatchId);
    setAccentHex(hex);
  };

  // Reverse offset
  const offsetRange = getOffsetRange(
    reverseBlockHeightPct,
    effectiveState.product_template.height_mm,
    DEFAULT_REVERSE_CONFIG,
  );

  const handleReverseOffsetChange = useCallback((mm: number) => {
    const clamped = clampOffset(mm, reverseBlockHeightPct, effectiveState.product_template.height_mm);
    setReverseOffsetMm(clamped);
  }, [reverseBlockHeightPct, effectiveState.product_template.height_mm]);

  const handleBlockHeightChange = useCallback((heightPct: number) => {
    setReverseBlockHeightPct(heightPct);
  }, []);

  // Build full values (front + reverse) for save
  const buildFullValues = (): CustomerFieldValues => {
    if (!hasReverse) return values;
    const reverseVals = repeaterItemsToValues(
      reverseItems, reverseOffsetMm, reverseBackgroundEnabled,
      reverseQrEnabled, reverseQrUrl,
    );
    return { ...values, ...reverseVals };
  };

  const handleSave = () => {
    setError(null);
    setPendingAction('save');
    startTransition(async () => {
      const result = await savePersonalisationEdit(
        orderNumber,
        orderItemId,
        buildFullValues(),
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
        buildFullValues(),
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
              {designStep === 'front' ? (
                <LivePreview
                  productTemplate={effectiveState.product_template}
                  fields={effectiveState.fields}
                  assets={effectiveState.assets}
                  accentRules={effectiveState.accent_rules}
                  zones={effectiveState.zones}
                  customerValues={values}
                  accentHex={accentHex}
                />
              ) : (
                <ReversePreview
                  productTemplate={effectiveState.product_template}
                  assets={effectiveState.assets}
                  accentHex={accentHex}
                  items={reverseItems}
                  verticalOffsetMm={reverseOffsetMm}
                  onBlockHeightChange={handleBlockHeightChange}
                  showBackground={reverseBackgroundEnabled}
                  qrEnabled={reverseQrEnabled}
                  qrUrl={reverseQrUrl}
                />
              )}
            </div>

            {/* Side toggle for reverse-enabled items */}
            {hasReverse && (
              <div className="flex justify-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => setDesignStep('front')}
                  className={`text-xs px-3 py-1 rounded-full transition-colors ${
                    designStep === 'front'
                      ? 'bg-brand-900 text-white'
                      : 'bg-brand-100 text-brand-900/50 hover:text-brand-900/70'
                  }`}
                >
                  Front
                </button>
                <button
                  type="button"
                  onClick={() => setDesignStep('reverse')}
                  className={`text-xs px-3 py-1 rounded-full transition-colors ${
                    designStep === 'reverse'
                      ? 'bg-brand-900 text-white'
                      : 'bg-brand-100 text-brand-900/50 hover:text-brand-900/70'
                  }`}
                >
                  Back
                </button>
              </div>
            )}

            {/* Cutoff deadline */}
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
            {designStep === 'front' ? (
              <>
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
              </>
            ) : (
              /* Reverse editing */
              <div className="space-y-5">
                {/* Background artwork toggle */}
                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <span className="text-sm font-medium text-brand-900">Background artwork</span>
                    <p className="text-xs text-brand-900/40 mt-0.5">
                      Reuse front artwork on the reverse side
                    </p>
                  </div>
                  <div
                    className={`relative w-10 h-5 rounded-full transition-colors ${
                      reverseBackgroundEnabled ? 'bg-brand-900' : 'bg-brand-200'
                    }`}
                    onClick={(e) => {
                      e.preventDefault();
                      setReverseBackgroundEnabled((v) => !v);
                    }}
                  >
                    <div
                      className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                        reverseBackgroundEnabled ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </div>
                </label>

                <ReverseRepeaterForm
                  items={reverseItems}
                  onChange={setReverseItems}
                  verticalOffsetMm={reverseOffsetMm}
                  onOffsetChange={handleReverseOffsetChange}
                  offsetRange={offsetRange}
                  qrEnabled={reverseQrEnabled}
                  qrUrl={reverseQrUrl}
                  onQrEnabledChange={setReverseQrEnabled}
                  onQrUrlChange={setReverseQrUrl}
                />
              </div>
            )}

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
