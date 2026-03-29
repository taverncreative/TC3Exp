/**
 * TC3 — PDF Font Registry
 *
 * Registers local font files for deterministic PDF output.
 * Fonts are stored in public/fonts/ and loaded by file path at build time.
 *
 * Call registerFonts() once before rendering any PDF.
 */

import { Font } from '@react-pdf/renderer';
import path from 'path';

let registered = false;

export function registerFonts() {
  if (registered) return;

  const fontsDir = path.join(process.cwd(), 'public', 'fonts');

  Font.register({
    family: 'Cormorant Garamond',
    fonts: [
      { src: path.join(fontsDir, 'cormorant-garamond-regular.ttf'), fontWeight: 400 },
      { src: path.join(fontsDir, 'cormorant-garamond-medium.ttf'), fontWeight: 500 },
      { src: path.join(fontsDir, 'cormorant-garamond-semibold.ttf'), fontWeight: 600 },
    ],
  });

  Font.register({
    family: 'Montserrat',
    fonts: [
      { src: path.join(fontsDir, 'montserrat-light.ttf'), fontWeight: 300 },
      { src: path.join(fontsDir, 'montserrat-regular.ttf'), fontWeight: 400 },
      { src: path.join(fontsDir, 'montserrat-semibold.ttf'), fontWeight: 600 },
    ],
  });

  // Disable hyphenation for invitation text
  Font.registerHyphenationCallback((word) => [word]);

  registered = true;
}
