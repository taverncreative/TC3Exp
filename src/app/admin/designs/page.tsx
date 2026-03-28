import Link from 'next/link';
import { loadDesignsList, type DesignListItem } from '@/lib/data/load-designs-list';

export default async function AdminDesignsPage() {
  const designs = await loadDesignsList();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50 bg-neutral-900 text-white">
        <div className="max-w-4xl mx-auto px-4 h-12 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-neutral-400">ADMIN</span>
            <span className="text-sm font-medium">Designs</span>
          </div>
          <Link
            href="/admin/designs/new"
            className="px-3 py-1.5 rounded text-xs font-medium bg-white text-neutral-900 hover:bg-neutral-100 transition-colors"
          >
            Add New Design
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6">
        {designs.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-sm text-neutral-500 mb-4">No designs yet.</p>
            <Link
              href="/admin/designs/new"
              className="text-sm font-medium text-neutral-700 hover:text-neutral-900 transition-colors"
            >
              Create your first design
            </Link>
          </div>
        ) : (
          <div className="space-y-2">
            {designs.map((design) => (
              <DesignRow key={design.slug} design={design} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function DesignRow({ design }: { design: DesignListItem }) {
  const isPublished = design.status === 'published' && design.isActive;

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
        <Link
          href={`/admin/designs/${design.slug}`}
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
