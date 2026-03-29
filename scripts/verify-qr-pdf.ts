/**
 * TC3 — QR PDF Verification Harness
 *
 * Standalone script that exercises resolveLayout() → generatePDFBuffer()
 * with mock data containing QR keys. No database, no browser, no order flow.
 *
 * Run: npx tsx scripts/verify-qr-pdf.ts
 */

import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { resolveLayout } from '../src/lib/engine/resolve-layout';
import { buildPersonalisationSnapshot } from '../src/lib/engine/build-snapshot';
import { generatePDFBuffer } from '../src/lib/pdf/generate-pdf';
import type {
  EffectiveTemplateState,
  CustomerFieldValues,
  ProductTemplateSpec,
  EffectiveAssetPlacement,
  PersonalisationSnapshot,
} from '../src/lib/types/schema';

// =============================================================================
// MOCK DATA
// =============================================================================

// 1×1 white PNG as data URI — minimal valid image for background asset
const WHITE_1PX_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVQI12NgAAIABQABNjN9GQAAAAlwSFlzAAAWJQAAFiUBSVIk8AAAAA0lEQVQI12P4z8BQDwAEgAF/pooBPQAAAABJRU5ErkJggg==';

const PRODUCT_SPEC: ProductTemplateSpec = {
  width_mm: 90,
  height_mm: 55,
  bleed_mm: 3,
  dpi: 300,
  orientation: 'landscape',
};

// Front background asset — full-bleed white rectangle
const FRONT_BG_ASSET: EffectiveAssetPlacement = {
  slot_key: 'background',
  side: 'front',
  asset_url: WHITE_1PX_PNG,
  z_index: 0,
  x_mm: 0,
  y_mm: 0,
  width_mm: 90,
  height_mm: 55,
  opacity: 1,
  is_accent_tintable: false,
};

const EFFECTIVE_STATE: EffectiveTemplateState = {
  product_template: PRODUCT_SPEC,
  fields: [],
  zones: [],
  assets: [FRONT_BG_ASSET],
  accent_rules: [],
  default_accent_hex: null,
  typography_presets: {},
};

// =============================================================================
// TEST CASES
// =============================================================================

interface TestCase {
  name: string;
  customerValues: CustomerFieldValues;
  expectBack: boolean;
  expectQrAsset: boolean;
}

const CASES: TestCase[] = [
  {
    name: 'repeater_qr_bg_on',
    customerValues: {
      reverse_header_0: 'Ceremony',
      reverse_body_0: 'St Marys Church, 2:00 PM',
      reverse_vertical_offset_mm: '0',
      reverse_background_enabled: 'true',
      reverse_qr_enabled: 'true',
      reverse_qr_url: 'https://example.com/wedding',
    },
    expectBack: true,
    expectQrAsset: true,
  },
  {
    name: 'repeater_qr_bg_off',
    customerValues: {
      reverse_header_0: 'Reception',
      reverse_body_0: 'The Grand Hall, 6:00 PM',
      reverse_vertical_offset_mm: '0',
      reverse_background_enabled: 'false',
      reverse_qr_enabled: 'true',
      reverse_qr_url: 'https://example.com/rsvp',
    },
    expectBack: true,
    expectQrAsset: true,
  },
  {
    name: 'qr_only_bg_on',
    customerValues: {
      reverse_background_enabled: 'true',
      reverse_qr_enabled: 'true',
      reverse_qr_url: 'https://example.com/details',
    },
    expectBack: true,
    expectQrAsset: true,
  },
  {
    name: 'qr_only_bg_off',
    customerValues: {
      reverse_background_enabled: 'false',
      reverse_qr_enabled: 'true',
      reverse_qr_url: 'https://example.com/map',
    },
    expectBack: true,
    expectQrAsset: true,
  },
  {
    name: 'no_reverse',
    customerValues: {},
    expectBack: false,
    expectQrAsset: false,
  },
];

// =============================================================================
// RUNNER
// =============================================================================

interface CaseResult {
  name: string;
  backPresent: boolean;
  qrAssetPresent: boolean;
  pdfGenerated: boolean;
  pdfBytes: number;
  failures: string[];
}

async function runCase(tc: TestCase): Promise<CaseResult> {
  const failures: string[] = [];

  // 1. Resolve layout
  const resolved = await resolveLayout(EFFECTIVE_STATE, tc.customerValues, '#8B7355');

  const backPresent = !!resolved.back;
  const qrAssets = resolved.back?.assets.filter((a) => a.slot_key === 'reverse_qr') ?? [];
  const qrAssetPresent = qrAssets.length > 0;

  // 2. Assert back page
  if (tc.expectBack && !backPresent) {
    failures.push(`Expected back page but resolved.back is undefined`);
  }
  if (!tc.expectBack && backPresent) {
    failures.push(`Expected no back page but resolved.back exists`);
  }

  // 3. Assert QR asset — exactly one when expected, zero when not
  if (tc.expectQrAsset && qrAssets.length !== 1) {
    failures.push(`Expected exactly 1 QR asset (slot_key='reverse_qr') but found ${qrAssets.length}`);
  }
  if (!tc.expectQrAsset && qrAssets.length > 0) {
    failures.push(`Expected no QR asset but found ${qrAssets.length}`);
  }

  // 4. Build snapshot and generate PDF
  const snapshot = buildPersonalisationSnapshot({
    orderItemId: 'test-item-001',
    layoutTemplateVersion: 1,
    customerFieldValues: tc.customerValues,
    effectiveState: EFFECTIVE_STATE,
    accentColourHex: '#8B7355',
    resolvedLayout: resolved,
    pricing: {
      pricing_template_name: 'Test Pricing',
      currency: 'GBP',
      quantity: 10,
      unit_price_pence: 100,
      line_total_pence: 1000,
    },
  });

  let pdfBytes = 0;
  let pdfGenerated = false;
  try {
    const buffer = await generatePDFBuffer(snapshot as PersonalisationSnapshot);
    pdfBytes = buffer.length;
    pdfGenerated = true;

    if (pdfBytes === 0) {
      failures.push(`PDF buffer is empty (0 bytes)`);
    }

    // Write to test-output
    const outDir = path.join(process.cwd(), 'test-output');
    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, `${tc.name}.pdf`), buffer);
  } catch (err) {
    failures.push(`PDF generation threw: ${err instanceof Error ? err.message : String(err)}`);
  }

  return { name: tc.name, backPresent, qrAssetPresent, pdfGenerated, pdfBytes, failures };
}

async function main() {
  console.log('TC3 QR PDF Verification Harness');
  console.log('================================\n');

  const results: CaseResult[] = [];
  let totalFailures = 0;

  for (const tc of CASES) {
    const result = await runCase(tc);
    results.push(result);
    totalFailures += result.failures.length;

    const backIcon = (result.backPresent === tc.expectBack) ? '✅' : '❌';
    const qrIcon = (result.qrAssetPresent === tc.expectQrAsset) ? '✅' : '❌';
    const pdfIcon = result.pdfGenerated && result.pdfBytes > 0 ? '✅' : '❌';

    console.log(`${result.name}`);
    console.log(`  back page: ${backIcon} (${result.backPresent ? 'yes' : 'no'})`);
    console.log(`  QR asset:  ${qrIcon} (${result.qrAssetPresent ? 'yes' : 'no'})`);
    console.log(`  PDF:       ${pdfIcon} (${result.pdfGenerated ? `${result.pdfBytes} bytes` : 'FAILED'})`);

    if (result.failures.length > 0) {
      for (const f of result.failures) {
        console.log(`  ❌ FAIL: ${f}`);
      }
    }
    console.log('');
  }

  console.log('================================');
  if (totalFailures === 0) {
    console.log(`ALL ${results.length} CASES PASSED`);
    process.exit(0);
  } else {
    console.log(`${totalFailures} ASSERTION(S) FAILED across ${results.length} cases`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Harness crashed:', err);
  process.exit(1);
});
