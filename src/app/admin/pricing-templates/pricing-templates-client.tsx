'use client';

import { useState, useTransition } from 'react';
import type { PricingTemplate, PricingTier } from '@/lib/types/schema';
import { createPricingTemplate } from './actions';

interface PricingTemplateWithTiers extends PricingTemplate {
  tiers: PricingTier[];
}

interface TierInput {
  min_quantity: string;
  max_quantity: string;
  unit_price: string; // pounds, e.g. "2.75"
}

interface PricingTemplatesClientProps {
  templates: PricingTemplateWithTiers[];
}

function formatPence(pence: number): string {
  return `${(pence / 100).toFixed(2)}`;
}

export function PricingTemplatesClient({ templates: initialTemplates }: PricingTemplatesClientProps) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Form fields
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState('GBP');
  const [tiers, setTiers] = useState<TierInput[]>([
    { min_quantity: '1', max_quantity: '24', unit_price: '' },
  ]);

  const resetForm = () => {
    setName('');
    setDescription('');
    setCurrency('GBP');
    setTiers([{ min_quantity: '1', max_quantity: '24', unit_price: '' }]);
    setFormError(null);
  };

  const addTier = () => {
    const lastTier = tiers[tiers.length - 1];
    const nextMin = lastTier?.max_quantity ? String(Number(lastTier.max_quantity) + 1) : '1';
    setTiers([...tiers, { min_quantity: nextMin, max_quantity: '', unit_price: '' }]);
  };

  const removeTier = (index: number) => {
    if (tiers.length <= 1) return;
    setTiers(tiers.filter((_, i) => i !== index));
  };

  const updateTier = (index: number, field: keyof TierInput, value: string) => {
    setTiers(tiers.map((t, i) => i === index ? { ...t, [field]: value } : t));
  };

  const handleCreate = () => {
    if (isPending) return;
    setFormError(null);

    // Parse tiers
    const parsedTiers = tiers.map((t) => ({
      min_quantity: parseInt(t.min_quantity, 10),
      max_quantity: t.max_quantity.trim() === '' ? null : parseInt(t.max_quantity, 10),
      unit_price_pence: Math.round(parseFloat(t.unit_price) * 100),
    }));

    // Basic validation
    for (let i = 0; i < parsedTiers.length; i++) {
      if (isNaN(parsedTiers[i].min_quantity)) {
        setFormError(`Tier ${i + 1}: invalid min quantity.`);
        return;
      }
      if (isNaN(parsedTiers[i].unit_price_pence) || parsedTiers[i].unit_price_pence <= 0) {
        setFormError(`Tier ${i + 1}: invalid price.`);
        return;
      }
    }

    startTransition(async () => {
      const result = await createPricingTemplate({
        name,
        description: description.trim() || null,
        currency,
        tiers: parsedTiers,
      });

      if (!result.success) {
        setFormError(result.error ?? 'Creation failed.');
        return;
      }

      // Add optimistically
      const newTemplate: PricingTemplateWithTiers = {
        id: result.id!,
        name: name.trim(),
        description: description.trim() || null,
        currency: currency.toUpperCase(),
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        tiers: parsedTiers.map((t, i) => ({
          id: `temp-${i}`,
          pricing_template_id: result.id!,
          min_quantity: t.min_quantity,
          max_quantity: t.max_quantity,
          unit_price_pence: t.unit_price_pence,
          sort_order: i,
          created_at: new Date().toISOString(),
        })),
      };
      setTemplates((prev) => [...prev, newTemplate]);
      resetForm();
      setShowForm(false);
    });
  };

  const canCreate = name.trim().length > 0 && currency.trim().length > 0 && tiers.length > 0 && !isPending;

  return (
    <>
      {/* Add button */}
      <div className="flex items-center justify-between mb-4">
        <div />
        <button
          type="button"
          onClick={() => { setShowForm(!showForm); setFormError(null); }}
          className="px-3 py-1.5 rounded-lg text-sm font-medium bg-neutral-900 text-white hover:bg-neutral-800 transition-colors"
        >
          {showForm ? 'Cancel' : 'Add Template'}
        </button>
      </div>

      {/* Add form */}
      {showForm && (
        <div className="bg-white rounded-lg border border-neutral-200 p-4 mb-4 space-y-3">
          <h3 className="text-sm font-medium text-neutral-700">New Pricing Template</h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Standard Invitation Pricing"
                className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-400"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Currency</span>
              <input
                type="text"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                placeholder="GBP"
                className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-neutral-400"
              />
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Description (optional)</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Default quantity pricing for invitation cards"
              className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-400"
            />
          </label>

          {/* Tiers */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Pricing Tiers</span>
              <button
                type="button"
                onClick={addTier}
                className="text-[10px] text-neutral-500 hover:text-neutral-700 transition-colors"
              >
                + Add tier
              </button>
            </div>

            {tiers.map((tier, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  type="number"
                  value={tier.min_quantity}
                  onChange={(e) => updateTier(i, 'min_quantity', e.target.value)}
                  placeholder="Min"
                  min="1"
                  className="w-20 rounded border border-neutral-200 px-2 py-1.5 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-neutral-400"
                />
                <span className="text-xs text-neutral-400">to</span>
                <input
                  type="number"
                  value={tier.max_quantity}
                  onChange={(e) => updateTier(i, 'max_quantity', e.target.value)}
                  placeholder="Max (blank = unlimited)"
                  min="1"
                  className="w-20 rounded border border-neutral-200 px-2 py-1.5 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-neutral-400"
                />
                <span className="text-xs text-neutral-400">@</span>
                <div className="relative">
                  <span className="absolute left-2 top-1/2 -translate-y-1/2 text-sm text-neutral-400">£</span>
                  <input
                    type="number"
                    value={tier.unit_price}
                    onChange={(e) => updateTier(i, 'unit_price', e.target.value)}
                    placeholder="0.00"
                    step="0.01"
                    min="0.01"
                    className="w-24 rounded border border-neutral-200 pl-5 pr-2 py-1.5 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-neutral-400"
                  />
                </div>
                {tiers.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeTier(i)}
                    className="text-neutral-300 hover:text-red-500 transition-colors text-lg leading-none"
                  >
                    &times;
                  </button>
                )}
              </div>
            ))}
          </div>

          {formError && <p className="text-xs text-red-500">{formError}</p>}

          <button
            type="button"
            disabled={!canCreate}
            onClick={handleCreate}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-neutral-900 text-white hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {isPending ? 'Creating...' : 'Create'}
          </button>
        </div>
      )}

      {/* Template list */}
      {templates.length === 0 ? (
        <div className="bg-white rounded-lg border border-neutral-200 p-8 text-center">
          <p className="text-sm text-neutral-400">No pricing templates found.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {templates.map((template) => (
            <div key={template.id} className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-medium text-neutral-700">{template.name}</h2>
                <span
                  className={`px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider rounded ${
                    template.is_active
                      ? 'bg-green-100 text-green-700'
                      : 'bg-neutral-100 text-neutral-500'
                  }`}
                >
                  {template.is_active ? 'Active' : 'Inactive'}
                </span>
                <span className="text-[10px] text-neutral-400 uppercase">{template.currency}</span>
              </div>

              {template.description && (
                <p className="text-xs text-neutral-400">{template.description}</p>
              )}

              {template.tiers.length > 0 ? (
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-neutral-100">
                      <th className="px-3 py-2 text-[10px] font-medium text-neutral-500 uppercase tracking-wider">Min Qty</th>
                      <th className="px-3 py-2 text-[10px] font-medium text-neutral-500 uppercase tracking-wider">Max Qty</th>
                      <th className="px-3 py-2 text-[10px] font-medium text-neutral-500 uppercase tracking-wider">Unit Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {template.tiers.map((tier) => (
                      <tr key={tier.id} className="border-b border-neutral-50 last:border-0">
                        <td className="px-3 py-2 text-sm text-neutral-600 font-mono">{tier.min_quantity}</td>
                        <td className="px-3 py-2 text-sm text-neutral-600 font-mono">
                          {tier.max_quantity ?? <span className="text-neutral-300">unlimited</span>}
                        </td>
                        <td className="px-3 py-2 text-sm text-neutral-700 font-mono">{formatPence(tier.unit_price_pence)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-xs text-neutral-300">No tiers configured.</p>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
