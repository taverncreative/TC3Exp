import Link from 'next/link';

export default function OrdersPage() {
  return (
    <div className="min-h-screen">
      <main className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="text-xl font-medium tracking-tight mb-6">Your Orders</h1>

        <div className="rounded-lg border border-brand-200/60 bg-white p-8 text-center">
          <p className="text-sm text-brand-900/50 mb-2">No orders yet</p>
          <p className="text-xs text-brand-900/30 mb-4">Your orders will appear here once you place your first order.</p>
          <Link
            href="/invitations"
            className="inline-block px-4 py-2 bg-brand-900 text-white rounded-lg text-xs font-medium hover:opacity-90 transition-opacity"
          >
            Browse Invitations
          </Link>
        </div>
      </main>
    </div>
  );
}
