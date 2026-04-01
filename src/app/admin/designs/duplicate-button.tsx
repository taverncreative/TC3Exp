'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { duplicateDesign } from '@/app/admin/design-intake/actions';

export function DuplicateButton({ dpiId }: { dpiId: string }) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const handleDuplicate = () => {
    startTransition(async () => {
      const result = await duplicateDesign(dpiId);
      if (result.success && result.slug) {
        router.push(`/admin/designs/${result.slug}`);
      }
    });
  };

  return (
    <button
      type="button"
      onClick={handleDuplicate}
      disabled={isPending}
      className="text-xs text-neutral-400 hover:text-neutral-700 transition-colors disabled:opacity-50"
    >
      {isPending ? 'Duplicating...' : 'Duplicate'}
    </button>
  );
}
