'use server';

import { createServiceClient } from '@/lib/supabase/server';

interface SaveResult {
  success: boolean;
  error?: string;
}

export async function uploadFont(formData: FormData): Promise<SaveResult & { font?: { id: string; family_name: string; file_url: string } }> {
  const file = formData.get('file') as File | null;
  const familyName = formData.get('familyName') as string | null;

  if (!file || !familyName) {
    return { success: false, error: 'File and family name are required' };
  }

  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext !== 'ttf' && ext !== 'otf') {
    return { success: false, error: 'Only .ttf and .otf files are supported' };
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  // Check if family name already exists
  const { data: existing } = await supabase
    .from('custom_fonts')
    .select('id')
    .eq('family_name', familyName)
    .maybeSingle();

  if (existing) {
    return { success: false, error: `Font "${familyName}" already exists` };
  }

  // Upload to storage
  const slug = familyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const storagePath = `fonts/${slug}.${ext}`;
  const arrayBuffer = await file.arrayBuffer();

  const { error: uploadError } = await supabase.storage
    .from('assets')
    .upload(storagePath, arrayBuffer, {
      contentType: 'application/octet-stream',
      upsert: true,
    });

  if (uploadError) {
    return { success: false, error: `Upload failed: ${uploadError.message}` };
  }

  // Get public URL
  const { data: urlData } = supabase.storage
    .from('assets')
    .getPublicUrl(storagePath);

  const fileUrl = urlData.publicUrl;
  const fileFormat = ext === 'otf' ? 'opentype' : 'truetype';

  // Insert into custom_fonts
  const { data, error } = await supabase
    .from('custom_fonts')
    .insert({
      family_name: familyName,
      file_url: fileUrl,
      file_format: fileFormat,
    })
    .select('id, family_name, file_url')
    .single();

  if (error) {
    return { success: false, error: `Database insert failed: ${error.message}` };
  }

  // Auto-create a typography preset so the font is immediately available in design config
  await supabase
    .from('typography_presets')
    .insert({
      name: `${familyName} Script`,
      font_family: familyName,
      font_weight: 400,
      font_style: 'normal',
      font_size_pt: 36,
      line_height_ratio: 1.1,
      letter_spacing_em: 0.02,
      text_transform: 'none',
      text_align: 'center',
      color_hex: '#1a1a1a',
    });

  return { success: true, font: data };
}

export async function deleteFont(fontId: string): Promise<SaveResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  const { error } = await supabase
    .from('custom_fonts')
    .delete()
    .eq('id', fontId);

  if (error) {
    return { success: false, error: `Delete failed: ${error.message}` };
  }

  return { success: true };
}

export async function renamePresetFont(
  presetId: string,
  newFontFamily: string,
): Promise<SaveResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  const { error } = await supabase
    .from('typography_presets')
    .update({ font_family: newFontFamily })
    .eq('id', presetId);

  if (error) {
    return { success: false, error: `Rename failed: ${error.message}` };
  }

  return { success: true };
}

export async function deleteTypographyPreset(
  presetId: string,
): Promise<SaveResult> {
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return { success: false, error: 'Service client not configured' };
  }

  const { error } = await supabase
    .from('typography_presets')
    .delete()
    .eq('id', presetId);

  if (error) {
    return { success: false, error: `Delete failed: ${error.message}` };
  }

  return { success: true };
}
