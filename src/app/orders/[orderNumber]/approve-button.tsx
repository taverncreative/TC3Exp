'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { approveOrderItem } from './actions';

interface ApproveButtonProps {
  orderNumber: string;
  orderItemId: string;
  approvalStatus: string;
  approvedAt: string | null;
}

export function ApproveButton({
  orderNumber,
  orderItemId,
  approvalStatus,
  approvedAt,
}: ApproveButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (approvalStatus === 'approved') {
    return (
      <div className="flex items-center gap-2 text-sm">
        <svg className="w-4 h-4 text-green-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
        <span className="text-green-700 font-medium">Approved for print</span>
        {approvedAt && (
          <span className="text-brand-900/30 text-xs">
            {new Date(approvedAt).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </span>
        )}
      </div>
    );
  }

  const handleApprove = () => {
    setError(null);
    startTransition(async () => {
      const result = await approveOrderItem(orderNumber, orderItemId);
      if (result.success) {
        router.refresh();
      } else {
        setError(result.error ?? 'Something went wrong.');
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
        onClick={handleApprove}
        disabled={isPending}
        className={`w-full py-2.5 rounded-lg text-sm font-medium transition-all ${
          isPending
            ? 'bg-green-600/50 text-white'
            : 'bg-green-700 text-white hover:bg-green-800 active:scale-[0.99]'
        }`}
      >
        {isPending ? 'Approving...' : 'Approve for Print'}
      </button>
      <p className="text-xs text-brand-900/30 text-center">
        Once approved, your invitation will be prepared for production.
      </p>
    </div>
  );
}
