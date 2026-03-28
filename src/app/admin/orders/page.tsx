import Link from 'next/link';
import { loadOrdersList, type OrderListItem } from '@/lib/data/load-orders-list';
import { isOrderLocked, formatCutoff } from '@/lib/utils/cutoff';

export default async function AdminOrdersPage() {
  const orders = await loadOrdersList();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50 bg-brand-50/95 backdrop-blur-sm border-b border-brand-200/40">
        <div className="max-w-5xl mx-auto px-4 h-12 flex items-center justify-between">
          <Link href="/" className="text-sm font-medium text-brand-900/70">TC3</Link>
          <span className="text-sm font-medium text-brand-900/50">Orders</span>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6">
        <h1 className="text-xl font-medium tracking-tight mb-6">Orders</h1>

        {orders.length === 0 ? (
          <p className="text-sm text-brand-900/50">No orders yet.</p>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-brand-200/60 text-left text-xs font-medium text-brand-900/50 uppercase tracking-wider">
                    <th className="pb-2 pr-3">Order</th>
                    <th className="pb-2 pr-3">Customer</th>
                    <th className="pb-2 pr-3">Total</th>
                    <th className="pb-2 pr-3">Items</th>
                    <th className="pb-2 pr-3">Approval</th>
                    <th className="pb-2 pr-3">PDFs</th>
                    <th className="pb-2 pr-3">Cutoff</th>
                    <th className="pb-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-200/40">
                  {orders.map((order) => (
                    <OrderRow key={order.id} order={order} />
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden space-y-3">
              {orders.map((order) => (
                <OrderCard key={order.id} order={order} />
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

// =============================================================================
// DESKTOP ROW
// =============================================================================

function OrderRow({ order }: { order: OrderListItem }) {
  const locked = isOrderLocked(order.printCutoffAt);
  const allApproved = order.itemCount > 0 && order.itemsApproved === order.itemCount;
  const allPdfs = order.itemCount > 0 && order.itemsWithPdf === order.itemCount;

  return (
    <tr className="hover:bg-brand-100/30 transition-colors">
      <td className="py-2.5 pr-3">
        <Link
          href={`/admin/orders/${order.orderNumber}`}
          className="font-medium text-brand-900 hover:underline"
        >
          {order.orderNumber}
        </Link>
        <div className="text-xs text-brand-900/40 mt-0.5">
          {new Date(order.createdAt).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </div>
      </td>
      <td className="py-2.5 pr-3">
        <div className="text-brand-900/70">{order.guestName}</div>
        <div className="text-xs text-brand-900/40">{order.guestEmail}</div>
      </td>
      <td className="py-2.5 pr-3 font-medium">
        {formatPence(order.totalPence)}
      </td>
      <td className="py-2.5 pr-3 text-brand-900/60">
        {order.itemCount}
      </td>
      <td className="py-2.5 pr-3">
        <ApprovalBadge
          approved={order.itemsApproved}
          total={order.itemCount}
          allApproved={allApproved}
        />
      </td>
      <td className="py-2.5 pr-3">
        <PdfBadge
          ready={order.itemsWithPdf}
          total={order.itemCount}
          allReady={allPdfs}
        />
      </td>
      <td className="py-2.5 pr-3">
        <CutoffCell cutoffAt={order.printCutoffAt} locked={locked} />
      </td>
      <td className="py-2.5">
        <ReadinessBadge allApproved={allApproved} allPdfs={allPdfs} locked={locked} />
      </td>
    </tr>
  );
}

// =============================================================================
// MOBILE CARD
// =============================================================================

function OrderCard({ order }: { order: OrderListItem }) {
  const locked = isOrderLocked(order.printCutoffAt);
  const allApproved = order.itemCount > 0 && order.itemsApproved === order.itemCount;
  const allPdfs = order.itemCount > 0 && order.itemsWithPdf === order.itemCount;

  return (
    <Link
      href={`/admin/orders/${order.orderNumber}`}
      className="block rounded-lg border border-brand-200/60 bg-white p-4 hover:border-brand-900/20 transition-colors"
    >
      <div className="flex items-start justify-between mb-2">
        <div>
          <span className="text-sm font-medium text-brand-900">{order.orderNumber}</span>
          <div className="text-xs text-brand-900/40 mt-0.5">
            {new Date(order.createdAt).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </div>
        </div>
        <ReadinessBadge allApproved={allApproved} allPdfs={allPdfs} locked={locked} />
      </div>

      <div className="text-sm text-brand-900/70">{order.guestName}</div>
      <div className="text-xs text-brand-900/40 mb-3">{order.guestEmail}</div>

      <div className="flex items-center gap-4 text-xs text-brand-900/50">
        <span className="font-medium text-brand-900">{formatPence(order.totalPence)}</span>
        <span>{order.itemCount} item{order.itemCount !== 1 ? 's' : ''}</span>
        <ApprovalBadge approved={order.itemsApproved} total={order.itemCount} allApproved={allApproved} />
        <PdfBadge ready={order.itemsWithPdf} total={order.itemCount} allReady={allPdfs} />
      </div>

      {order.printCutoffAt && (
        <div className="mt-2">
          <CutoffCell cutoffAt={order.printCutoffAt} locked={locked} />
        </div>
      )}
    </Link>
  );
}

// =============================================================================
// SHARED UI COMPONENTS
// =============================================================================

function ApprovalBadge({
  approved,
  total,
  allApproved,
}: {
  approved: number;
  total: number;
  allApproved: boolean;
}) {
  if (total === 0) return <span className="text-xs text-brand-900/30">—</span>;

  return (
    <span
      className={`text-xs font-medium ${
        allApproved ? 'text-green-700' : 'text-amber-600'
      }`}
    >
      {approved}/{total} approved
    </span>
  );
}

function PdfBadge({
  ready,
  total,
  allReady,
}: {
  ready: number;
  total: number;
  allReady: boolean;
}) {
  if (total === 0) return <span className="text-xs text-brand-900/30">—</span>;

  return (
    <span
      className={`text-xs font-medium ${
        allReady ? 'text-green-700' : 'text-brand-900/40'
      }`}
    >
      {ready}/{total} PDF{total !== 1 ? 's' : ''}
    </span>
  );
}

function CutoffCell({
  cutoffAt,
  locked,
}: {
  cutoffAt: string | null;
  locked: boolean;
}) {
  if (!cutoffAt) return <span className="text-xs text-brand-900/30">—</span>;

  return (
    <span className={`text-xs ${locked ? 'text-brand-900/40' : 'text-green-700'}`}>
      {locked ? 'Locked' : formatCutoff(cutoffAt)}
    </span>
  );
}

function ReadinessBadge({
  allApproved,
  allPdfs,
  locked,
}: {
  allApproved: boolean;
  allPdfs: boolean;
  locked: boolean;
}) {
  if (allApproved && allPdfs) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
        Ready
      </span>
    );
  }

  if (locked && !allApproved) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
        Attention
      </span>
    );
  }

  if (allApproved && !allPdfs) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
        Needs PDF
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-brand-200/50 text-brand-900/50">
      Pending
    </span>
  );
}

// =============================================================================
// HELPERS
// =============================================================================

function formatPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}
