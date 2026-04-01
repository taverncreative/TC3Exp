import Link from 'next/link';
import { loadDesignsList } from '@/lib/data/load-designs-list';
import { DesignsListClient } from './designs-list-client';

export default async function AdminDesignsPage() {
  const designs = await loadDesignsList();

  return (
    <div className="bg-neutral-50">
      <main className="max-w-4xl mx-auto px-6 py-6">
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
          <DesignsListClient designs={designs} />
        )}
      </main>
    </div>
  );
}
