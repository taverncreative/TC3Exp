'use server';

import { cookies } from 'next/headers';
import { createServiceClient } from '@/lib/supabase/server';
import { verifyOrderAccessCookie, COOKIE_NAME } from '@/lib/auth/order-access';
import { isOrderLocked } from '@/lib/utils/cutoff';
import { buildAndSaveApprovalSnapshot } from '@/lib/engine/build-approval-snapshot';
import type { CustomerFieldValues } from '@/lib/types/schema';

export interface SaveEditResult {
  success: boolean;
  changed: boolean;
  error?: string;
}

/**
 * Saves revised personalisation data for an order item.
 *
 * Change-aware: only resets approval and deletes snapshot/PDF
 * if the submitted data actually differs from what's already stored.
 */
export async function savePersonalisationEdit(
  orderNumber: string,
  orderItemId: string,
  revisedValues: CustomerFieldValues,
  revisedAccentSwatchId: string | null,
): Promise<SaveEditResult> {
  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(COOKIE_NAME)?.value;
  const access = verifyOrderAccessCookie(cookieValue, orderNumber);

  if (!access.valid) {
    return { success: false, changed: false, error: 'Access denied. Please look up your order again.' };
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, changed: false, error: 'Service not available.' };
  }

  const { data: order } = await supabase
    .from('orders')
    .select('id, print_cutoff_at')
    .eq('order_number', orderNumber)
    .eq('guest_email', access.email)
    .single();

  if (!order) {
    return { success: false, changed: false, error: 'Order not found.' };
  }

  if (isOrderLocked(order.print_cutoff_at)) {
    return { success: false, changed: false, error: 'The editing period for this order has closed.' };
  }

  const { data: item } = await supabase
    .from('order_items')
    .select('id, personalisation_data, accent_swatch_id, approval_status')
    .eq('id', orderItemId)
    .eq('order_id', order.id)
    .single();

  if (!item) {
    return { success: false, changed: false, error: 'Order item not found.' };
  }

  const currentData = item.personalisation_data as CustomerFieldValues;
  const currentSwatch = item.accent_swatch_id as string | null;

  const dataChanged = !deepEqual(currentData, revisedValues);
  const swatchChanged = currentSwatch !== revisedAccentSwatchId;
  const hasChanges = dataChanged || swatchChanged;

  if (!hasChanges) {
    return { success: true, changed: false };
  }

  const updatePayload: Record<string, unknown> = {
    personalisation_data: revisedValues,
  };

  if (swatchChanged) {
    updatePayload.accent_swatch_id = revisedAccentSwatchId;
  }

  if (item.approval_status !== 'pending') {
    updatePayload.approval_status = 'resubmitted';
    updatePayload.approved_at = null;
    updatePayload.pdf_url = null;
    updatePayload.pdf_generated_at = null;
  }

  const { error: updateError } = await supabase
    .from('order_items')
    .update(updatePayload)
    .eq('id', orderItemId);

  if (updateError) {
    return { success: false, changed: false, error: `Save failed: ${updateError.message}` };
  }

  if (item.approval_status === 'approved') {
    await supabase
      .from('personalisation_snapshots')
      .delete()
      .eq('order_item_id', orderItemId);
  }

  return { success: true, changed: true };
}

/**
 * Saves revised personalisation data AND immediately re-approves with a fresh snapshot.
 *
 * Combines save + approve into one action so the customer doesn't need to
 * save and then find a separate approval button elsewhere.
 */
export async function saveAndConfirmForPrint(
  orderNumber: string,
  orderItemId: string,
  revisedValues: CustomerFieldValues,
  revisedAccentSwatchId: string | null,
): Promise<SaveEditResult> {
  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(COOKIE_NAME)?.value;
  const access = verifyOrderAccessCookie(cookieValue, orderNumber);

  if (!access.valid) {
    return { success: false, changed: false, error: 'Access denied. Please look up your order again.' };
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, changed: false, error: 'Service not available.' };
  }

  const { data: order } = await supabase
    .from('orders')
    .select('id, print_cutoff_at')
    .eq('order_number', orderNumber)
    .eq('guest_email', access.email)
    .single();

  if (!order) {
    return { success: false, changed: false, error: 'Order not found.' };
  }

  if (isOrderLocked(order.print_cutoff_at)) {
    return { success: false, changed: false, error: 'The editing period for this order has closed.' };
  }

  const { data: item } = await supabase
    .from('order_items')
    .select('id, dpi_id, quantity, unit_price_pence, line_total_pence, personalisation_data, accent_swatch_id, approval_status')
    .eq('id', orderItemId)
    .eq('order_id', order.id)
    .single();

  if (!item) {
    return { success: false, changed: false, error: 'Order item not found.' };
  }

  // Change detection: if nothing changed and already approved, no-op
  const currentData = item.personalisation_data as CustomerFieldValues;
  const currentSwatch = item.accent_swatch_id as string | null;
  const dataChanged = !deepEqual(currentData, revisedValues);
  const swatchChanged = currentSwatch !== revisedAccentSwatchId;
  const hasChanges = dataChanged || swatchChanged;

  if (!hasChanges && item.approval_status === 'approved') {
    // Already approved with identical data — nothing to do
    return { success: true, changed: false };
  }

  // Update personalisation data + accent swatch + set approved
  const now = new Date().toISOString();
  const updatePayload: Record<string, unknown> = {
    personalisation_data: revisedValues,
    approval_status: 'approved',
    approved_at: now,
  };

  // Only clear PDF if data actually changed (avoid destroying a valid PDF on no-op confirms)
  if (hasChanges) {
    updatePayload.pdf_url = null;
    updatePayload.pdf_generated_at = null;
  }

  if (revisedAccentSwatchId !== null) {
    updatePayload.accent_swatch_id = revisedAccentSwatchId;
  }

  const { error: updateError } = await supabase
    .from('order_items')
    .update(updatePayload)
    .eq('id', orderItemId);

  if (updateError) {
    return { success: false, changed: false, error: `Save failed: ${updateError.message}` };
  }

  // Build fresh snapshot from the revised data
  const snapshotResult = await buildAndSaveApprovalSnapshot({
    orderItemId: item.id,
    dpiId: item.dpi_id,
    accentSwatchId: revisedAccentSwatchId ?? item.accent_swatch_id,
    personalisationData: revisedValues,
    quantity: item.quantity,
    unitPricePence: item.unit_price_pence,
    lineTotalPence: item.line_total_pence,
  });

  if (!snapshotResult.success) {
    return { success: false, changed: true, error: snapshotResult.error };
  }

  return { success: true, changed: true };
}

// =============================================================================
// DEEP EQUALITY
// =============================================================================

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null || b == null) return a === b;
  if (typeof a !== typeof b) return false;

  if (typeof a === 'object') {
    const aObj = a as Record<string, unknown>;
    const bObj = b as Record<string, unknown>;
    const aKeys = Object.keys(aObj);
    const bKeys = Object.keys(bObj);

    if (aKeys.length !== bKeys.length) return false;

    for (const key of aKeys) {
      if (!deepEqual(aObj[key], bObj[key])) return false;
    }
    return true;
  }

  return false;
}
