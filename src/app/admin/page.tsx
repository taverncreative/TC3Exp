import Link from 'next/link';

export default function AdminIndexPage() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50 bg-neutral-900 text-white">
        <div className="max-w-2xl mx-auto px-4 h-12 flex items-center">
          <span className="text-xs font-mono text-neutral-400">ADMIN</span>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-8 space-y-3">
        <Link
          href="/admin/designs"
          className="block rounded-lg border border-neutral-200 bg-white px-5 py-4 hover:border-neutral-300 transition-colors"
        >
          <h2 className="text-sm font-medium text-neutral-800">Designs</h2>
          <p className="text-xs text-neutral-400 mt-0.5">
            Create, configure, and publish invitation designs
          </p>
        </Link>

        <Link
          href="/admin/orders"
          className="block rounded-lg border border-neutral-200 bg-white px-5 py-4 hover:border-neutral-300 transition-colors"
        >
          <h2 className="text-sm font-medium text-neutral-800">Orders</h2>
          <p className="text-xs text-neutral-400 mt-0.5">
            View orders, approval status, and print readiness
          </p>
        </Link>

        <Link
          href="/admin/fonts"
          className="block rounded-lg border border-neutral-200 bg-white px-5 py-4 hover:border-neutral-300 transition-colors"
        >
          <h2 className="text-sm font-medium text-neutral-800">Fonts</h2>
          <p className="text-xs text-neutral-400 mt-0.5">
            Upload and manage custom font files
          </p>
        </Link>
      </main>
    </div>
  );
}
