import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { verifyOrderAccessCookie, COOKIE_NAME } from '@/lib/auth/order-access';
import { isOrderLocked, formatCutoff } from '@/lib/utils/cutoff';
import { loadGuestOrder, type GuestOrderItem } from '@/lib/data/load-guest-order';
import { ApproveButton } from './approve-button';

export default async function OrderDetailsPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;

  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(COOKIE_NAME)?.value;
  const access = verifyOrderAccessCookie(cookieValue, orderNumber);

  if (!access.valid) {
    redirect(`/orders/lookup?order=${encodeURIComponent(orderNumber)}`);
  }

  const order = await loadGuestOrder(orderNumber, access.email);

  if (!order) {
    redirect('/orders/lookup');
  }

  const locked = isOrderLocked(order.printCutoffAt);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50 bg-brand-50/95 backdrop-blur-sm border-b border-brand-200/40">
        <div className="max-w-2xl mx-auto px-4 h-12 flex items-center justify-between">
          <Link href="/" className="text-sm font-medium text-brand-900/70">TC3</Link>
          <span className="text-sm text-brand-900/50">Your Order</span>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-xl font-medium tracking-tight">
            {order.orderNumber}
          </h1>
          <p className="text-sm text-brand-900/50 mt-0.5">
            Placed {new Date(order.createdAt).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </p>
        </div>

        {/* Cutoff banner — prominent */}
        <CutoffBanner printCutoffAt={order.printCutoffAt} />

        {/* Items */}
        {order.items.map((item) => (
          <OrderItemCard
            key={item.id}
            item={item}
            orderNumber={order.orderNumber}
            locked={locked}
          />
        ))}

        {/* Total */}
        <div className="flex justify-between text-sm font-medium px-4">
          <span>Total</span>
          <span>{formatPence(order.totalPence)}</span>
        </div>

        {/* Contact */}
        <section className="rounded-lg border border-brand-200/60 bg-white p-4 space-y-2">
          <h2 className="text-sm font-semibold text-brand-900/70">Contact</h2>
          <p className="text-sm text-brand-900/70">{order.guestName}</p>
          <p className="text-sm text-brand-900/50">{order.guestEmail}</p>
        </section>

        {/* Shipping */}
        <section className="rounded-lg border border-brand-200/60 bg-white p-4 space-y-1">
          <h2 className="text-sm font-semibold text-brand-900/70 mb-2">Shipping Address</h2>
          {order.shippingName && (
            <p className="text-sm text-brand-900/70">{order.shippingName}</p>
          )}
          {order.shippingAddressLine1 && (
            <p className="text-sm text-brand-900/50">{order.shippingAddressLine1}</p>
          )}
          {order.shippingAddressLine2 && (
            <p className="text-sm text-brand-900/50">{order.shippingAddressLine2}</p>
          )}
          {(order.shippingCity || order.shippingPostcode) && (
            <p className="text-sm text-brand-900/50">
              {[order.shippingCity, order.shippingPostcode].filter(Boolean).join(', ')}
            </p>
          )}
        </section>

        <p className="text-xs text-brand-900/30 text-center">
          Questions about your order? Contact us with your order number.
        </p>
      </main>
    </div>
  );
}

// =============================================================================
// ORDER ITEM CARD
// =============================================================================

function OrderItemCard({
  item,
  orderNumber,
  locked,
}: {
  item: GuestOrderItem;
  orderNumber: string;
  locked: boolean;
}) {
  const pd = item.personalisationData as Record<string, unknown>;
  const isApproved = item.approvalStatus === 'approved';
  const needsApproval = item.approvalStatus === 'resubmitted' || item.approvalStatus === 'pending';

  return (
    <section className="rounded-lg border border-brand-200/60 bg-white overflow-hidden">
      {/* Item header */}
      <div className="px-4 py-3 border-b border-brand-200/40 flex justify-between items-center">
        <div>
          <h2 className="text-sm font-semibold text-brand-900/70">{item.dpiName}</h2>
          <p className="text-xs text-brand-900/40 mt-0.5">
            Qty: {item.quantity} at {formatPence(item.unitPricePence)} each — {formatPence(item.lineTotalPence)}
          </p>
        </div>
        {/* Status badge */}
        {isApproved && (
          <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-green-50 text-green-700">
            Approved
          </span>
        )}
        {needsApproval && !locked && (
          <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700">
            Needs Approval
          </span>
        )}
      </div>

      {/* Personalisation summary */}
      <div className="px-4 py-3 space-y-2 border-b border-brand-200/40">
        <h3 className="text-xs font-medium text-brand-900/50 uppercase tracking-wider">
          Your Personalisation
        </h3>
        <div className="space-y-1.5">
          {formatPersonalisation(pd).map(({ label, value }) => (
            <div key={label} className="flex items-start gap-2 text-sm">
              <span className="text-brand-900/40 shrink-0 w-20 text-right text-xs pt-0.5">
                {label}
              </span>
              <span className="text-brand-900/70">{value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="px-4 py-3 space-y-2">
        {locked ? (
          isApproved ? (
            <p className="text-sm text-brand-900/50">
              Approved on {item.approvedAt ? new Date(item.approvedAt).toLocaleDateString('en-GB', {
                day: 'numeric', month: 'long', year: 'numeric',
              }) : 'N/A'}. Your design is ready for print.
            </p>
          ) : (
            <div className="text-sm text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
              This item was not approved before the cutoff. Please contact us with your order number.
            </div>
          )
        ) : (
          <>
            {/* Edit link — always available before cutoff (edit resets approval) */}
            <Link
              href={`/orders/${orderNumber}/edit/${item.id}`}
              className="block w-full py-2.5 rounded-lg text-sm font-medium text-center border border-brand-200 text-brand-900/70 hover:border-brand-900/30 hover:text-brand-900 transition-colors"
            >
              Edit Personalisation
            </Link>

            {/* Approve button — only if item needs (re-)approval */}
            {needsApproval && (
              <ApproveButton
                orderNumber={orderNumber}
                orderItemId={item.id}
                approvalStatus={item.approvalStatus}
                approvedAt={item.approvedAt}
              />
            )}

            {/* Approved confirmation — shown when approved and not locked */}
            {isApproved && (
              <p className="text-sm text-green-700 text-center">
                Approved and ready for print. You can still edit until the deadline.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

// =============================================================================
// CUTOFF BANNER
// =============================================================================

function CutoffBanner({ printCutoffAt }: { printCutoffAt: string | null }) {
  if (!printCutoffAt) return null;

  const locked = isOrderLocked(printCutoffAt);
  const formattedCutoff = formatCutoff(printCutoffAt);

  if (locked) {
    return (
      <div className="rounded-lg bg-brand-200/30 px-4 py-3 text-sm text-brand-900/60">
        Editing period closed on {formattedCutoff}
      </div>
    );
  }

  return (
    <div className="rounded-lg bg-green-50 px-4 py-3">
      <p className="text-sm font-medium text-green-800">
        Edit until {formattedCutoff}
      </p>
      <p className="text-xs text-green-700/70 mt-0.5">
        You can make changes to your design until this deadline
      </p>
    </div>
  );
}

// =============================================================================
// HELPERS
// =============================================================================

function formatPersonalisation(
  data: Record<string, unknown>
): { label: string; value: string }[] {
  const result: { label: string; value: string }[] = [];

  for (const [key, val] of Object.entries(data)) {
    if (val == null || val === '') continue;

    const label = formatFieldLabel(key);

    if (typeof val === 'object' && val !== null && 'name1' in val) {
      const pv = val as { name1: string; name2: string; connector: string };
      result.push({ label, value: `${pv.name1} ${pv.connector} ${pv.name2}` });
    } else if (key === 'event_date') {
      result.push({ label, value: formatDate(String(val)) });
    } else if (key === 'event_time') {
      result.push({ label, value: formatTime(String(val)) });
    } else {
      result.push({ label, value: String(val) });
    }
  }

  return result;
}

function formatFieldLabel(key: string): string {
  const labels: Record<string, string> = {
    couple_names: 'Names',
    event_date: 'Date',
    event_time: 'Time',
    venue_name: 'Venue',
    venue_address: 'Address',
    rsvp_text: 'RSVP',
  };
  return labels[key] ?? key.replace(/_/g, ' ');
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso + 'T00:00:00');
    return d.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function formatTime(time: string): string {
  try {
    const [h, m] = time.split(':').map(Number);
    const ampm = h >= 12 ? 'pm' : 'am';
    const h12 = h % 12 || 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  } catch {
    return time;
  }
}

function formatPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}
