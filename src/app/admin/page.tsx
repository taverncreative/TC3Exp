import Link from 'next/link';

export default function AdminIndexPage() {
  return (
    <main className="max-w-3xl mx-auto px-6 py-8">
      <h1 className="text-lg font-semibold text-neutral-800 mb-1">Dashboard</h1>
      <p className="text-xs text-neutral-400 mb-8">
        Manage your wedding stationery workflow.
      </p>

      {/* Workflow steps */}
      <div className="space-y-6">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-neutral-400 mb-2">1. Setup</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Link
              href="/admin/pricing-templates"
              className="block rounded-lg border border-neutral-200 bg-white px-5 py-4 hover:border-neutral-300 transition-colors"
            >
              <h2 className="text-sm font-medium text-neutral-800">Pricing Templates</h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Create tier pricing tables for your products
              </p>
            </Link>

            <Link
              href="/admin/design-templates"
              className="block rounded-lg border border-neutral-200 bg-white px-5 py-4 hover:border-neutral-300 transition-colors"
            >
              <h2 className="text-sm font-medium text-neutral-800">Design Templates</h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Bundle product, layout, and pricing into reusable templates
              </p>
            </Link>

            <Link
              href="/admin/artboard-creator"
              className="block rounded-lg border border-neutral-200 bg-white px-5 py-4 hover:border-neutral-300 transition-colors"
            >
              <h2 className="text-sm font-medium text-neutral-800">Artboard Creator</h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Build custom layouts with dynamic fold lines and fields
              </p>
            </Link>
          </div>
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-neutral-400 mb-2">2. Production</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Link
              href="/admin/design-intake"
              className="block rounded-lg border border-neutral-200 bg-white px-5 py-4 hover:border-neutral-300 transition-colors"
            >
              <h2 className="text-sm font-medium text-neutral-800">Design Intake</h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Upload artwork and assign to design templates
              </p>
            </Link>

            <Link
              href="/admin/designs"
              className="block rounded-lg border border-neutral-200 bg-white px-5 py-4 hover:border-neutral-300 transition-colors"
            >
              <h2 className="text-sm font-medium text-neutral-800">Products</h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Configure, preview, and publish designs
              </p>
            </Link>
          </div>
        </div>

        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-neutral-400 mb-2">3. Operations</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Link
              href="/admin/orders"
              className="block rounded-lg border border-neutral-200 bg-white px-5 py-4 hover:border-neutral-300 transition-colors"
            >
              <h2 className="text-sm font-medium text-neutral-800">Orders</h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Approval and print readiness
              </p>
            </Link>

            <Link
              href="/admin/concertinas"
              className="block rounded-lg border border-neutral-200 bg-white px-5 py-4 hover:border-neutral-300 transition-colors"
            >
              <h2 className="text-sm font-medium text-neutral-800">Concertinas</h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Multi-panel invitation designs
              </p>
            </Link>

            <Link
              href="/admin/gatefolds"
              className="block rounded-lg border border-neutral-200 bg-white px-5 py-4 hover:border-neutral-300 transition-colors"
            >
              <h2 className="text-sm font-medium text-neutral-800">Gatefolds</h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Gatefold invitation designs
              </p>
            </Link>

            <Link
              href="/admin/fonts"
              className="block rounded-lg border border-neutral-200 bg-white px-5 py-4 hover:border-neutral-300 transition-colors"
            >
              <h2 className="text-sm font-medium text-neutral-800">Fonts</h2>
              <p className="text-xs text-neutral-400 mt-0.5">
                Custom font files
              </p>
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
