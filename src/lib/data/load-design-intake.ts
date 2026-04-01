/**
 * Data loaders for the Design Intake admin page.
 * Uses service role key for full table access.
 */

import { createServiceClient } from '../supabase/server';
import type { DesignUpload } from '../types/schema';

// ─── Option types for dropdowns ─────────────────────────────────────────────

export interface DesignTemplateOption {
  id: string;
  name: string;
  slug: string;
  product_template_id: string;
  layout_template_id: string;
  default_pricing_template_id: string | null;
}

export interface PricingTemplateOption {
  id: string;
  name: string;
}

// ─── Loaders ────────────────────────────────────────────────────────────────

export async function loadDraftUploads(): Promise<DesignUpload[]> {
  const supabase = createServiceClient();

  const { data, error } = await supabase
    .from('design_uploads')
    .select('id, name, image_url, slug, thumbnail_url, source_zip_name, status, created_at')
    .eq('status', 'draft')
    .order('created_at', { ascending: false });

  if (error || !data) return [];
  return data as DesignUpload[];
}

export async function loadDesignTemplateOptions(): Promise<DesignTemplateOption[]> {
  const supabase = createServiceClient();

  const { data, error } = await supabase
    .from('design_templates')
    .select('id, name, slug, product_template_id, layout_template_id, default_pricing_template_id')
    .eq('is_active', true)
    .order('name');

  if (error || !data) return [];
  return data as DesignTemplateOption[];
}

export async function loadPricingTemplateOptions(): Promise<PricingTemplateOption[]> {
  const supabase = createServiceClient();

  const { data, error } = await supabase
    .from('pricing_templates')
    .select('id, name')
    .eq('is_active', true)
    .order('name');

  if (error || !data) return [];
  return data as PricingTemplateOption[];
}
