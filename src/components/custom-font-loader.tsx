'use client';

import { useEffect, useState } from 'react';
import { createBrowserClient } from '@/lib/supabase/client';

interface CustomFont {
  family_name: string;
  file_url: string;
}

/** Resolves once all custom fonts from the database have been loaded into document.fonts. */
let resolveCustomFonts: () => void;
export const customFontsReady: Promise<void> = new Promise((r) => {
  resolveCustomFonts = r;
});

export function CustomFontLoader() {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded) return;

    const supabase = createBrowserClient();
    Promise.resolve(
      supabase
        .from('custom_fonts')
        .select('family_name, file_url')
        .eq('is_active', true)
    )
      .then(({ data }) => {
        if (!data || data.length === 0) {
          resolveCustomFonts();
          setLoaded(true);
          return;
        }
        const loadPromises = (data as CustomFont[]).map((font) => {
          const face = new FontFace(font.family_name, `url(${font.file_url})`);
          return face.load().then((f) => document.fonts.add(f)).catch(() => {});
        });
        Promise.allSettled(loadPromises).then(() => {
          resolveCustomFonts();
          setLoaded(true);
        });
      })
      .catch(() => {
        resolveCustomFonts(); // Don't block forever on DB errors
      });
  }, [loaded]);

  return null;
}
