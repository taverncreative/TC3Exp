import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifyOrderAccessCookie, COOKIE_NAME } from '@/lib/auth/order-access';
import { isOrderLocked } from '@/lib/utils/cutoff';
import { loadGuestOrder } from '@/lib/data/load-guest-order';
import { loadDPIForSnapshot } from '@/lib/data/load-dpi-for-snapshot';
import { loadSwatchesForEdit } from '@/lib/data/load-swatches';
import { buildEffectiveTemplateState } from '@/lib/engine/merge-overrides';
import { EditPersonalisationClient } from './edit-client';
import type { CustomerFieldValues } from '@/lib/types/schema';
import { hasReverseContent } from '@/lib/engine/reverse-config';

export default async function EditPersonalisationPage({
  params,
}: {
  params: Promise<{ orderNumber: string; itemId: string }>;
}) {
  const { orderNumber, itemId } = await params;

  // Verify cookie access
  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(COOKIE_NAME)?.value;
  const access = verifyOrderAccessCookie(cookieValue, orderNumber);

  if (!access.valid) {
    redirect(`/orders/lookup?order=${encodeURIComponent(orderNumber)}`);
  }

  // Load the order and find the specific item
  const order = await loadGuestOrder(orderNumber, access.email);
  if (!order) {
    redirect('/orders/lookup');
  }

  // Check cutoff — redirect if locked
  if (isOrderLocked(order.printCutoffAt)) {
    redirect(`/orders/${orderNumber}`);
  }

  const item = order.items.find((i) => i.id === itemId);
  if (!item) {
    redirect(`/orders/${orderNumber}`);
  }

  // Load the DPI data for preview rendering
  const dpiData = await loadDPIForSnapshot(item.dpiId);
  if (!dpiData) {
    redirect(`/orders/${orderNumber}`);
  }

  // Load swatches for the accent picker
  const swatches = await loadSwatchesForEdit();

  // Build effective template state for the preview
  const effectiveState = buildEffectiveTemplateState({
    productTemplate: dpiData.productTemplate,
    baseFields: dpiData.baseFields,
    baseZones: dpiData.baseZones,
    baseAssetSlots: dpiData.baseAssetSlots,
    baseAccentRules: dpiData.baseAccentRules,
    fieldOverrides: dpiData.fieldOverrides,
    zoneOverrides: dpiData.zoneOverrides,
    placedAssets: dpiData.placedAssets,
    typographyPresets: dpiData.typographyPresets,
    defaultAccentSwatch: dpiData.defaultAccentSwatch,
  });

  // Resolve the current accent hex
  const currentAccentHex = swatches.find(
    (s) => s.id === item.accentSwatchId
  )?.hex_value ?? dpiData.defaultAccentSwatch?.hex_value ?? '#1a1a1a';

  // Only allow reverse editing if reverse was part of the original purchase
  const initialValues = item.personalisationData as CustomerFieldValues;
  const purchasedWithReverse = hasReverseContent(initialValues);

  return (
    <EditPersonalisationClient
      orderNumber={orderNumber}
      orderItemId={itemId}
      dpiName={item.dpiName}
      initialValues={initialValues}
      initialAccentSwatchId={item.accentSwatchId ?? dpiData.defaultAccentSwatch?.id ?? ''}
      initialAccentHex={currentAccentHex}
      effectiveState={effectiveState}
      swatches={swatches}
      printCutoffAt={order.printCutoffAt}
      hasReverse={purchasedWithReverse}
    />
  );
}
