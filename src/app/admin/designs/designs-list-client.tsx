'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { DuplicateButton } from './duplicate-button';
import type { DesignListItem } from '@/lib/data/load-designs-list';

interface DesignsListClientProps {
  designs: DesignListItem[];
}

export function DesignsListClient({ designs }: DesignsListClientProps) {
  const [activeTab, setActiveTab] = useState('all');

  // Build tabs from the data — always "All" first, then one tab per product type
  const productTypes = useMemo(() => {
    const seen = new Map<string, string>(); // slug → name
    for (const d of designs) {
      if (!seen.has(d.productTypeSlug)) {
        seen.set(d.productTypeSlug, d.productTypeName);
      }
    }
    return Array.from(seen.entries()).map(([slug, name]) => ({ slug, name }));
  }, [designs]);

  const filtered = useMemo(
    () => activeTab === 'all' ? designs : designs.filter((d) => d.productTypeSlug === activeTab),
    [designs, activeTab],
  );

  return (
    <>
      {/* Sub-category tabs */}
      {productTypes.length > 1 && (
        <div className="flex gap-1 mb-4 border-b border-neutral-200">
          <TabButton
            label="All"
            active={activeTab === 'all'}
            count={designs.length}
            onClick={() => setActiveTab('all')}
          />
          {productTypes.map((pt) => (
            <TabButton
              key={pt.slug}
              label={pt.name}
              active={activeTab === pt.slug}
              count={designs.filter((d) => d.productTypeSlug === pt.slug).length}
              onClick={() => setActiveTab(pt.slug)}
            />
          ))}
        </div>
      )}

      {/* Design rows */}
      {filtered.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-sm text-neutral-500">No designs in this category.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((design) => (
            <DesignRow key={design.slug} design={design} />
          ))}
        </div>
      )}
    </>
  );
}

function TabButton({
  label,
  active,
  count,
  onClick,
}: {
  label: string;
  active: boolean;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-2 text-sm font-medium transition-colors relative -mb-px ${
        active
          ? 'text-neutral-900 border-b-2 border-neutral-900'
          : 'text-neutral-400 hover:text-neutral-600'
      }`}
    >
      {label}
      <span className={`ml-1.5 text-[10px] ${active ? 'text-neutral-500' : 'text-neutral-300'}`}>
        {count}
      </span>
    </button>
  );
}

function DesignRow({ design }: { design: DesignListItem }) {
  const isPublished = design.status === 'published' && design.isActive;
  const isConcertina = design.productTypeSlug === 'concertina-invitation';
  const configPath = isConcertina
    ? `/admin/concertinas/${design.slug}`
    : `/admin/designs/${design.slug}`;

  return (
    <div className="flex items-center gap-4 rounded-lg border border-neutral-200 bg-white px-4 py-3 hover:border-neutral-300 transition-colors">
      {/* Thumbnail */}
      <div className="h-14 w-10 rounded overflow-hidden bg-neutral-100 shrink-0">
        {design.thumbnailUrl ? (
          <img
            src={design.thumbnailUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center text-neutral-300 text-[8px]">
            —
          </div>
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-neutral-800 truncate">
            {design.name}
          </span>
          <span
            className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-medium ${
              isPublished
                ? 'bg-green-100 text-green-700'
                : 'bg-neutral-100 text-neutral-500'
            }`}
          >
            {isPublished ? 'Published' : 'Draft'}
          </span>
          {isConcertina && (
            <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-50 text-blue-600">
              Concertina
            </span>
          )}
        </div>
        <p className="text-xs text-neutral-400 mt-0.5 font-mono truncate">
          {design.slug}
        </p>
      </div>

      {/* Date */}
      <div className="hidden sm:block text-xs text-neutral-400 shrink-0">
        {isPublished && design.publishedAt
          ? new Date(design.publishedAt).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
            })
          : new Date(design.createdAt).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
            })}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-3 shrink-0">
        <DuplicateButton dpiId={design.id} />
        <Link
          href={configPath}
          className="text-xs font-medium text-neutral-600 hover:text-neutral-900 transition-colors"
        >
          Config
        </Link>
        {isPublished && (
          <Link
            href={`/products/${design.slug}`}
            className="text-xs text-neutral-400 hover:text-neutral-700 transition-colors"
            target="_blank"
          >
            View
          </Link>
        )}
      </div>
    </div>
  );
}
