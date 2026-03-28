'use client';

import { useState, useTransition } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Suspense } from 'react';
import { lookupOrder } from './actions';

function LookupForm() {
  const searchParams = useSearchParams();
  const prefillOrder = searchParams.get('order') ?? '';

  const [orderNumber, setOrderNumber] = useState(prefillOrder);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await lookupOrder(orderNumber, email);
      // If successful, the action redirects — we only get here on error
      if (!result.success) {
        setError(result.error ?? 'Something went wrong.');
      }
    });
  };

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50 bg-brand-50/95 backdrop-blur-sm border-b border-brand-200/40">
        <div className="max-w-2xl mx-auto px-4 h-12 flex items-center">
          <Link href="/" className="text-sm font-medium text-brand-900/70">TC3</Link>
        </div>
      </header>

      <main className="max-w-sm mx-auto px-4 py-12">
        <h1 className="text-xl font-medium tracking-tight mb-2">
          Find Your Order
        </h1>
        <p className="text-sm text-brand-900/50 mb-6">
          Enter your order number and the email you used at checkout.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label>
            <span className="block text-xs font-medium text-brand-900/60 mb-1">
              Order Number
            </span>
            <input
              type="text"
              required
              className={inputCls}
              placeholder="TC3-..."
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
            />
          </label>

          <label>
            <span className="block text-xs font-medium text-brand-900/60 mb-1">
              Email
            </span>
            <input
              type="email"
              required
              className={inputCls}
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          {error && (
            <p className="text-sm text-red-600 bg-red-50 rounded-lg px-4 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isPending}
            className={`w-full py-3 rounded-lg text-sm font-medium transition-all ${
              isPending
                ? 'bg-brand-900/50 text-white'
                : 'bg-brand-900 text-white hover:opacity-90'
            }`}
          >
            {isPending ? 'Looking up...' : 'View Order'}
          </button>
        </form>
      </main>
    </div>
  );
}

const inputCls =
  'w-full rounded-lg border border-brand-200 bg-white px-3 py-2.5 text-sm text-brand-900 placeholder:text-brand-200 focus:outline-none focus:ring-2 focus:ring-brand-900/10 focus:border-brand-900/30 transition-colors';

export default function LookupPage() {
  return (
    <Suspense>
      <LookupForm />
    </Suspense>
  );
}
