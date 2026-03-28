import Link from 'next/link';
import { createServiceClient } from '@/lib/supabase/server';
import { notFound } from 'next/navigation';
import { GeneratePDFButton } from './generate-pdf-button';

export default async function AdminOrderPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    notFound();
  }

  const { data: order } = await supabase
    .from('orders')
    .select('*')
    .eq('order_number', orderNumber)
    .single();

  if (!order) notFound();

  const { data: items } = await supabase
    .from('order_items')
    .select('id, dpi_id, quantity, unit_price_pence, line_total_pence, approval_status, approved_at, pdf_url, pdf_generated_at')
    .eq('order_id', order.id);

  // Get DPI names
  const dpiIds = [...new Set((items ?? []).map((i: { dpi_id: string }) => i.dpi_id))];
  const { data: dpis } = await supabase
    .from('design_product_instances')
    .select('id, name')
    .in('id', dpiIds);
  const dpiNameMap = new Map((dpis ?? []).map((d: { id: string; name: string }) => [d.id, d.name]));

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="sticky top-0 z-50 bg-neutral-900 text-white">
        <div className="max-w-4xl mx-auto px-4 h-12 flex items-center gap-3">
          <span className="text-xs font-mono text-neutral-400">ADMIN</span>
          <span className="text-sm font-medium">Order {orderNumber}</span>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        {/* Order info */}
        <div className="bg-white rounded-lg border border-neutral-200 p-4 space-y-2">
          <div className="flex justify-between items-center">
            <h1 className="text-lg font-medium">{order.order_number}</h1>
            <span className="text-xs font-mono px-2 py-1 bg-neutral-100 rounded">
              {order.status}
            </span>
          </div>
          <p className="text-sm text-neutral-500">
            {order.guest_name} — {order.guest_email}
          </p>
        </div>

        {/* Items */}
        {(items ?? []).map((item: { id: string; dpi_id: string; quantity: number; unit_price_pence: number; line_total_pence: number; approval_status: string; approved_at: string | null; pdf_url: string | null; pdf_generated_at: string | null }) => (
          <div key={item.id} className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="text-sm font-semibold">
                  {dpiNameMap.get(item.dpi_id) ?? 'Unknown'}
                </h2>
                <p className="text-xs text-neutral-500">
                  Qty: {item.quantity} — £{(item.line_total_pence / 100).toFixed(2)}
                </p>
              </div>
              <span className={`text-xs px-2 py-1 rounded ${
                item.approval_status === 'approved'
                  ? 'bg-green-50 text-green-700'
                  : 'bg-amber-50 text-amber-700'
              }`}>
                {item.approval_status}
              </span>
            </div>

            {/* PDF status */}
            {item.pdf_url ? (
              <div className="flex items-center gap-3">
                <Link
                  href={item.pdf_url}
                  target="_blank"
                  className="text-sm text-blue-600 hover:text-blue-800 underline"
                >
                  Download PDF
                </Link>
                <span className="text-xs text-neutral-400">
                  Generated {item.pdf_generated_at
                    ? new Date(item.pdf_generated_at).toLocaleString('en-GB')
                    : ''}
                </span>
              </div>
            ) : item.approval_status === 'approved' ? (
              <GeneratePDFButton
                orderItemId={item.id}
                orderNumber={orderNumber}
              />
            ) : (
              <p className="text-xs text-neutral-400">
                Awaiting customer approval before PDF can be generated.
              </p>
            )}
          </div>
        ))}
      </main>
    </div>
  );
}
