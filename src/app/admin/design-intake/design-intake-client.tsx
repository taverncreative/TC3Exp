'use client';

import { useState, useRef, useTransition } from 'react';
import JSZip from 'jszip';
import type { DesignUpload } from '@/lib/types/schema';
import type {
  DesignTemplateOption,
  PricingTemplateOption,
} from '@/lib/data/load-design-intake';
import {
  uploadDesignFile,
  createDraftFromZipEntry,
  deleteDesignUpload,
  createProductFromUpload,
} from './actions';

// ─── Props ──────────────────────────────────────────────────────────────────

interface DesignIntakeClientProps {
  drafts: DesignUpload[];
  designTemplates: DesignTemplateOption[];
  pricingTemplates: PricingTemplateOption[];
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function slugify(text: string): string {
  const slug = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug || 'design';
}

const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];

function isImageFile(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return IMAGE_EXTENSIONS.includes(ext);
}

function isThumbnail(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.includes('thumb') || lower.includes('preview');
}

// ─── Image dimension check ──────────────────────────────────────────────────

function checkImageDimensions(blob: Blob): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const dims = { width: img.naturalWidth, height: img.naturalHeight };
      URL.revokeObjectURL(url);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

// ─── ZIP parsing types ──────────────────────────────────────────────────────

interface ZipEntry {
  folderName: string;
  slug: string;
  artworkFile: JSZip.JSZipObject;
  thumbnailFile: JSZip.JSZipObject | null;
}

interface UploadProgress {
  phase: 'parsing' | 'uploading' | 'done';
  total: number;
  current: number;
  currentName: string;
  warnings: string[];
  errors: string[];
}

// ─── Component ──────────────────────────────────────────────────────────────

export function DesignIntakeClient({
  drafts: initialDrafts,
  designTemplates,
  pricingTemplates,
}: DesignIntakeClientProps) {
  // ZIP upload state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [zipProcessing, setZipProcessing] = useState(false);
  const [progress, setProgress] = useState<UploadProgress | null>(null);

  // Draft list state
  const [drafts, setDrafts] = useState(initialDrafts);

  // Per-row assignment state
  interface RowState {
    designTemplateId: string;
    pricingTemplateId: string;
    productName: string;
    slug: string;
    error: string | null;
    errorType: 'create' | null;
    warning: string | null;
  }

  const [rowState, setRowState] = useState<Record<string, RowState>>(() => {
    const init: Record<string, RowState> = {};
    for (const d of initialDrafts) {
      init[d.id] = {
        designTemplateId: '',
        pricingTemplateId: '',
        productName: d.name,
        slug: d.slug ?? slugify(d.name),
        error: null,
        errorType: null,
        warning: null,
      };
    }
    return init;
  });

  const [, startCreateTransition] = useTransition();
  const [deletePending, startDeleteTransition] = useTransition();
  const [pendingRowId, setPendingRowId] = useState<string | null>(null);

  // ─── ZIP Upload ─────────────────────────────────────────────────────────

  const handleZipSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || zipProcessing) return;

    setZipProcessing(true);
    setProgress({ phase: 'parsing', total: 0, current: 0, currentName: '', warnings: [], errors: [] });

    try {
      // 1. Parse ZIP
      const arrayBuffer = await file.arrayBuffer();
      let zip: JSZip;
      try {
        zip = await JSZip.loadAsync(arrayBuffer);
      } catch {
        setProgress((p) => p ? { ...p, errors: [...p.errors, 'Invalid ZIP file.'] } : p);
        setZipProcessing(false);
        return;
      }

      // 2. Build folder map with flexible file detection
      const folderMap = new Map<string, { images: JSZip.JSZipObject[]; path: string }>();

      zip.forEach((relativePath, entry) => {
        if (entry.dir) return;
        // Skip macOS junk and hidden files
        if (relativePath.includes('__MACOSX')) return;
        const fileName = relativePath.split('/').pop() ?? '';
        if (fileName.startsWith('.')) return;
        if (!isImageFile(fileName)) return;

        // Get folder path (strip filename)
        const parts = relativePath.split('/');
        parts.pop(); // remove filename
        const folderPath = parts.join('/');

        if (!folderMap.has(folderPath)) {
          folderMap.set(folderPath, { images: [], path: folderPath });
        }
        folderMap.get(folderPath)!.images.push(entry);
      });

      // 3. Detect and strip wrapper folder
      // If there's exactly one top-level folder containing all entries, strip it
      const topLevelFolders = new Set<string>();
      for (const [path] of folderMap) {
        const topLevel = path.split('/')[0];
        if (topLevel) topLevelFolders.add(topLevel);
      }

      let stripPrefix = '';
      if (topLevelFolders.size === 1 && folderMap.size > 1) {
        stripPrefix = [...topLevelFolders][0] + '/';
      }

      // 4. Classify files per folder into artwork + thumbnail
      const entries: ZipEntry[] = [];
      const usedSlugs = new Set<string>();
      const warnings: string[] = [];

      for (const [path, { images: unsortedImages }] of folderMap) {
        // Skip the wrapper folder itself if it only contains subfolders
        if (stripPrefix && path === stripPrefix.replace(/\/$/, '')) continue;

        // Sort alphabetically for deterministic classification
        const images = [...unsortedImages].sort((a, b) => a.name.localeCompare(b.name));

        // Get display name (strip prefix)
        const displayPath = stripPrefix ? path.replace(stripPrefix, '') : path;
        if (!displayPath) continue;

        // Folder name is the last segment
        const folderName = displayPath.split('/').pop() ?? displayPath;

        if (images.length === 0) {
          warnings.push(`Skipped: ${folderName} (no images)`);
          continue;
        }

        // Classify: thumbnail = file with "thumb"/"preview" in name
        const thumbFiles = images.filter((img) => isThumbnail(img.name.split('/').pop() ?? ''));
        const artworkFiles = images.filter((img) => !isThumbnail(img.name.split('/').pop() ?? ''));

        let artworkFile: JSZip.JSZipObject;
        let thumbnailFile: JSZip.JSZipObject | null;

        if (images.length === 1) {
          // Single image: use as both artwork and thumbnail
          artworkFile = images[0];
          thumbnailFile = images[0];
        } else {
          // Multiple images: artwork = first non-thumb, thumbnail = first thumb or second image
          artworkFile = artworkFiles[0] ?? thumbFiles[0];
          thumbnailFile = thumbFiles[0] ?? images[1] ?? null;
          // Ensure thumbnail differs from artwork
          if (thumbnailFile === artworkFile && images.length > 1) {
            thumbnailFile = images.find((img) => img !== artworkFile) ?? null;
          }
        }

        if (!artworkFile) {
          warnings.push(`Skipped: ${folderName} (no valid artwork)`);
          continue;
        }

        // Generate unique slug within this ZIP batch
        // Normalize first so "Blue Roses" / "blue-roses" / "blue_roses" all collide correctly
        const baseSlug = slugify(folderName);
        let slug = baseSlug;
        let slugAttempt = 0;
        while (usedSlugs.has(slug)) {
          slugAttempt++;
          slug = `${baseSlug}-${slugAttempt + 1}`;
        }
        usedSlugs.add(slug);

        entries.push({ folderName, slug, artworkFile, thumbnailFile });
      }

      if (entries.length === 0) {
        setProgress({
          phase: 'done',
          total: 0,
          current: 0,
          currentName: '',
          warnings,
          errors: ['No valid design folders found in ZIP.'],
        });
        setZipProcessing(false);
        return;
      }

      setProgress({ phase: 'uploading', total: entries.length, current: 0, currentName: '', warnings, errors: [] });

      // 5. Process entries sequentially (slugs already assigned during parsing)
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const entrySlug = entry.slug;

        setProgress((p) => p ? { ...p, current: i + 1, currentName: entry.folderName } : p);

        try {
          const timestamp = Date.now();

          // Upload artwork
          const artworkExt = entry.artworkFile.name.split('.').pop()?.toLowerCase() ?? 'png';
          const artworkBlob = await entry.artworkFile.async('blob');

          if (artworkBlob.size > 20 * 1024 * 1024) {
            setProgress((p) => p ? {
              ...p,
              warnings: [...p.warnings, `Skipped: ${entry.folderName} (artwork > 20MB)`],
            } : p);
            continue;
          }

          // Check image dimensions for quality warning
          let lowResWarning: string | null = null;
          const dims = await checkImageDimensions(artworkBlob);
          if (dims && dims.width < 1000) {
            lowResWarning = `Low resolution (${dims.width}×${dims.height}px), may affect print quality`;
            setProgress((p) => p ? {
              ...p,
              warnings: [...p.warnings, `${entry.folderName}: ${lowResWarning}`],
            } : p);
          }

          const artworkPath = `designs/${entrySlug}/${timestamp}-artwork.${artworkExt}`;
          const artworkForm = new FormData();
          artworkForm.set('file', new File([artworkBlob], `artwork.${artworkExt}`));
          artworkForm.set('storagePath', artworkPath);

          const artworkResult = await uploadDesignFile(artworkForm);
          if (!artworkResult.success || !artworkResult.url) {
            setProgress((p) => p ? {
              ...p,
              errors: [...p.errors, `${entry.folderName}: ${artworkResult.error ?? 'Upload failed'}`],
            } : p);
            continue;
          }

          // Upload thumbnail (if exists and differs from artwork)
          let thumbnailUrl: string | null = null;
          if (entry.thumbnailFile) {
            if (entry.thumbnailFile === entry.artworkFile) {
              // Single image: reuse artwork URL as thumbnail
              thumbnailUrl = artworkResult.url!;
            } else {
              const thumbExt = entry.thumbnailFile.name.split('.').pop()?.toLowerCase() ?? 'jpg';
              const thumbBlob = await entry.thumbnailFile.async('blob');
              const thumbPath = `designs/${entrySlug}/${timestamp}-thumbnail.${thumbExt}`;
              const thumbForm = new FormData();
              thumbForm.set('file', new File([thumbBlob], `thumbnail.${thumbExt}`));
              thumbForm.set('storagePath', thumbPath);

              const thumbResult = await uploadDesignFile(thumbForm);
              if (thumbResult.success && thumbResult.url) {
                thumbnailUrl = thumbResult.url;
              }
              // Non-fatal if thumbnail upload fails
            }
          }

          // Create draft record
          const draftResult = await createDraftFromZipEntry(
            entry.folderName,
            entrySlug,
            artworkResult.url,
            thumbnailUrl,
            file.name,
          );

          if (draftResult.success && draftResult.id) {
            const resolvedSlug = draftResult.slug ?? entrySlug;
            const newDraft: DesignUpload = {
              id: draftResult.id,
              name: entry.folderName,
              image_url: artworkResult.url,
              slug: resolvedSlug,
              thumbnail_url: thumbnailUrl,
              source_zip_name: file.name,
              status: 'draft',
              created_at: new Date().toISOString(),
            };
            setDrafts((prev) => [newDraft, ...prev]);
            setRowState((prev) => ({
              ...prev,
              [newDraft.id]: {
                designTemplateId: '',
                pricingTemplateId: '',
                productName: entry.folderName,
                slug: resolvedSlug,
                error: null,
                errorType: null,
                warning: lowResWarning,
              },
            }));
          } else {
            setProgress((p) => p ? {
              ...p,
              errors: [...p.errors, `${entry.folderName}: ${draftResult.error ?? 'Failed to create draft'}`],
            } : p);
          }
        } catch (err) {
          setProgress((p) => p ? {
            ...p,
            errors: [...p.errors, `${entry.folderName}: ${err instanceof Error ? err.message : 'Unexpected error'}`],
          } : p);
        }
      }

      // Done
      setProgress((p) => p ? { ...p, phase: 'done', currentName: '' } : p);
    } catch (err) {
      setProgress((p) => p ? {
        ...p,
        errors: [...p.errors, `ZIP processing failed: ${err instanceof Error ? err.message : 'Unknown error'}`],
      } : p);
    } finally {
      setZipProcessing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // ─── Row handlers ─────────────────────────────────────────────────────

  const updateRow = (id: string, patch: Partial<RowState>) => {
    setRowState((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  };

  const handleDesignTemplateChange = (uploadId: string, designTemplateId: string) => {
    const dt = designTemplates.find((t) => t.id === designTemplateId);
    updateRow(uploadId, {
      designTemplateId,
      pricingTemplateId: dt?.default_pricing_template_id ?? '',
      error: null,
      errorType: null,
    });
  };

  const handleDelete = (id: string) => {
    startDeleteTransition(async () => {
      await deleteDesignUpload(id);
      setDrafts((prev) => prev.filter((d) => d.id !== id));
    });
  };

  const handleCreate = (upload: DesignUpload) => {
    const row = rowState[upload.id];
    if (!row || pendingRowId === upload.id || pendingRowId) return;

    updateRow(upload.id, { error: null, errorType: null });
    setPendingRowId(upload.id);
    startCreateTransition(async () => {
      try {
        const result = await createProductFromUpload({
          designUploadId: upload.id,
          productName: row.productName,
          slug: row.slug,
          designTemplateId: row.designTemplateId,
          pricingTemplateId: row.pricingTemplateId,
        });
        // Only reached if redirect didn't happen (i.e. failure)
        if (!result.success) {
          updateRow(upload.id, { error: result.error ?? 'Creation failed.', errorType: 'create' });
        }
      } catch {
        // redirect() throws — this is expected on success
        // If it's a real error, the server action returns { success: false } instead
      } finally {
        setPendingRowId(null);
      }
    });
  };

  // ─── Render ───────────────────────────────────────────────────────────

  return (
    <div className="bg-neutral-50">
      <main className="max-w-5xl mx-auto px-6 py-6">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-lg font-semibold text-neutral-800">Design Intake</h1>
          <p className="text-xs text-neutral-400">
            Upload artwork ZIP, assign to design templates, and create products.
          </p>
        </div>

        {/* ZIP Upload Section */}
        <section className="bg-white rounded-lg border border-neutral-200 p-5 mb-6 space-y-4">
          <h2 className="text-sm font-semibold text-neutral-700">Upload Artwork ZIP</h2>
          <p className="text-xs text-neutral-400">
            ZIP structure: one folder per design, each containing artwork image (PNG/JPG/WebP).
            Files with &ldquo;thumb&rdquo; in the name are used as thumbnails.
          </p>

          <div className="flex items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip"
              onChange={handleZipSelect}
              disabled={zipProcessing}
              className="text-sm text-neutral-600 file:mr-3 file:px-4 file:py-2 file:rounded-lg file:border-0 file:bg-neutral-900 file:text-white file:text-sm file:font-medium file:cursor-pointer hover:file:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed"
            />
          </div>

          {/* Progress */}
          {progress && (
            <div className="space-y-2">
              {progress.phase === 'parsing' && (
                <p className="text-xs text-neutral-500">Parsing ZIP...</p>
              )}

              {progress.total > 0 && progress.phase !== 'parsing' && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-neutral-500">
                    <span>
                      {progress.phase === 'uploading'
                        ? `Uploading ${progress.current} of ${progress.total}: ${progress.currentName}`
                        : `Done — ${progress.current} of ${progress.total} processed`}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-neutral-800 rounded-full transition-all duration-300"
                      style={{ width: `${(progress.current / progress.total) * 100}%` }}
                    />
                  </div>
                </div>
              )}

              {progress.warnings.length > 0 && (
                <div className="space-y-1">
                  {progress.warnings.map((w, i) => (
                    <p key={i} className="text-xs text-amber-600">{w}</p>
                  ))}
                </div>
              )}

              {progress.errors.length > 0 && (
                <div className="space-y-1">
                  {progress.errors.map((e, i) => (
                    <p key={i} className="text-xs text-red-500">{e}</p>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Draft Uploads List */}
        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-neutral-700">
            Draft Uploads ({drafts.length})
          </h2>

          {drafts.length === 0 ? (
            <div className="bg-white rounded-lg border border-neutral-200 p-8 text-center">
              <p className="text-sm text-neutral-400">No draft uploads. Upload a ZIP above to get started.</p>
            </div>
          ) : (
            drafts.map((upload) => {
              const row = rowState[upload.id];
              if (!row) return null;

              const isRowPending = pendingRowId === upload.id;
              const canCreate =
                row.designTemplateId &&
                row.pricingTemplateId &&
                row.productName.trim().length > 0 &&
                row.slug.trim().length >= 3 &&
                !pendingRowId;

              return (
                <div
                  key={upload.id}
                  className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3"
                >
                  {/* Top row: thumbnail + name + source + delete */}
                  <div className="flex items-start gap-3">
                    <div className="w-16 h-20 rounded border border-neutral-100 bg-neutral-50 overflow-hidden flex-shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={upload.thumbnail_url ?? upload.image_url}
                        alt={upload.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-neutral-700 truncate">{upload.name}</p>
                        {upload.source_zip_name && (
                          <span className="flex-shrink-0 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wider bg-neutral-100 text-neutral-400 rounded">
                            ZIP
                          </span>
                        )}
                      </div>
                      {upload.source_zip_name && (
                        <p className="text-[10px] text-neutral-300 truncate">from {upload.source_zip_name}</p>
                      )}
                      <p className="text-[10px] text-neutral-400 font-mono truncate">{upload.image_url}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(upload.id)}
                      disabled={deletePending}
                      className="text-neutral-300 hover:text-red-500 transition-colors text-lg leading-none"
                      title="Delete draft"
                    >
                      &times;
                    </button>
                  </div>

                  {/* Assignment controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Design Template</span>
                      <select
                        className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-neutral-400"
                        value={row.designTemplateId}
                        onChange={(e) => handleDesignTemplateChange(upload.id, e.target.value)}
                      >
                        <option value="">Select...</option>
                        {designTemplates.map((dt) => (
                          <option key={dt.id} value={dt.id}>{dt.name}</option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Pricing Template</span>
                      <select
                        className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-1 focus:ring-neutral-400"
                        value={row.pricingTemplateId}
                        onChange={(e) => updateRow(upload.id, { pricingTemplateId: e.target.value, error: null, errorType: null })}
                      >
                        <option value="">Select...</option>
                        {pricingTemplates.map((pt) => (
                          <option key={pt.id} value={pt.id}>{pt.name}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="space-y-1">
                      <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Product Name</span>
                      <input
                        type="text"
                        className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-neutral-400"
                        value={row.productName}
                        onChange={(e) => {
                          const name = e.target.value;
                          updateRow(upload.id, {
                            productName: name,
                            slug: slugify(name),
                            error: null,
                            errorType: null,
                          });
                        }}
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-[10px] text-neutral-500 uppercase tracking-wider">Slug</span>
                      <input
                        type="text"
                        className="w-full rounded border border-neutral-200 px-2 py-1.5 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-neutral-400"
                        value={row.slug}
                        onChange={(e) => updateRow(upload.id, { slug: e.target.value, error: null, errorType: null })}
                      />
                    </label>
                  </div>

                  {/* Warning + Error */}
                  {row.warning && (
                    <p className="text-xs text-amber-600">{row.warning}</p>
                  )}
                  {row.error && (
                    <p className="text-xs text-red-500">{row.error}</p>
                  )}

                  <button
                    type="button"
                    disabled={!canCreate}
                    onClick={() => handleCreate(upload)}
                    className="px-4 py-2 rounded-lg text-sm font-medium bg-neutral-900 text-white hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    {isRowPending
                      ? 'Creating...'
                      : row.errorType === 'create'
                        ? 'Retry'
                        : 'Begin Design'}
                  </button>
                </div>
              );
            })
          )}
        </section>
      </main>
    </div>
  );
}
