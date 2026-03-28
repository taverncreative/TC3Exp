'use client';

import Link from 'next/link';
import { useCart } from '@/lib/cart-context';

export default function CartPage() {
  const { items, removeItem, totalPence } = useCart();

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-brand-50/95 backdrop-blur-sm border-b border-brand-200/40">
        <div className="max-w-2xl mx-auto px-4 h-12 flex items-center justify-between">
          <Link href="/invitations" className="text-sm font-medium text-brand-900/70">
            TC3
          </Link>
          <span className="text-sm text-brand-900/50">Cart</span>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6">
        <h1 className="text-xl font-medium tracking-tight mb-6">Your Cart</h1>

        {items.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-sm text-brand-900/50 mb-4">
              Your cart is empty.
            </p>
            <Link
              href="/invitations"
              className="text-sm font-medium text-brand-900/70 hover:text-brand-900 transition-colors"
            >
              Browse Invitations
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-brand-200/60 bg-white p-4"
              >
                <div className="flex gap-4">
                  {/* Thumbnail */}
                  {item.previewImageUrl && (
                    <div className="shrink-0 w-20 h-28 rounded overflow-hidden bg-brand-100">
                      <img
                        src={item.previewImageUrl}
                        alt={item.dpiName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  {/* Details */}
                  <div className="flex-1 min-w-0">
                    <h2 className="text-sm font-medium">{item.dpiName}</h2>
                    <p className="text-xs text-brand-900/50 mt-0.5">
                      Qty: {item.quantity} at {formatPence(item.unitPricePence)} each
                    </p>
                    <p className="text-sm font-medium mt-1">
                      {formatPence(item.unitPricePence * item.quantity)}
                    </p>

                    <div className="flex items-center gap-3 mt-3">
                      <Link
                        href={`/products/${item.dpiSlug}`}
                        className="text-xs font-medium text-brand-900/60 hover:text-brand-900 transition-colors"
                      >
                        Edit Design
                      </Link>
                      <button
                        type="button"
                        className="text-xs text-brand-900/40 hover:text-red-600 transition-colors"
                        onClick={() => removeItem(item.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {/* Total */}
            <div className="flex items-baseline justify-between pt-4 border-t border-brand-200/60">
              <span className="text-sm text-brand-900/60">Total</span>
              <span className="text-lg font-medium">
                {formatPence(totalPence)}
              </span>
            </div>

            {/* Checkout */}
            <Link
              href="/checkout"
              className="block w-full py-3.5 rounded-lg text-sm font-medium text-center bg-brand-900 text-white hover:opacity-90 active:scale-[0.99] transition-all"
            >
              Proceed to Checkout
            </Link>

            <Link
              href="/invitations"
              className="block text-center text-sm text-brand-900/50 hover:text-brand-900 transition-colors"
            >
              Add Another Design
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}

function formatPence(pence: number): string {
  return `£${(pence / 100).toFixed(2)}`;
}
