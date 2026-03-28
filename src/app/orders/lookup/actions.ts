'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServiceClient } from '@/lib/supabase/server';
import { createOrderAccessCookie } from '@/lib/auth/order-access';

export interface LookupResult {
  success: boolean;
  error?: string;
}

export async function lookupOrder(
  orderNumber: string,
  email: string
): Promise<LookupResult> {
  if (!orderNumber.trim() || !email.trim()) {
    return { success: false, error: 'Please enter both order number and email.' };
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service not available.' };
  }

  // Verify the order exists with matching email
  const { data, error } = await supabase
    .from('orders')
    .select('order_number')
    .eq('order_number', orderNumber.trim())
    .eq('guest_email', email.toLowerCase().trim())
    .single();

  if (error || !data) {
    return {
      success: false,
      error: 'No order found with that order number and email.',
    };
  }

  // Set signed cookie
  const cookie = createOrderAccessCookie(data.order_number, email);
  const cookieStore = await cookies();
  cookieStore.set(cookie.name, cookie.value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: cookie.maxAge,
    path: '/orders',
  });

  redirect(`/orders/${data.order_number}`);
}
