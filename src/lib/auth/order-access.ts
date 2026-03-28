/**
 * Signed cookie for guest order access.
 *
 * Format: base64url({ orderNumber, email, exp }) + "." + hmac-sha256 signature
 * Signing key: HMAC of "tc3-order-access" using SUPABASE_SERVICE_ROLE_KEY
 *
 * This is not encryption — the payload is readable but tamper-proof.
 * HttpOnly + short expiry + server-side verification make this safe for V1.
 */

import { createHmac } from 'crypto';

interface OrderAccessPayload {
  orderNumber: string;
  email: string;
  exp: number; // Unix timestamp (seconds)
}

const COOKIE_NAME = 'tc3-order-access';
const MAX_AGE_SECONDS = 3600; // 1 hour

function getSigningKey(): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY');
  return createHmac('sha256', secret).update('tc3-order-access').digest('hex');
}

function sign(payload: string): string {
  return createHmac('sha256', getSigningKey()).update(payload).digest('base64url');
}

export function createOrderAccessCookie(
  orderNumber: string,
  email: string
): { name: string; value: string; maxAge: number } {
  const payload: OrderAccessPayload = {
    orderNumber,
    email: email.toLowerCase().trim(),
    exp: Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS,
  };

  const payloadStr = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = sign(payloadStr);
  const value = `${payloadStr}.${signature}`;

  return {
    name: COOKIE_NAME,
    value,
    maxAge: MAX_AGE_SECONDS,
  };
}

export function verifyOrderAccessCookie(
  cookieValue: string | undefined,
  expectedOrderNumber: string
): { valid: true; email: string } | { valid: false } {
  if (!cookieValue) return { valid: false };

  const parts = cookieValue.split('.');
  if (parts.length !== 2) return { valid: false };

  const [payloadStr, providedSig] = parts;

  // Verify signature
  const expectedSig = sign(payloadStr);
  if (providedSig !== expectedSig) return { valid: false };

  // Parse payload
  let payload: OrderAccessPayload;
  try {
    payload = JSON.parse(Buffer.from(payloadStr, 'base64url').toString());
  } catch {
    return { valid: false };
  }

  // Check expiry
  if (payload.exp < Math.floor(Date.now() / 1000)) return { valid: false };

  // Check order number matches URL
  if (payload.orderNumber !== expectedOrderNumber) return { valid: false };

  return { valid: true, email: payload.email };
}

export { COOKIE_NAME };
