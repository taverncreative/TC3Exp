'use client';

import { useState, useRef, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCart } from '@/lib/cart-context';
import { createOrder, type CartItemForCheckout } from './actions';

export default function CheckoutPage() {
  const { items, totalPence, clearCart } = useCart();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Track whether the user has manually touched the shipping name field.
  // While untouched, it mirrors guestName.
  const shippingNameTouched = useRef(false);

  const [form, setForm] = useState({
    guestName: '',
    guestEmail: '',
    shippingName: '',
    shippingAddressLine1: '',
    shippingAddressLine2: '',
    shippingCity: '',
    shippingPostcode: '',
  });

  const updateField = (key: keyof typeof form, value: string) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      // Mirror guestName → shippingName while untouched
      if (key === 'guestName' && !shippingNameTouched.current) {
        next.shippingName = value;
      }
      return next;
    });
    setError(null);
  };

  const handleShippingNameChange = (value: string) => {
    shippingNameTouched.current = true;
    updateField('shippingName', value);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (items.length === 0) {
      setError('Your cart is empty.');
      return;
    }

    if (!form.guestName || !form.guestEmail || !form.shippingAddressLine1 || !form.shippingCity || !form.shippingPostcode) {
      setError('Please fill in all required fields.');
      return;
    }

    startTransition(async () => {
      const checkoutItems: CartItemForCheckout[] = items.map((item) => ({
        dpiId: item.dpiId,
        quantity: item.quantity,
        unitPricePence: item.unitPricePence,
        accentSwatchId: item.accentSwatchId,
        personalisationData: item.personalisationData,
      }));

      const result = await createOrder({
        ...form,
        shippingName: form.shippingName || form.guestName,
        items: checkoutItems,
      });

      if (result.success && result.orderNumber) {
        clearCart();
        router.push(`/checkout/success?order=${result.orderNumber}`);
      } else {
        setError(result.error ?? 'Something went wrong. Please try again.');
      }
    });
  };

  if (items.length === 0) {
    return (
      <div className="min-h-screen">
        <header className="sticky top-0 z-50 bg-brand-50/95 backdrop-blur-sm border-b border-brand-200/40">
          <div className="max-w-2xl mx-auto px-4 h-12 flex items-center">
            <Link href="/" className="text-sm font-medium text-brand-900/70">TC3</Link>
          </div>
        </header>
        <main className="max-w-2xl mx-auto px-4 py-12 text-center">
          <p className="text-sm text-brand-900/50 mb-4">Your cart is empty.</p>
          <Link href="/" className="text-sm font-medium text-brand-900/70 hover:text-brand-900">
            Browse Invitations
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50 bg-brand-50/95 backdrop-blur-sm border-b border-brand-200/40">
        <div className="max-w-2xl mx-auto px-4 h-12 flex items-center justify-between">
          <Link href="/" className="text-sm font-medium text-brand-900/70">TC3</Link>
          <Link href="/cart" className="text-sm text-brand-900/50 hover:text-brand-900">
            Back to Cart
          </Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6">
        <h1 className="text-xl font-medium tracking-tight mb-6">Checkout</h1>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Contact Details */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-brand-900/70">Contact Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label>
                <span className={labelCls}>Full Name *</span>
                <input
                  type="text"
                  required
                  className={inputCls}
                  value={form.guestName}
                  onChange={(e) => updateField('guestName', e.target.value)}
                />
              </label>
              <label>
                <span className={labelCls}>Email *</span>
                <input
                  type="email"
                  required
                  className={inputCls}
                  value={form.guestEmail}
                  onChange={(e) => updateField('guestEmail', e.target.value)}
                />
              </label>
            </div>
          </section>

          {/* Shipping Address */}
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-brand-900/70">Shipping Address</h2>
            <label>
              <span className={labelCls}>Recipient Name</span>
              <input
                type="text"
                className={inputCls}
                placeholder="Same as contact name"
                value={form.shippingName}
                onChange={(e) => handleShippingNameChange(e.target.value)}
              />
            </label>
            <label>
              <span className={labelCls}>Address Line 1 *</span>
              <input
                type="text"
                required
                className={inputCls}
                value={form.shippingAddressLine1}
                onChange={(e) => updateField('shippingAddressLine1', e.target.value)}
              />
            </label>
            <label>
              <span className={labelCls}>Address Line 2</span>
              <input
                type="text"
                className={inputCls}
                value={form.shippingAddressLine2}
                onChange={(e) => updateField('shippingAddressLine2', e.target.value)}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className={labelCls}>City *</span>
                <input
                  type="text"
                  required
                  className={inputCls}
                  value={form.shippingCity}
                  onChange={(e) => updateField('shippingCity', e.target.value)}
                />
              </label>
              <label>
                <span className={labelCls}>Postcode *</span>
                <input
                  type="text"
                  required
                  className={inputCls}
                  value={form.shippingPostcode}
                  onChange={(e) => updateField('shippingPostcode', e.target.value)}
                />
              </label>
            </div>
          </section>

          {/* Order Summary */}
          <section className="rounded-lg border border-brand-200/60 bg-white p-4">
            <h2 className="text-sm font-semibold text-brand-900/70 mb-3">Order Summary</h2>
            {items.map((item) => (
              <div key={item.id} className="flex justify-between text-sm py-1">
                <span className="text-brand-900/70">
                  {item.dpiName} × {item.quantity}
                </span>
                <span className="font-medium">
                  {formatPence(item.unitPricePence * item.quantity)}
                </span>
              </div>
            ))}
            <div className="flex justify-between text-sm font-medium pt-3 mt-3 border-t border-brand-200/40">
              <span>Total</span>
              <span>{formatPence(totalPence)}</span>
            </div>
          </section>

          {/* Error */}
          {error && (
            <p className="text-sm text-red-600 bg-red-50 rounded-lg px-4 py-2">
              {error}
            </p>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={isPending}
            className={`w-full py-3.5 rounded-lg text-sm font-medium transition-all ${
              isPending
                ? 'bg-brand-900/50 text-white'
                : 'bg-brand-900 text-white hover:opacity-90 active:scale-[0.99]'
            }`}
          >
            {isPending ? 'Placing Order...' : 'Place Order'}
          </button>

          <p className="text-xs text-brand-900/30 text-center">
            No payment required yet. Your order will be reviewed before production.
          </p>
        </form>
      </main>
    </div>
  );
}

const labelCls = 'block text-xs font-medium text-brand-900/60 mb-1';
const inputCls =
  'w-full rounded-lg border border-brand-200 bg-white px-3 py-2.5 text-sm text-brand-900 placeholder:text-brand-200 focus:outline-none focus:ring-2 focus:ring-brand-900/10 focus:border-brand-900/30 transition-colors';

function formatPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}
