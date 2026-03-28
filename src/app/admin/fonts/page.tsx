'use client';

import { useState, useEffect, useTransition } from 'react';
import Link from 'next/link';
import { createBrowserClient } from '@/lib/supabase/client';
import { uploadFont, deleteFont, renamePresetFont, deleteTypographyPreset } from './actions';

interface CustomFont {
  id: string;
  family_name: string;
  file_url: string;
  file_format: string;
  created_at: string;
}

interface SystemPreset {
  id: string;
  name: string;
  font_family: string;
  font_weight: number;
  font_style: string;
  font_size_pt: number;
}

export default function FontsPage() {
  const [fonts, setFonts] = useState<CustomFont[]>([]);
  const [presets, setPresets] = useState<SystemPreset[]>([]);
  const [familyName, setFamilyName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<string | null>(null);

  // Load data
  useEffect(() => {
    const supabase = createBrowserClient();
    supabase
      .from('custom_fonts')
      .select('*')
      .order('family_name')
      .then(({ data }: { data: CustomFont[] | null }) => {
        if (data) setFonts(data);
      });
    supabase
      .from('typography_presets')
      .select('id, name, font_family, font_weight, font_style, font_size_pt')
      .order('name')
      .then(({ data }: { data: SystemPreset[] | null }) => {
        if (data) setPresets(data);
      });
  }, []);

  // Register custom fonts in browser
  useEffect(() => {
    for (const font of fonts) {
      const face = new FontFace(
        font.family_name,
        `url(${font.file_url})`,
        { weight: '400', style: 'normal' }
      );
      face.load().then((loaded) => {
        document.fonts.add(loaded);
      }).catch(() => {});
    }
  }, [fonts]);

  const handleUpload = () => {
    if (!file || !familyName.trim()) {
      setStatus('Please provide a font name and file');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('familyName', familyName.trim());

    startTransition(async () => {
      const result = await uploadFont(formData);
      if (result.success && result.font) {
        setFonts((prev) => [...prev, { ...result.font!, file_format: 'truetype', created_at: new Date().toISOString() }]);
        setFamilyName('');
        setFile(null);
        setStatus(`"${result.font.family_name}" uploaded successfully`);
      } else {
        setStatus(result.error ?? 'Upload failed');
      }
    });
  };

  const handleDeleteFont = (font: CustomFont) => {
    if (!confirm(`Delete font "${font.family_name}"?`)) return;
    startTransition(async () => {
      const result = await deleteFont(font.id);
      if (result.success) {
        setFonts((prev) => prev.filter((f) => f.id !== font.id));
        setStatus(`"${font.family_name}" deleted`);
      } else {
        setStatus(result.error ?? 'Delete failed');
      }
    });
  };

  const handleRenamePresetFont = (presetId: string, newFamily: string) => {
    startTransition(async () => {
      const result = await renamePresetFont(presetId, newFamily);
      if (result.success) {
        setPresets((prev) =>
          prev.map((p) => p.id === presetId ? { ...p, font_family: newFamily } : p)
        );
      } else {
        setStatus(result.error ?? 'Rename failed');
      }
    });
  };

  const handleDeletePreset = (preset: SystemPreset) => {
    if (!confirm(`Delete preset "${preset.name}"? This may affect designs using it.`)) return;
    startTransition(async () => {
      const result = await deleteTypographyPreset(preset.id);
      if (result.success) {
        setPresets((prev) => prev.filter((p) => p.id !== preset.id));
        setStatus(`"${preset.name}" deleted`);
      } else {
        setStatus(result.error ?? 'Delete failed');
      }
    });
  };

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="sticky top-0 z-50 bg-neutral-900 text-white">
        <div className="max-w-3xl mx-auto px-4 h-12 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="text-xs font-mono text-neutral-400 hover:text-white transition-colors">ADMIN</Link>
            <span className="text-xs text-neutral-600">›</span>
            <span className="text-sm font-medium">Fonts</span>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        {/* Upload form */}
        <section className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3">
          <h2 className="text-sm font-semibold text-neutral-700">Upload Font</h2>

          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="block text-xs text-neutral-500 mb-1">Font Family Name</span>
              <input
                type="text"
                className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900/10"
                placeholder="e.g. Great Vibes"
                value={familyName}
                onChange={(e) => setFamilyName(e.target.value)}
              />
            </label>
            <label>
              <span className="block text-xs text-neutral-500 mb-1">Font File (.ttf or .otf)</span>
              <input
                type="file"
                accept=".ttf,.otf"
                className="w-full text-sm text-neutral-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-neutral-100 file:text-neutral-700 hover:file:bg-neutral-200"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleUpload}
              disabled={isPending || !file || !familyName.trim()}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-neutral-900 text-white hover:opacity-90 disabled:opacity-50 transition-all"
            >
              {isPending ? 'Uploading...' : 'Upload Font'}
            </button>
            {status && <span className="text-xs text-neutral-500">{status}</span>}
          </div>
        </section>

        {/* Custom font library */}
        <section className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3">
          <h2 className="text-sm font-semibold text-neutral-700">Uploaded Fonts ({fonts.length})</h2>

          {fonts.length === 0 ? (
            <p className="text-sm text-neutral-400">No custom fonts uploaded yet.</p>
          ) : (
            <div className="space-y-2">
              {fonts.map((font) => (
                <div
                  key={font.id}
                  className="flex items-center justify-between rounded-lg border border-neutral-100 px-3 py-2"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-neutral-700">{font.family_name}</p>
                    <p
                      className="text-lg text-neutral-500 mt-0.5 truncate"
                      style={{ fontFamily: font.family_name }}
                    >
                      The quick brown fox jumps over the lazy dog
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteFont(font)}
                    className="text-xs text-red-400 hover:text-red-600 transition-colors shrink-0 ml-3"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* System typography presets */}
        <section className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-neutral-700">Typography Presets ({presets.length})</h2>
            <p className="text-xs text-neutral-400 mt-0.5">System presets used by design templates. Change the font family to use an uploaded font.</p>
          </div>

          <div className="space-y-2">
            {presets.map((preset) => (
              <div
                key={preset.id}
                className="rounded-lg border border-neutral-100 px-3 py-2 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-neutral-700">{preset.name}</p>
                    <p className="text-[10px] text-neutral-300 font-mono">
                      {preset.font_weight} · {preset.font_style} · {preset.font_size_pt}pt
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeletePreset(preset)}
                    className="text-xs text-red-400 hover:text-red-600 transition-colors shrink-0 ml-3"
                  >
                    Delete
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-neutral-400 shrink-0">Font family:</span>
                  <input
                    type="text"
                    className="flex-1 rounded border border-neutral-200 bg-white px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-neutral-900/10"
                    value={preset.font_family}
                    onChange={(e) => {
                      setPresets((prev) =>
                        prev.map((p) => p.id === preset.id ? { ...p, font_family: e.target.value } : p)
                      );
                    }}
                    onBlur={(e) => {
                      handleRenamePresetFont(preset.id, e.target.value);
                    }}
                  />
                </div>
                <p
                  className="text-base text-neutral-500 truncate"
                  style={{
                    fontFamily: preset.font_family,
                    fontWeight: preset.font_weight,
                    fontStyle: preset.font_style,
                  }}
                >
                  The quick brown fox jumps over the lazy dog
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
