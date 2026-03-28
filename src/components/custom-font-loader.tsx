'use client';

import { useEffect, useState } from 'react';
import { createBrowserClient } from '@/lib/supabase/client';

interface CustomFont {
  family_name: string;
  file_url: string;
}

export function CustomFontLoader() {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded) return;

    const supabase = createBrowserClient();
    supabase
      .from('custom_fonts')
      .select('family_name, file_url')
      .eq('is_active', true)
      .then(({ data }) => {
        if (!data) return;
        for (const font of data as CustomFont[]) {
          const face = new FontFace(font.family_name, `url(${font.file_url})`);
          face.load().then((f) => document.fonts.add(f)).catch(() => {});
        }
        setLoaded(true);
      });
  }, [loaded]);

  return null;
}
