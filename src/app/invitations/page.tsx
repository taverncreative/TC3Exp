import Link from 'next/link';
import { loadGalleryDesigns } from '@/lib/data/load-gallery';

/** Always fetch fresh data — admin changes must reflect immediately. */
export const dynamic = 'force-dynamic';

export default async function InvitationsPage() {
  const designs = await loadGalleryDesigns();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50 bg-brand-50/95 backdrop-blur-sm border-b border-brand-200/40">
        <div className="max-w-5xl mx-auto px-4 h-12 flex items-center justify-between">
          <Link href="/" className="text-sm font-medium text-brand-900/70">
            TC3
          </Link>
          <Link
            href="/cart"
            className="text-sm font-medium text-brand-900/70 hover:text-brand-900 transition-colors"
          >
            Cart
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-medium tracking-tight">
            Wedding Invitations
          </h1>
          <p className="text-sm text-brand-900/50 mt-2">
            Choose a design and personalise it with your details
          </p>
        </div>

        {designs.length === 0 ? (
          <p className="text-sm text-brand-900/50 text-center py-12">
            No designs available yet.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {designs.map((design) => (
              <Link
                key={design.slug}
                href={`/products/${design.slug}`}
                className="group block"
              >
                {/* Thumbnail */}
                <div className="aspect-[127/177.8] rounded-lg overflow-hidden bg-brand-100 mb-3">
                  {design.thumbnailUrl ? (
                    <img
                      src={design.thumbnailUrl}
                      alt={design.name}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-brand-900/20 text-xs">
                      No preview
                    </div>
                  )}
                </div>

                {/* Info */}
                <h2 className="text-sm font-medium text-brand-900 group-hover:text-brand-900/70 transition-colors">
                  {design.name.replace(/ Invitation$/, '')}
                </h2>
                {design.startingPricePence !== null && (
                  <p className="text-xs text-brand-900/40 mt-0.5">
                    From {formatPence(design.startingPricePence)} each
                  </p>
                )}
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function formatPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}
