/**
 * Loads a guest order by order number + email.
 * Uses service role key — access control is handled by the caller.
 */

import { createServiceClient } from '../supabase/server';

export interface GuestOrderData {
  orderNumber: string;
  status: string;
  guestName: string;
  guestEmail: string;
  totalPence: number;
  currency: string;
  shippingName: string | null;
  shippingAddressLine1: string | null;
  shippingAddressLine2: string | null;
  shippingCity: string | null;
  shippingPostcode: string | null;
  printCutoffAt: string | null;
  createdAt: string;
  items: GuestOrderItem[];
}

export interface GuestOrderItem {
  id: string;
  dpiId: string;
  dpiSlug: string;
  dpiName: string;
  quantity: number;
  unitPricePence: number;
  lineTotalPence: number;
  accentSwatchId: string | null;
  approvalStatus: string;
  approvedAt: string | null;
  personalisationData: Record<string, unknown>;
}

export async function loadGuestOrder(
  orderNumber: string,
  email: string
): Promise<GuestOrderData | null> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return null;
  }

  // Load order matching both order_number and guest_email
  const { data: order, error: orderError } = await supabase
    .from('orders')
    .select('*')
    .eq('order_number', orderNumber)
    .eq('guest_email', email.toLowerCase().trim())
    .single();

  if (orderError || !order) return null;

  // Load order items
  const { data: items } = await supabase
    .from('order_items')
    .select('id, quantity, unit_price_pence, line_total_pence, personalisation_data, dpi_id, accent_swatch_id, approval_status, approved_at')
    .eq('order_id', order.id);

  // Look up DPI names and slugs
  const dpiIds = [...new Set((items ?? []).map((i: { dpi_id: string }) => i.dpi_id))];
  const { data: dpis } = await supabase
    .from('design_product_instances')
    .select('id, name, slug')
    .in('id', dpiIds);

  const dpiMap = new Map((dpis ?? []).map((d: { id: string; name: string; slug: string }) => [d.id, d]));

  return {
    orderNumber: order.order_number,
    status: order.status,
    guestName: order.guest_name ?? '',
    guestEmail: order.guest_email ?? '',
    totalPence: order.total_pence,
    currency: order.currency,
    shippingName: order.shipping_name,
    shippingAddressLine1: order.shipping_address_line1,
    shippingAddressLine2: order.shipping_address_line2,
    shippingCity: order.shipping_city,
    shippingPostcode: order.shipping_postcode,
    printCutoffAt: order.print_cutoff_at ?? null,
    createdAt: order.created_at,
    items: (items ?? []).map((item: { id: string; dpi_id: string; accent_swatch_id: string | null; quantity: number; unit_price_pence: number; line_total_pence: number; personalisation_data: Record<string, unknown>; approval_status: string; approved_at: string | null }) => {
      const dpi = dpiMap.get(item.dpi_id);
      return {
        id: item.id,
        dpiId: item.dpi_id,
        dpiSlug: dpi?.slug ?? '',
        dpiName: dpi?.name ?? 'Unknown Design',
        quantity: item.quantity,
        unitPricePence: item.unit_price_pence,
        lineTotalPence: item.line_total_pence,
        accentSwatchId: item.accent_swatch_id,
        approvalStatus: item.approval_status,
        approvedAt: item.approved_at,
        personalisationData: item.personalisation_data,
      };
    }),
  };
}
