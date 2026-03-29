import Link from 'next/link';
import { createServiceClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function ConcertinaListPage() {
  let designs: { slug: string; name: string; status: string }[] = [];

  try {
    const supabase = createServiceClient();
    const { data } = await supabase
      .from('design_product_instances')
      .select('slug, name, status, product_types!inner(slug)')
      .eq('product_types.slug', 'concertina-invitation')
      .order('name');

    designs = (data ?? []).map((d: Record<string, unknown>) => ({
      slug: d.slug as string,
      name: d.name as string,
      status: d.status as string,
    }));
  } catch {
    // Service client may not be configured in dev
  }

  return (
    <main className="max-w-3xl mx-auto px-4 py-8">
      <h1 className="text-lg font-semibold text-neutral-800 mb-6">Concertina Designs</h1>

      {designs.length === 0 ? (
        <p className="text-sm text-neutral-400">No concertina designs found. Create one via seed data or database.</p>
      ) : (
        <div className="space-y-2">
          {designs.map((d) => (
            <Link
              key={d.slug}
              href={`/admin/concertinas/${d.slug}`}
              className="flex items-center justify-between p-3 rounded-lg border border-neutral-100 hover:border-neutral-300 transition-colors"
            >
              <span className="text-sm font-medium text-neutral-700">{d.name}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                d.status === 'published'
                  ? 'bg-green-100 text-green-700'
                  : 'bg-neutral-100 text-neutral-500'
              }`}>
                {d.status === 'published' ? 'Published' : 'Draft'}
              </span>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
