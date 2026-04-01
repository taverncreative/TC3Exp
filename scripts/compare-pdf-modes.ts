/**
 * TC3 — PDF Mode Comparison Harness (v2 — real artwork)
 *
 * Generates both live-text and flattened PDFs from the same snapshot
 * for side-by-side visual comparison. Uses real SVG artwork from
 * assets-to-upload/ instead of 1x1 placeholder PNGs.
 *
 * Also tests browser pooling by calling rasteriseArtwork twice
 * (the second call should reuse the pooled browser).
 *
 * Run: npx tsx scripts/compare-pdf-modes.ts
 *
 * Outputs to test-output/:
 *   compare-live-text.pdf     — current @react-pdf/renderer composition
 *   compare-flattened.pdf     — rasterised artwork placed as image
 *   compare-front.png         — raw front raster (for inspection)
 *   compare-back.png          — raw back raster (for inspection)
 */

import { readFileSync } from 'fs';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { resolveLayout } from '../src/lib/engine/resolve-layout';
import { buildPersonalisationSnapshot } from '../src/lib/engine/build-snapshot';
import { generatePDFBuffer } from '../src/lib/pdf/generate-pdf';
import { rasteriseArtwork, closeBrowserPool } from '../src/lib/pdf/rasterise-artwork';
import type {
  EffectiveTemplateState,
  CustomerFieldValues,
  ProductTemplateSpec,
  EffectiveFieldDefinition,
  EffectiveAssetPlacement,
  TypographyPresetSnapshot,
  PersonalisationSnapshot,
} from '../src/lib/types/schema';

// =============================================================================
// REAL ARTWORK — SVG files from assets-to-upload/ as data URIs
// =============================================================================

function svgToDataUri(filename: string): string {
  const filePath = path.join(process.cwd(), 'assets-to-upload', filename);
  const svg = readFileSync(filePath, 'utf-8');
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

const BG_URI = svgToDataUri('background.svg');
const TOP_DECO_URI = svgToDataUri('top-decoration.svg');
const BOTTOM_DECO_URI = svgToDataUri('bottom-decoration.svg');

// =============================================================================
// TEST DATA — uses TC3's actual fonts (Cormorant Garamond + Montserrat)
// =============================================================================

const SPEC: ProductTemplateSpec = {
  width_mm: 148,
  height_mm: 210,
  bleed_mm: 3,
  dpi: 300,
  orientation: 'portrait',
};

const ACCENT_HEX = '#9CAF88'; // Sage Green

// Typography presets — matching TC3's registered fonts
const TYPO_NAMES: TypographyPresetSnapshot = {
  id: 'tp-names',
  name: 'Names Display',
  font_family: 'Cormorant Garamond',
  font_weight: 600,
  font_style: 'normal',
  font_size_pt: 32,
  line_height_ratio: 1.2,
  letter_spacing_em: 0.04,
  text_transform: 'none',
  text_align: 'center',
  color_hex: '#1a1a1a',
};

const TYPO_CONNECTOR: TypographyPresetSnapshot = {
  id: 'tp-conn',
  name: 'Connector',
  font_family: 'Cormorant Garamond',
  font_weight: 400,
  font_style: 'italic',
  font_size_pt: 20,
  line_height_ratio: 1.2,
  letter_spacing_em: 0,
  text_transform: 'none',
  text_align: 'center',
  color_hex: '#1a1a1a',
};

const TYPO_HEADING: TypographyPresetSnapshot = {
  id: 'tp-heading',
  name: 'Heading Serif',
  font_family: 'Cormorant Garamond',
  font_weight: 500,
  font_style: 'normal',
  font_size_pt: 12,
  line_height_ratio: 1.4,
  letter_spacing_em: 0.12,
  text_transform: 'uppercase',
  text_align: 'center',
  color_hex: '#2d2926',
};

const TYPO_BODY: TypographyPresetSnapshot = {
  id: 'tp-body',
  name: 'Body Serif',
  font_family: 'Cormorant Garamond',
  font_weight: 400,
  font_style: 'normal',
  font_size_pt: 10,
  line_height_ratio: 1.5,
  letter_spacing_em: 0.06,
  text_transform: 'none',
  text_align: 'center',
  color_hex: '#2d2926',
};

const TYPO_DETAIL: TypographyPresetSnapshot = {
  id: 'tp-detail',
  name: 'Detail Sans',
  font_family: 'Montserrat',
  font_weight: 300,
  font_style: 'normal',
  font_size_pt: 7.5,
  line_height_ratio: 1.5,
  letter_spacing_em: 0.1,
  text_transform: 'uppercase',
  text_align: 'center',
  color_hex: '#666666',
};

// Fields — front side
const FIELDS: EffectiveFieldDefinition[] = [
  {
    field_key: 'couple_names',
    label: 'Names',
    side: 'front',
    section: 'main',
    field_type: 'paired_names',
    placeholder: null,
    default_value: null,
    max_characters: 30,
    max_lines: null,
    is_required: true,
    sort_order: 1,
    typography: TYPO_NAMES,
    y_position_mm: 70,
    x_center_mm: null,
    width_pct: 85,
    is_accent_colored: true,
    connector_is_accent_colored: false,
    min_font_size_pt: 18,
    max_font_size_pt: null,
    names_connector: '&',
    connector_typography: TYPO_CONNECTOR,
    connector_font_size_pt: null,
    names_line_spacing_mm: -5,
    names_on_one_line: false,
    stroke_weight_px: 0,
    display_format: null,
    is_hidden: false,
    is_removed: false,
  },
  {
    field_key: 'event_date',
    label: 'Date',
    side: 'front',
    section: 'main',
    field_type: 'date',
    placeholder: null,
    default_value: null,
    max_characters: null,
    max_lines: null,
    is_required: true,
    sort_order: 2,
    typography: TYPO_HEADING,
    y_position_mm: 115,
    x_center_mm: null,
    width_pct: 70,
    is_accent_colored: false,
    connector_is_accent_colored: false,
    min_font_size_pt: 9,
    max_font_size_pt: null,
    names_connector: null,
    connector_typography: null,
    connector_font_size_pt: null,
    names_line_spacing_mm: null,
    names_on_one_line: false,
    stroke_weight_px: 0,
    display_format: 'D MMMM YYYY',
    is_hidden: false,
    is_removed: false,
  },
  {
    field_key: 'venue_name',
    label: 'Venue',
    side: 'front',
    section: 'main',
    field_type: 'text',
    placeholder: 'Venue name',
    default_value: null,
    max_characters: 60,
    max_lines: null,
    is_required: true,
    sort_order: 3,
    typography: TYPO_HEADING,
    y_position_mm: 130,
    x_center_mm: null,
    width_pct: 75,
    is_accent_colored: false,
    connector_is_accent_colored: false,
    min_font_size_pt: 8,
    max_font_size_pt: null,
    names_connector: null,
    connector_typography: null,
    connector_font_size_pt: null,
    names_line_spacing_mm: null,
    names_on_one_line: false,
    stroke_weight_px: 0,
    display_format: null,
    is_hidden: false,
    is_removed: false,
  },
  {
    field_key: 'venue_address',
    label: 'Venue Address',
    side: 'front',
    section: 'main',
    field_type: 'textarea',
    placeholder: 'Venue address',
    default_value: null,
    max_characters: 120,
    max_lines: 3,
    is_required: true,
    sort_order: 4,
    typography: TYPO_BODY,
    y_position_mm: 145,
    x_center_mm: null,
    width_pct: 70,
    is_accent_colored: false,
    connector_is_accent_colored: false,
    min_font_size_pt: 7,
    max_font_size_pt: null,
    names_connector: null,
    connector_typography: null,
    connector_font_size_pt: null,
    names_line_spacing_mm: null,
    names_on_one_line: false,
    stroke_weight_px: 0,
    display_format: null,
    is_hidden: false,
    is_removed: false,
  },
  {
    field_key: 'rsvp_text',
    label: 'RSVP',
    side: 'front',
    section: 'main',
    field_type: 'text',
    placeholder: 'RSVP by 1st May 2027',
    default_value: null,
    max_characters: 60,
    max_lines: null,
    is_required: false,
    sort_order: 5,
    typography: TYPO_DETAIL,
    y_position_mm: 165,
    x_center_mm: null,
    width_pct: 65,
    is_accent_colored: false,
    connector_is_accent_colored: false,
    min_font_size_pt: 6,
    max_font_size_pt: null,
    names_connector: null,
    connector_typography: null,
    connector_font_size_pt: null,
    names_line_spacing_mm: null,
    names_on_one_line: false,
    stroke_weight_px: 0,
    display_format: null,
    is_hidden: false,
    is_removed: false,
  },
];

// Real artwork assets — three layers matching the Botanical Garden design
const ASSETS: EffectiveAssetPlacement[] = [
  {
    slot_key: 'background',
    side: 'front',
    asset_url: BG_URI,
    z_index: -10,
    x_mm: 0,
    y_mm: 0,
    width_mm: 148,
    height_mm: 210,
    opacity: 1,
    is_accent_tintable: false,
  },
  {
    slot_key: 'top_decoration',
    side: 'front',
    asset_url: TOP_DECO_URI,
    z_index: -5,
    x_mm: 0,
    y_mm: 0,
    width_mm: 148,
    height_mm: 50,
    opacity: 1,
    is_accent_tintable: true,
  },
  {
    slot_key: 'bottom_decoration',
    side: 'front',
    asset_url: BOTTOM_DECO_URI,
    z_index: -5,
    x_mm: 0,
    y_mm: 170,
    width_mm: 148,
    height_mm: 40,
    opacity: 0.8,
    is_accent_tintable: true,
  },
];

const CUSTOMER_VALUES: CustomerFieldValues = {
  couple_names: { name1: 'Charlotte', name2: 'William', connector: '&' },
  event_date: '2027-06-21',
  venue_name: 'Kew Gardens Orangery',
  venue_address: 'Royal Botanic Gardens\nKew, Richmond TW9 3AE',
  rsvp_text: 'RSVP by 1st May 2027',
  // Reverse side content
  reverse_header_0: 'Ceremony',
  reverse_body_0: 'The Nash Conservatory, 2:00 PM',
  reverse_header_1: 'Reception',
  reverse_body_1: 'The Orangery, 4:00 PM\nDinner & dancing to follow',
  reverse_vertical_offset_mm: '0',
  reverse_background_enabled: 'true',
  reverse_qr_enabled: 'true',
  reverse_qr_url: 'https://example.com/charlotte-and-william',
};

const EFFECTIVE_STATE: EffectiveTemplateState = {
  product_template: SPEC,
  fields: FIELDS,
  zones: [],
  assets: ASSETS,
  accent_rules: [],
  default_accent_hex: ACCENT_HEX,
  typography_presets: {
    'tp-names': TYPO_NAMES,
    'tp-conn': TYPO_CONNECTOR,
    'tp-heading': TYPO_HEADING,
    'tp-body': TYPO_BODY,
    'tp-detail': TYPO_DETAIL,
  },
};

// =============================================================================
// RUNNER
// =============================================================================

async function main() {
  console.log('TC3 PDF Mode Comparison (v2 — real artwork)');
  console.log('============================================\n');

  const outDir = path.join(process.cwd(), 'test-output');
  await mkdir(outDir, { recursive: true });

  // 1. Resolve layout
  console.log('1. Resolving layout...');
  const resolved = await resolveLayout(EFFECTIVE_STATE, CUSTOMER_VALUES, ACCENT_HEX);
  console.log(`   Front: ${resolved.front.fields.length} fields, ${resolved.front.assets.length} assets`);
  console.log(`   Back:  ${resolved.back ? `${resolved.back.fields.length} fields, ${resolved.back.assets.length} assets` : 'none'}`);

  // 2. Build snapshot
  console.log('\n2. Building snapshot...');
  const snapshot = buildPersonalisationSnapshot({
    orderItemId: 'compare-test-001',
    layoutTemplateVersion: 1,
    customerFieldValues: CUSTOMER_VALUES,
    effectiveState: EFFECTIVE_STATE,
    accentColourHex: ACCENT_HEX,
    resolvedLayout: resolved,
    pricing: {
      pricing_template_name: 'Standard A5',
      currency: 'GBP',
      quantity: 50,
      unit_price_pence: 220,
      line_total_pence: 11000,
    },
  }) as PersonalisationSnapshot;

  // 3. Generate live-text PDF
  console.log('\n3. Generating live-text PDF...');
  const liveTextStart = Date.now();
  const liveTextBuffer = await generatePDFBuffer(snapshot, 'live-text');
  const liveTextMs = Date.now() - liveTextStart;
  await writeFile(path.join(outDir, 'compare-live-text.pdf'), liveTextBuffer);
  console.log(`   Done: ${(liveTextBuffer.length / 1024).toFixed(1)} KB (${liveTextMs}ms)`);

  // 4. Generate flattened PDF (first call — cold start)
  console.log('\n4. Generating flattened PDF (cold start)...');
  const flatStart1 = Date.now();
  const flatBuffer = await generatePDFBuffer(snapshot, 'flattened');
  const flatMs1 = Date.now() - flatStart1;
  await writeFile(path.join(outDir, 'compare-flattened.pdf'), flatBuffer);
  console.log(`   Done: ${(flatBuffer.length / 1024).toFixed(1)} KB (${flatMs1}ms)`);

  // 5. Generate flattened PDF again (pooled — should be faster)
  console.log('\n5. Generating flattened PDF (pooled browser)...');
  const flatStart2 = Date.now();
  const flatBuffer2 = await generatePDFBuffer(snapshot, 'flattened');
  const flatMs2 = Date.now() - flatStart2;
  await writeFile(path.join(outDir, 'compare-flattened-pooled.pdf'), flatBuffer2);
  console.log(`   Done: ${(flatBuffer2.length / 1024).toFixed(1)} KB (${flatMs2}ms)`);

  // 6. Save raw rasterised PNGs for visual inspection
  console.log('\n6. Saving raw rasterised PNGs...');
  const rasterResult = await rasteriseArtwork(snapshot);
  await writeFile(path.join(outDir, 'compare-front.png'), rasterResult.front);
  console.log(`   Front PNG: ${(rasterResult.front.length / 1024).toFixed(1)} KB`);
  if (rasterResult.back) {
    await writeFile(path.join(outDir, 'compare-back.png'), rasterResult.back);
    console.log(`   Back PNG:  ${(rasterResult.back.length / 1024).toFixed(1)} KB`);
  }

  // 7. Clean up browser pool
  await closeBrowserPool();

  // Summary
  console.log('\n============================================');
  console.log('COMPARISON SUMMARY');
  console.log('============================================');
  console.log(`Live-text PDF:        ${(liveTextBuffer.length / 1024).toFixed(1)} KB  (${liveTextMs}ms)`);
  console.log(`Flattened (cold):     ${(flatBuffer.length / 1024).toFixed(1)} KB  (${flatMs1}ms)`);
  console.log(`Flattened (pooled):   ${(flatBuffer2.length / 1024).toFixed(1)} KB  (${flatMs2}ms)`);
  console.log(`Pool speedup:         ${((1 - flatMs2 / flatMs1) * 100).toFixed(0)}% faster`);
  console.log(`Front PNG:            ${(rasterResult.front.length / 1024).toFixed(1)} KB`);
  if (rasterResult.back) {
    console.log(`Back PNG:             ${(rasterResult.back.length / 1024).toFixed(1)} KB`);
  }
  console.log(`\nAssets: background.svg + top-decoration.svg + bottom-decoration.svg`);
  console.log(`Output: ${outDir}`);
}

main().catch((err) => {
  console.error('Comparison failed:', err);
  process.exit(1);
});
