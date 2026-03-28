'use server';

import { exportOrderItemPDF } from '@/lib/pdf/export-order-item';

export interface GeneratePDFResult {
  success: boolean;
  pdfUrl?: string;
  error?: string;
}

export async function generatePDF(
  orderItemId: string,
  orderNumber: string,
): Promise<GeneratePDFResult> {
  return exportOrderItemPDF(orderItemId, orderNumber);
}
