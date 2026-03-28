'use server';

import { createServiceClient } from '@/lib/supabase/server';
import { calculatePrintCutoff } from '@/lib/utils/cutoff';
import { buildAndSaveApprovalSnapshot } from '@/lib/engine/build-approval-snapshot';
import type { CustomerFieldValues } from '@/lib/types/schema';

// =============================================================================
// TYPES
// =============================================================================

export interface CartItemForCheckout {
  dpiId: string;
  quantity: number;
  unitPricePence: number;
  accentSwatchId: string;
  personalisationData: CustomerFieldValues;
}

export interface CreateOrderInput {
  guestName: string;
  guestEmail: string;
  shippingName: string;
  shippingAddressLine1: string;
  shippingAddressLine2: string;
  shippingCity: string;
  shippingPostcode: string;
  items: CartItemForCheckout[];
}

export interface CreateOrderResult {
  success: boolean;
  orderNumber?: string;
  error?: string;
}

// =============================================================================
// SERVER ACTION
// =============================================================================

export async function createOrder(
  input: CreateOrderInput
): Promise<CreateOrderResult> {
  if (input.items.length === 0) {
    return { success: false, error: 'Cart is empty' };
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service not configured' };
  }

  try {
    // Generate order number
    const orderNumber = `TC3-${Date.now()}`;

    // Calculate total
    const totalPence = input.items.reduce(
      (sum, item) => sum + item.unitPricePence * item.quantity,
      0
    );

    // 1. Insert order
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert({
        customer_id: null,
        guest_name: input.guestName,
        guest_email: input.guestEmail,
        order_number: orderNumber,
        status: 'pending_approval',
        total_pence: totalPence,
        currency: 'GBP',
        shipping_name: input.shippingName,
        shipping_address_line1: input.shippingAddressLine1,
        shipping_address_line2: input.shippingAddressLine2 || null,
        shipping_city: input.shippingCity,
        shipping_postcode: input.shippingPostcode,
        shipping_country: 'GB',
        print_cutoff_at: calculatePrintCutoff(),
      })
      .select('id')
      .single();

    if (orderError || !order) {
      return {
        success: false,
        error: `Order creation failed: ${orderError?.message ?? 'No data returned'}`,
      };
    }

    // 2. Insert order items — auto-approved on purchase
    const now = new Date().toISOString();
    const orderItems = input.items.map((item) => ({
      order_id: order.id,
      dpi_id: item.dpiId,
      quantity: item.quantity,
      unit_price_pence: item.unitPricePence,
      line_total_pence: item.unitPricePence * item.quantity,
      accent_swatch_id: item.accentSwatchId,
      personalisation_data: item.personalisationData,
      approval_status: 'approved',
      approved_at: now,
    }));

    const { data: insertedItems, error: itemsError } = await supabase
      .from('order_items')
      .insert(orderItems)
      .select('id, dpi_id, quantity, unit_price_pence, line_total_pence, accent_swatch_id, personalisation_data');

    if (itemsError || !insertedItems) {
      return {
        success: false,
        error: `Order items creation failed: ${itemsError?.message}`,
      };
    }

    // 3. Build approval snapshots for each item
    // This runs after item creation so we have the order_item IDs.
    // Snapshot failures are non-fatal — the order is still created.
    for (const inserted of insertedItems) {
      await buildAndSaveApprovalSnapshot({
        orderItemId: inserted.id,
        dpiId: inserted.dpi_id,
        accentSwatchId: inserted.accent_swatch_id,
        personalisationData: inserted.personalisation_data as CustomerFieldValues,
        quantity: inserted.quantity,
        unitPricePence: inserted.unit_price_pence,
        lineTotalPence: inserted.line_total_pence,
      });
    }

    return { success: true, orderNumber };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Unknown error',
    };
  }
}
