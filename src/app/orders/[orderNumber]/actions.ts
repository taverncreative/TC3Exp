'use server';

import { cookies } from 'next/headers';
import { createServiceClient } from '@/lib/supabase/server';
import { verifyOrderAccessCookie, COOKIE_NAME } from '@/lib/auth/order-access';
import { isOrderLocked } from '@/lib/utils/cutoff';
import { buildAndSaveApprovalSnapshot } from '@/lib/engine/build-approval-snapshot';
import type { CustomerFieldValues } from '@/lib/types/schema';

export interface ApproveResult {
  success: boolean;
  error?: string;
}

/**
 * Approves an order item for print and creates a personalisation snapshot.
 *
 * Idempotent: if the item is already approved, returns success without
 * modifying the row or snapshot.
 *
 * Used for re-approval after edits. Initial approval happens at checkout.
 */
export async function approveOrderItem(
  orderNumber: string,
  orderItemId: string
): Promise<ApproveResult> {
  // Verify cookie
  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(COOKIE_NAME)?.value;
  const access = verifyOrderAccessCookie(cookieValue, orderNumber);

  if (!access.valid) {
    return { success: false, error: 'Access denied. Please look up your order again.' };
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service not available.' };
  }

  // Verify the order item belongs to this order and check cutoff
  const { data: order } = await supabase
    .from('orders')
    .select('id, print_cutoff_at')
    .eq('order_number', orderNumber)
    .eq('guest_email', access.email)
    .single();

  if (!order) {
    return { success: false, error: 'Order not found.' };
  }

  if (isOrderLocked(order.print_cutoff_at)) {
    return { success: false, error: 'The editing period for this order has closed. Approval is no longer available.' };
  }

  const { data: item } = await supabase
    .from('order_items')
    .select('id, approval_status, dpi_id, quantity, unit_price_pence, line_total_pence, accent_swatch_id, personalisation_data')
    .eq('id', orderItemId)
    .eq('order_id', order.id)
    .single();

  if (!item) {
    return { success: false, error: 'Order item not found.' };
  }

  // Idempotent: already approved is a no-op success
  if (item.approval_status === 'approved') {
    return { success: true };
  }

  // Update approval status
  const { error: updateError } = await supabase
    .from('order_items')
    .update({
      approval_status: 'approved',
      approved_at: new Date().toISOString(),
    })
    .eq('id', orderItemId);

  if (updateError) {
    return { success: false, error: `Approval failed: ${updateError.message}` };
  }

  // Build and save snapshot
  const snapshotResult = await buildAndSaveApprovalSnapshot({
    orderItemId: item.id,
    dpiId: item.dpi_id,
    accentSwatchId: item.accent_swatch_id,
    personalisationData: item.personalisation_data as CustomerFieldValues,
    quantity: item.quantity,
    unitPricePence: item.unit_price_pence,
    lineTotalPence: item.line_total_pence,
  });

  if (!snapshotResult.success) {
    return { success: false, error: snapshotResult.error };
  }

  return { success: true };
}
