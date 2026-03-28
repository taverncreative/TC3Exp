import Link from 'next/link';
import { loadSwatchesForEdit } from '@/lib/data/load-swatches';
import { NewDesignForm } from './new-design-form';

export default async function NewDesignPage() {
  const swatches = await loadSwatchesForEdit();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50 bg-neutral-900 text-white">
        <div className="max-w-2xl mx-auto px-4 h-12 flex items-center gap-3">
          <Link
            href="/admin/designs"
            className="text-xs font-mono text-neutral-400 hover:text-white transition-colors"
          >
            ADMIN
          </Link>
          <span className="text-xs text-neutral-600">›</span>
          <span className="text-sm font-medium">Add New Design</span>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6">
        <h1 className="text-xl font-medium tracking-tight mb-2">
          Add New Invitation Design
        </h1>
        <p className="text-sm text-brand-900/50 mb-6">
          Upload your artwork to Supabase Storage first, then fill in the details below.
          The design will be created as a draft — you can adjust positions and publish from the config page.
        </p>

        <NewDesignForm swatches={swatches} />
      </main>
    </div>
  );
}
