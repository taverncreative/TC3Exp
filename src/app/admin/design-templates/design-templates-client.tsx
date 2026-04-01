'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import type { DesignTemplate } from '@/lib/types/schema';
import {
  createDesignTemplate,
  updateDesignTemplate,
  duplicateDesignTemplate,
  deleteDesignTemplate,
} from './actions';

interface ProductTemplateOption {
  id: string;
  name: string;
  width_mm: number;
  height_mm: number;
  bleed_mm: number;
  dpi: number;
}

interface Option {
  id: string;
  name: string;
}

interface DpiLink {
  slug: string;
  editorPath: string;
}

interface DesignTemplatesClientProps {
  templates: DesignTemplate[];
  productTemplates: ProductTemplateOption[];
  layoutTemplates: Option[];
  pricingTemplates: Option[];
  /** Map of layout_template_id → DPI slug + editor route */
  representativeDpis: Record<string, DpiLink>;
}

// ─── Settings Edit State (name, pricing, product/layout template) ────────────

interface SettingsState {
  name: string;
  product_template_id: string;
  layout_template_id: string;
  default_pricing_template_id: string;
}

export function DesignTemplatesClient({
  templates: initialTemplates,
  productTemplates,
  layoutTemplates,
  pricingTemplates,
  representativeDpis,
}: DesignTemplatesClientProps) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Create form fields
  const [name, setName] = useState('');
  const [productTemplateId, setProductTemplateId] = useState('');
  const [layoutTemplateId, setLayoutTemplateId] = useState('');
  const [pricingTemplateId, setPricingTemplateId] = useState('');

  // Settings edit (inline rename / reassign)
  const [settingsId, setSettingsId] = useState<string | null>(null);
  const [settingsState, setSettingsState] = useState<SettingsState | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Deleting
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const resetForm = () => {
    setName('');
    setProductTemplateId('');
    setLayoutTemplateId('');
    setPricingTemplateId('');
    setFormError(null);
  };

  // ─── Create ───────────────────────────────────────────────────────────────

  const handleCreate = () => {
    if (isPending) return;
    setFormError(null);

    startTransition(async () => {
      const result = await createDesignTemplate({
        name,
        product_template_id: productTemplateId,
        layout_template_id: layoutTemplateId,
        default_pricing_template_id: pricingTemplateId || null,
      });

      if (!result.success) {
        setFormError(result.error ?? 'Creation failed.');
        return;
      }

      const slug = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '') || 'template';
      setTemplates((prev) => [
        ...prev,
        {
          id: result.id!,
          name: name.trim(),
          slug,
          product_template_id: productTemplateId,
          layout_template_id: layoutTemplateId,
          default_pricing_template_id: pricingTemplateId || null,
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]);
      resetForm();
      setShowForm(false);
    });
  };

  // ─── Settings (rename, reassign product/layout/pricing) ───────────────────

  const openSettings = (t: DesignTemplate) => {
    setSettingsId(t.id);
    setSettingsState({
      name: t.name,
      product_template_id: t.product_template_id,
      layout_template_id: t.layout_template_id,
      default_pricing_template_id: t.default_pricing_template_id ?? '',
    });
    setSettingsError(null);
  };

  const closeSettings = () => {
    setSettingsId(null);
    setSettingsState(null);
    setSettingsError(null);
  };

  const handleSaveSettings = () => {
    if (isPending || !settingsId || !settingsState) return;
    setSettingsError(null);

    startTransition(async () => {
      const result = await updateDesignTemplate(settingsId, {
        name: settingsState.name,
        product_template_id: settingsState.product_template_id,
        layout_template_id: settingsState.layout_template_id,
        default_pricing_template_id: settingsState.default_pricing_template_id || null,
      });

      if (!result.success) {
        setSettingsError(result.error ?? 'Update failed.');
        return;
      }

      const slug = settingsState.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '') || 'template';
      setTemplates((prev) =>
        prev.map((t) =>
          t.id === settingsId
            ? {
                ...t,
                name: settingsState.name.trim(),
                slug,
                product_template_id: settingsState.product_template_id,
                layout_template_id: settingsState.layout_template_id,
                default_pricing_template_id: settingsState.default_pricing_template_id || null,
                updated_at: new Date().toISOString(),
              }
            : t,
        ),
      );
      closeSettings();
    });
  };

  // ─── Duplicate ────────────────────────────────────────────────────────────

  const handleDuplicate = (id: string) => {
    if (isPending) return;

    startTransition(async () => {
      const result = await duplicateDesignTemplate(id);
      if (!result.success) return;

      const source = templates.find((t) => t.id === id);
      if (source && result.id) {
        const baseName = source.name.replace(/\s*\(Copy(?:\s\d+)?\)\s*$/, '');
        const copyName = `${baseName} (Copy)`;
        const slug = copyName.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '') || 'template';
        setTemplates((prev) => [
          ...prev,
          {
            ...source,
            id: result.id!,
            name: copyName,
            slug,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ]);
      }
    });
  };

  // ─── Delete ───────────────────────────────────────────────────────────────

  const handleDelete = (id: string) => {
    if (deletingId) return;
    setDeletingId(id);

    startTransition(async () => {
      const result = await deleteDesignTemplate(id);
      if (result.success) {
        setTemplates((prev) => prev.filter((t) => t.id !== id));
        if (settingsId === id) closeSettings();
      }
      setDeletingId(null);
    });
  };

  const canCreate = name.trim().length > 0 && productTemplateId && layoutTemplateId && !isPending;

  // ─── Render ───────────────────────────────────────────────────────────────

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
          <h3 className="text-sm font-medium text-neutral-700">New Design Template</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. 5×7 Portrait — Centred Floral"
                className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-400"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Product Template</span>
              <select
                value={productTemplateId}
                onChange={(e) => setProductTemplateId(e.target.value)}
                className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-neutral-400"
              >
                <option value="">Select...</option>
                {productTemplates.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.name} ({pt.width_mm}×{pt.height_mm}mm)
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Layout Template</span>
              <select
                value={layoutTemplateId}
                onChange={(e) => setLayoutTemplateId(e.target.value)}
                className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-neutral-400"
              >
                <option value="">Select...</option>
                {layoutTemplates.map((lt) => (
                  <option key={lt.id} value={lt.id}>{lt.name}</option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Default Pricing (optional)</span>
              <select
                value={pricingTemplateId}
                onChange={(e) => setPricingTemplateId(e.target.value)}
                className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-neutral-400"
              >
                <option value="">None</option>
                {pricingTemplates.map((pr) => (
                  <option key={pr.id} value={pr.id}>{pr.name}</option>
                ))}
              </select>
            </label>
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

      {/* Templates list */}
      {templates.length === 0 ? (
        <div className="bg-white rounded-lg border border-neutral-200 p-8 text-center">
          <p className="text-sm text-neutral-400">No active design templates.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {templates.map((t) => {
            const pt = productTemplates.find((p) => p.id === t.product_template_id);
            const ltName = layoutTemplates.find((l) => l.id === t.layout_template_id)?.name ?? t.layout_template_id;
            const prName = t.default_pricing_template_id
              ? pricingTemplates.find((p) => p.id === t.default_pricing_template_id)?.name ?? null
              : null;
            const isSettingsOpen = settingsId === t.id;
            const dpiLink = representativeDpis[t.layout_template_id];

            return (
              <div key={t.id} className="bg-white rounded-lg border border-neutral-200 overflow-hidden">
                {/* Card content */}
                <div className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="text-sm font-semibold text-neutral-800 truncate">{t.name}</h3>
                        <span className="text-[10px] font-mono text-neutral-400 shrink-0">{t.slug}</span>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500">
                        <span>
                          <span className="text-neutral-400">Product:</span>{' '}
                          {pt?.name ?? t.product_template_id}
                          {pt && (
                            <span className="text-neutral-400 ml-1">
                              ({pt.width_mm}×{pt.height_mm}mm, {pt.bleed_mm}mm bleed, {pt.dpi} DPI)
                            </span>
                          )}
                        </span>
                        <span>
                          <span className="text-neutral-400">Layout:</span> {ltName}
                        </span>
                        {prName && (
                          <span>
                            <span className="text-neutral-400">Pricing:</span> {prName}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1 shrink-0">
                      {dpiLink ? (
                        <Link
                          href={`/admin/${dpiLink.editorPath}/${dpiLink.slug}`}
                          className="px-2.5 py-1 rounded text-[10px] font-medium bg-neutral-900 text-white hover:bg-neutral-800 transition-colors"
                        >
                          Edit Layout
                        </Link>
                      ) : (
                        <span className="px-2.5 py-1 rounded text-[10px] font-medium text-neutral-300 cursor-not-allowed" title="No designs use this template yet">
                          Edit Layout
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => isSettingsOpen ? closeSettings() : openSettings(t)}
                        className={`px-2 py-1 rounded text-[10px] font-medium transition-colors ${
                          isSettingsOpen
                            ? 'bg-neutral-100 text-neutral-700'
                            : 'text-neutral-400 hover:text-neutral-600 hover:bg-neutral-50'
                        }`}
                        title="Rename, change pricing or product template"
                      >
                        Settings
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicate(t.id)}
                        disabled={isPending}
                        className="px-2 py-1 rounded text-[10px] font-medium text-neutral-400 hover:text-neutral-600 hover:bg-neutral-50 disabled:opacity-40 transition-colors"
                        title="Duplicate"
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(t.id)}
                        disabled={deletingId === t.id}
                        className="px-2 py-1 rounded text-[10px] font-medium text-neutral-300 hover:text-red-500 hover:bg-red-50 disabled:opacity-40 transition-colors"
                        title="Delete"
                      >
                        &times;
                      </button>
                    </div>
                  </div>
                </div>

                {/* ── Settings panel (rename, reassign) ──────────── */}
                {isSettingsOpen && settingsState && (
                  <div className="border-t border-neutral-100 bg-neutral-50/50 px-4 py-3 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Name</span>
                        <input
                          type="text"
                          value={settingsState.name}
                          onChange={(e) => setSettingsState({ ...settingsState, name: e.target.value })}
                          className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-400"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Product Template</span>
                        <select
                          value={settingsState.product_template_id}
                          onChange={(e) => setSettingsState({ ...settingsState, product_template_id: e.target.value })}
                          className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-neutral-400"
                        >
                          {productTemplates.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.width_mm}×{p.height_mm}mm)
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Layout Template</span>
                        <select
                          value={settingsState.layout_template_id}
                          onChange={(e) => setSettingsState({ ...settingsState, layout_template_id: e.target.value })}
                          className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-neutral-400"
                        >
                          {layoutTemplates.map((l) => (
                            <option key={l.id} value={l.id}>{l.name}</option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Default Pricing</span>
                        <select
                          value={settingsState.default_pricing_template_id}
                          onChange={(e) => setSettingsState({ ...settingsState, default_pricing_template_id: e.target.value })}
                          className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-neutral-400"
                        >
                          <option value="">None</option>
                          {pricingTemplates.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {settingsError && <p className="text-xs text-red-500">{settingsError}</p>}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleSaveSettings}
                        disabled={isPending || !settingsState.name.trim() || !settingsState.product_template_id || !settingsState.layout_template_id}
                        className="px-3 py-1.5 rounded text-xs font-medium bg-neutral-900 text-white hover:bg-neutral-800 disabled:opacity-40 transition-colors"
                      >
                        {isPending ? 'Saving...' : 'Save'}
                      </button>
                      <button
                        type="button"
                        onClick={closeSettings}
                        className="px-3 py-1.5 rounded text-xs font-medium text-neutral-500 hover:text-neutral-700 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
