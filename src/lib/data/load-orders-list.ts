/**
 * Loads all orders with item-level summary for the internal orders list.
 * Uses service role key — no RLS, no auth check (internal admin page).
 */

import { createServiceClient } from '../supabase/server';

export interface OrderListItem {
  id: string;
  orderNumber: string;
  guestName: string;
  guestEmail: string;
  status: string;
  totalPence: number;
  currency: string;
  printCutoffAt: string | null;
  createdAt: string;
  itemCount: number;
  itemsApproved: number;
  itemsWithPdf: number;
}

export async function loadOrdersList(): Promise<OrderListItem[]> {
  const supabase = createServiceClient();

  // Load all orders, most recent first
  const { data: orders, error: ordersErr } = await supabase
    .from('orders')
    .select('id, order_number, guest_name, guest_email, status, total_pence, currency, print_cutoff_at, created_at')
    .order('created_at', { ascending: false });

  if (ordersErr || !orders || orders.length === 0) return [];

  // Load all order items for these orders in one query
  const orderIds = orders.map((o: { id: string }) => o.id);
  const { data: items } = await supabase
    .from('order_items')
    .select('order_id, approval_status, pdf_url')
    .in('order_id', orderIds);

  // Aggregate per order
  const itemSummary = new Map<string, { count: number; approved: number; withPdf: number }>();
  for (const item of items ?? []) {
    const oi = item as { order_id: string; approval_status: string; pdf_url: string | null };
    const existing = itemSummary.get(oi.order_id) ?? { count: 0, approved: 0, withPdf: 0 };
    existing.count++;
    if (oi.approval_status === 'approved') existing.approved++;
    if (oi.pdf_url) existing.withPdf++;
    itemSummary.set(oi.order_id, existing);
  }

  return orders.map((o: { id: string; order_number: string; guest_name: string | null; guest_email: string | null; status: string; total_pence: number; currency: string; print_cutoff_at: string | null; created_at: string }) => {
    const summary = itemSummary.get(o.id) ?? { count: 0, approved: 0, withPdf: 0 };
    return {
      id: o.id,
      orderNumber: o.order_number,
      guestName: o.guest_name ?? '',
      guestEmail: o.guest_email ?? '',
      status: o.status,
      totalPence: Number(o.total_pence),
      currency: o.currency,
      printCutoffAt: o.print_cutoff_at,
      createdAt: o.created_at,
      itemCount: summary.count,
      itemsApproved: summary.approved,
      itemsWithPdf: summary.withPdf,
    };
  });
}
