/**
 * TC3 — Order Item PDF Export
 *
 * Orchestrates: load snapshot → render PDF → upload to Storage → update order_item.
 * Uses the personalisation_snapshot as the sole source of truth.
 */

import { createServiceClient } from '../supabase/server';
import { generatePDFBuffer } from './generate-pdf';
import type { PersonalisationSnapshot } from '../types/schema';

export interface ExportResult {
  success: boolean;
  pdfUrl?: string;
  error?: string;
}

/**
 * Generates and stores a print-ready PDF for one approved order item.
 *
 * @param orderItemId - The order item to export
 * @param orderNumber - Used for the storage path
 */
export async function exportOrderItemPDF(
  orderItemId: string,
  orderNumber: string,
): Promise<ExportResult> {
  const supabase = createServiceClient();

  // 1. Load the snapshot
  const { data: snapshot, error: snapErr } = await supabase
    .from('personalisation_snapshots')
    .select('*')
    .eq('order_item_id', orderItemId)
    .single();

  if (snapErr || !snapshot) {
    return {
      success: false,
      error: `Snapshot not found: ${snapErr?.message ?? 'no data'}`,
    };
  }

  // 2. Verify the order item is approved
  const { data: item } = await supabase
    .from('order_items')
    .select('approval_status')
    .eq('id', orderItemId)
    .single();

  if (!item || item.approval_status !== 'approved') {
    return {
      success: false,
      error: 'Order item is not approved.',
    };
  }

  // 3. Generate PDF
  let pdfBuffer: Buffer;
  try {
    pdfBuffer = await generatePDFBuffer(snapshot as PersonalisationSnapshot);
  } catch (err) {
    return {
      success: false,
      error: `PDF generation failed: ${err instanceof Error ? err.message : 'unknown'}`,
    };
  }

  // 4. Upload to Storage
  const storagePath = `exports/${orderNumber}/${orderItemId}.pdf`;

  const { error: uploadErr } = await supabase.storage
    .from('storage')
    .upload(storagePath, pdfBuffer, {
      contentType: 'application/pdf',
      upsert: true,
    });

  if (uploadErr) {
    return {
      success: false,
      error: `Upload failed: ${uploadErr.message}`,
    };
  }

  // 5. Get public URL
  const { data: urlData } = supabase.storage
    .from('storage')
    .getPublicUrl(storagePath);

  const pdfUrl = urlData.publicUrl;

  // 6. Update order item
  const { error: updateErr } = await supabase
    .from('order_items')
    .update({
      pdf_url: pdfUrl,
      pdf_generated_at: new Date().toISOString(),
    })
    .eq('id', orderItemId);

  if (updateErr) {
    return {
      success: false,
      error: `Order item update failed: ${updateErr.message}`,
    };
  }

  return { success: true, pdfUrl };
}
