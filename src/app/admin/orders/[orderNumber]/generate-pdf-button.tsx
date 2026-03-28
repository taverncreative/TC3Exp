'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { generatePDF } from './actions';

interface GeneratePDFButtonProps {
  orderItemId: string;
  orderNumber: string;
}

export function GeneratePDFButton({
  orderItemId,
  orderNumber,
}: GeneratePDFButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleClick = () => {
    setError(null);
    startTransition(async () => {
      const result = await generatePDF(orderItemId, orderNumber);
      if (result.success) {
        router.refresh();
      } else {
        setError(result.error ?? 'PDF generation failed.');
      }
    });
  };

  return (
    <div className="space-y-2">
      {error && (
        <p className="text-xs text-red-600 bg-red-50 rounded px-3 py-1.5">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={handleClick}
        disabled={isPending}
        className={`px-4 py-2 rounded text-sm font-medium transition-all ${
          isPending
            ? 'bg-neutral-300 text-neutral-500'
            : 'bg-neutral-900 text-white hover:bg-neutral-800'
        }`}
      >
        {isPending ? 'Generating PDF...' : 'Generate Print PDF'}
      </button>
    </div>
  );
}
