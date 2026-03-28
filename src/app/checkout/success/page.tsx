'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Suspense } from 'react';

function SuccessContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const orderNumber = searchParams.get('order');
  const [countdown, setCountdown] = useState(5);

  // Auto-redirect to account/dashboard after 5 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          router.push('/account');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [router]);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50 bg-brand-50/95 backdrop-blur-sm border-b border-brand-200/40">
        <div className="max-w-2xl mx-auto px-4 h-12 flex items-center">
          <Link href="/invitations" className="text-sm font-medium text-brand-900/70">TC3</Link>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-50 mb-4">
            <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="text-xl font-medium tracking-tight">
            Order Confirmed
          </h1>
        </div>

        {orderNumber && (
          <>
            <p className="text-sm text-brand-900/50 mb-2">
              Order number
            </p>
            <p className="text-lg font-mono font-medium text-brand-900 mb-8">
              {orderNumber}
            </p>
          </>
        )}

        <p className="text-sm text-brand-900/50 max-w-sm mx-auto mb-8">
          Your invitation order has been placed successfully. You can view and manage your order from your dashboard.
        </p>

        <div className="space-y-3">
          <Link
            href="/account"
            className="inline-block px-6 py-3 bg-brand-900 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity"
          >
            Go to Dashboard
          </Link>
          <p className="text-xs text-brand-900/30">
            Redirecting in {countdown}s...
          </p>
        </div>
      </main>
    </div>
  );
}

export default function SuccessPage() {
  return (
    <Suspense>
      <SuccessContent />
    </Suspense>
  );
}
