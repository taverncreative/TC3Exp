import Link from 'next/link';
import { loadSwatchesForEdit } from '@/lib/data/load-swatches';
import { NewDesignForm } from './new-design-form';

export default async function NewDesignPage() {
  const swatches = await loadSwatchesForEdit();

  return (
    <div className="bg-neutral-50">
      <main className="max-w-2xl mx-auto px-6 py-6">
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
