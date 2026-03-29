/**
 * TC3 — Artwork Rasteriser
 *
 * Converts a PersonalisationSnapshot into high-resolution PNG buffers
 * suitable for print-ready PDF composition. Uses headless Chromium via
 * Puppeteer to render the HTML produced by render-artwork-html.ts.
 *
 * This is the ONLY file in the codebase that imports or knows about Puppeteer.
 * All browser lifecycle management is encapsulated here.
 *
 * Asset URL normalisation also happens here — render-artwork-html.ts
 * receives only pre-normalised URLs.
 */

import puppeteer, { type Browser } from 'puppeteer';
import { renderArtworkHtml } from './render-artwork-html';
import type {
  PersonalisationSnapshot,
  ResolvedSide,
  ResolvedAsset,
} from '../types/schema';

// =============================================================================
// PUBLIC API
// =============================================================================

export interface RasteriseResult {
  front: Buffer;
  back?: Buffer;
}

/**
 * Rasterise a snapshot's approved artwork to high-res PNG buffers.
 *
 * Renders the front side (always) and back side (if present) as separate
 * full-bleed PNG images at the snapshot's target DPI.
 *
 * Uses a shared browser instance to avoid cold-start overhead on
 * repeated calls. Call `closeBrowserPool()` during graceful shutdown.
 */
export async function rasteriseArtwork(
  snapshot: PersonalisationSnapshot,
): Promise<RasteriseResult> {
  const spec = snapshot.product_template_spec;
  const resolved = snapshot.resolved_layout;
  const dpi = spec.dpi || 300;

  // Page dimensions including bleed, in pixels
  const pageWidthMm = spec.width_mm + spec.bleed_mm * 2;
  const pageHeightMm = spec.height_mm + spec.bleed_mm * 2;
  const pageWidthPx = Math.round((pageWidthMm / 25.4) * dpi);
  const pageHeightPx = Math.round((pageHeightMm / 25.4) * dpi);

  const browser = await acquireBrowser();

  try {
    // Render front
    const frontSide = normaliseSide(resolved.front);
    const frontHtml = renderArtworkHtml(frontSide, spec);
    const front = await screenshotHtml(browser, frontHtml, pageWidthPx, pageHeightPx);

    // Render back (only if content exists)
    let back: Buffer | undefined;
    const hasBack =
      resolved.back &&
      (resolved.back.fields.length > 0 || resolved.back.assets.length > 0);

    if (hasBack && resolved.back) {
      const backSide = normaliseSide(resolved.back);
      const backHtml = renderArtworkHtml(backSide, spec);
      back = await screenshotHtml(browser, backHtml, pageWidthPx, pageHeightPx);
    }

    return { front, back };
  } catch (err) {
    // If the browser crashed or disconnected, discard the pooled instance
    await disposeBrowser();
    throw err;
  }
}

/**
 * Shut down the pooled browser instance. Call during graceful server
 * shutdown or after a batch of PDF generations is complete.
 */
export async function closeBrowserPool(): Promise<void> {
  await disposeBrowser();
}

// =============================================================================
// BROWSER POOL — singleton with lazy init and crash recovery
// =============================================================================

let browserInstance: Browser | null = null;
let browserPromise: Promise<Browser> | null = null;

async function acquireBrowser(): Promise<Browser> {
  // Return existing instance if still connected
  if (browserInstance?.connected) {
    return browserInstance;
  }

  // Avoid concurrent launches — reuse the in-flight promise
  if (browserPromise) {
    return browserPromise;
  }

  browserPromise = launchBrowser().then((b) => {
    browserInstance = b;
    browserPromise = null;

    // Auto-discard on unexpected disconnect (crash, OOM)
    b.on('disconnected', () => {
      if (browserInstance === b) {
        browserInstance = null;
      }
    });

    return b;
  });

  return browserPromise;
}

async function disposeBrowser(): Promise<void> {
  const b = browserInstance;
  browserInstance = null;
  browserPromise = null;
  if (b?.connected) {
    await b.close().catch(() => {});
  }
}

async function launchBrowser(): Promise<Browser> {
  return puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--font-render-hinting=none',
    ],
  });
}

// =============================================================================
// SCREENSHOT
// =============================================================================

async function screenshotHtml(
  browser: Browser,
  html: string,
  widthPx: number,
  heightPx: number,
): Promise<Buffer> {
  const page = await browser.newPage();

  try {
    // Viewport matches exact pixel dimensions — 1 CSS px = 1 output px
    await page.setViewport({
      width: widthPx,
      height: heightPx,
      deviceScaleFactor: 1,
    });

    // Use 'load' — waits for the page and all sub-resources (fonts, images)
    // to finish loading. Both fonts and assets are base64-embedded as data
    // URIs so there are no external network fetches to wait for.
    await page.setContent(html, { waitUntil: 'load', timeout: 30_000 });

    // Wait for custom font faces to be fully ready for text rendering
    await page.evaluate(() => document.fonts.ready);

    const screenshot = await page.screenshot({
      type: 'png',
      fullPage: false,
      omitBackground: false,
    });

    return Buffer.from(screenshot);
  } finally {
    await page.close();
  }
}

// =============================================================================
// ASSET URL NORMALISATION
// =============================================================================

/**
 * Returns a copy of the side with all asset URLs normalised for
 * headless Chromium rendering via page.setContent().
 *
 * - data: URIs pass through unchanged
 * - http/https URLs pass through unchanged (Puppeteer can fetch them)
 * - Relative paths (/uploads/...) are left as-is for now — production
 *   would prepend the app's base URL or convert to data URIs.
 */
function normaliseSide(side: ResolvedSide): ResolvedSide {
  return {
    fields: side.fields,
    assets: side.assets.map(normaliseAssetUrl),
  };
}

function normaliseAssetUrl(asset: ResolvedAsset): ResolvedAsset {
  const url = asset.asset_url;

  // Data URIs and absolute URLs are already usable
  if (url.startsWith('data:') || url.startsWith('http://') || url.startsWith('https://')) {
    return asset;
  }

  return asset;
}
