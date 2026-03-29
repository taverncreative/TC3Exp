/**
 * TC3 — Concertina Layout Verification Harness
 *
 * End-to-end: resolveConcertinaLayout() → buildPersonalisationSnapshot()
 * → generatePDFBuffer() with EffectiveTemplateState from seed data.
 *
 * Injects code-referenced typography presets (timeline, RSVP) that the
 * merge engine skips because no DB field references them.
 *
 * Run: mkdir -p test-output && npx tsx scripts/verify-concertina.ts
 */

import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { buildEffectiveTemplateState } from '../src/lib/engine/merge-overrides';
import { resolveConcertinaLayout } from '../src/lib/engine/resolve-concertina-layout';
import { buildPersonalisationSnapshot } from '../src/lib/engine/build-snapshot';
import { generatePDFBuffer } from '../src/lib/pdf/generate-pdf';
import { PANELS, TIMELINE_CONFIG, RSVP_CONFIG } from '../src/lib/engine/concertina-config';
import {
  concertinaProductTemplate,
  concertinaTypographyPresets,
  concertinaLayoutTemplateFields,
  concertinaLayoutTemplateZones,
  concertinaAccentRules,
  concertinaAssetSlots,
  concertinaPlacedAssets,
  concertinaFieldOverrides,
  concertinaZoneOverrides,
} from '../src/lib/demo/concertina-seed-data';
import type {
  CustomerFieldValues,
  EffectiveTemplateState,
  PersonalisationSnapshot,
  ResolvedField,
  ResolvedAsset,
} from '../src/lib/types/schema';

// =============================================================================
// CONSTANTS
// =============================================================================

const ACCENT_HEX = '#6B8E6B'; // sage green
const CARD_WIDTH = 148;
const CARD_HEIGHT = 420;

const PANEL_3 = PANELS[2]; // 210-315, safe 215-310
const PANEL_4 = PANELS[3]; // 315-420, safe 320-415

// 1×1 white PNG data URI — minimal valid image for background asset
const WHITE_1PX_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVQI12NgAAIABQABNjN9GQAAAAlwSFlzAAAWJQAAFiUBSVIk8AAAAA0lEQVQI12P4z8BQDwAEgAF/pooBPQAAAABJRU5ErkJggg==';

// =============================================================================
// BUILD EFFECTIVE STATE — with code-referenced presets injected
// =============================================================================

// Override placeholder background with real data URI for PDF rendering
const placedAssetsWithImage = concertinaPlacedAssets.map((pa) => ({
  ...pa,
  asset_url: pa.asset_slot_id === 'slot-cc-background'
    ? WHITE_1PX_PNG
    : pa.asset_url,
}));

// Build base state via merge engine (gets field-referenced presets)
const baseState = buildEffectiveTemplateState({
  productTemplate: concertinaProductTemplate,
  baseFields: concertinaLayoutTemplateFields,
  baseZones: concertinaLayoutTemplateZones,
  baseAssetSlots: concertinaAssetSlots,
  baseAccentRules: concertinaAccentRules,
  fieldOverrides: concertinaFieldOverrides,
  zoneOverrides: concertinaZoneOverrides,
  placedAssets: placedAssetsWithImage,
  typographyPresets: concertinaTypographyPresets,
  defaultAccentSwatch: null,
});

// Code-referenced preset names that the resolver looks up by name (not ID).
// The merge engine now includes ALL presets, so no injection is needed —
// we just verify they're present in the snapshot.
const CODE_REFERENCED_PRESET_NAMES = [
  TIMELINE_CONFIG.typography.titlePresetName,
  TIMELINE_CONFIG.typography.timePresetName,
  RSVP_CONFIG.typography.bodyPresetName,
  RSVP_CONFIG.typography.tickPresetName,
  RSVP_CONFIG.typography.returnAddressPresetName,
];

const EFFECTIVE_STATE: EffectiveTemplateState = baseState;

// Verify all expected presets are present (by name)
const allPresetNames = new Set(
  Object.values(EFFECTIVE_STATE.typography_presets).map((p) => p.name),
);
const missingPresets = CODE_REFERENCED_PRESET_NAMES.filter((name) => !allPresetNames.has(name));
if (missingPresets.length > 0) {
  console.error(`FATAL: Missing presets by name: ${missingPresets.join(', ')}`);
  process.exit(1);
}

// =============================================================================
// TEST CASES
// =============================================================================

interface TestCase {
  name: string;
  description: string;
  customerValues: CustomerFieldValues;
  /** Minimum expected field count (catches silent skips) */
  minFields: number;
  expectTimeline: boolean;
  expectRsvp: boolean;
  expectQr: boolean;
}

function baseValues(): CustomerFieldValues {
  return {
    couple_names: { name1: 'Alice', name2: 'James', connector: '&' },
    event_date: '2027-06-15',
    venue_name: 'The Orangery',
    venue_address: '123 Garden Lane\nCotswolds, GL7 1AB',
    wording_heading: 'Together with their families',
    wording_body: 'Alice Smith and James Brown\nrequest the pleasure of your company\nat their wedding celebration',
    guest_info_heading: 'Guest Information',
    guest_info_col1: 'Please let us know of any\ndietary requirements',
    guest_info_col2: 'Free parking is available\nat the venue',
    rsvp_heading: 'RSVP',
    rsvp_date: 'Please respond by 1st May 2027',
  };
}

function timelineEvents(count: number, maxLength: boolean): CustomerFieldValues {
  const shortEvents = [
    { title: 'Ceremony', time: '2:00 PM', icon: 'church' },
    { title: 'Drinks', time: '3:00 PM', icon: 'champagne' },
    { title: 'Dinner', time: '5:00 PM', icon: 'dinner' },
    { title: 'Dancing', time: '8:00 PM', icon: 'dancing' },
    { title: 'Cake', time: '9:00 PM', icon: 'cake' },
    { title: 'Music', time: '9:30 PM', icon: 'music' },
    { title: 'Fireworks', time: '10:00 PM', icon: 'fireworks' },
    { title: 'Carriages', time: '11:00 PM', icon: 'car' },
  ];
  const longEvents = [
    { title: 'Ceremony at the Old Chapel Gar', time: '2:00 PM', icon: 'church' },
    { title: 'Champagne Reception & Canapes', time: '3:00 PM', icon: 'champagne' },
    { title: 'Wedding Breakfast & Speeches!', time: '5:00 PM', icon: 'dinner' },
    { title: 'Evening Entertainment Begins!', time: '7:30 PM', icon: 'dancing' },
    { title: 'Cutting of the Wedding Cake!!', time: '9:00 PM', icon: 'cake' },
    { title: 'Live Band & First Dance Time!', time: '9:30 PM', icon: 'music' },
    { title: 'Fireworks Display on the Lawn!', time: '10:00 PM', icon: 'fireworks' },
    { title: 'Carriages & Farewell Drinks!!', time: '11:00 PM', icon: 'car' },
  ];
  const events = maxLength ? longEvents : shortEvents;
  const values: CustomerFieldValues = {};
  for (let i = 0; i < count; i++) {
    values[`timeline_title_${i}`] = events[i].title;
    values[`timeline_time_${i}`] = events[i].time;
    values[`timeline_icon_${i}`] = events[i].icon;
  }
  return values;
}

function rsvpOnline(url: string): CustomerFieldValues {
  return {
    rsvp_mode: 'online',
    rsvp_url: url,
  };
}

function rsvpPostcard(optionCount: number, longAddress: boolean): CustomerFieldValues {
  const options = [
    'Joyfully accepts',
    'Regretfully declines',
    'Accepts with dietary requirements',
    'Will attend evening reception only',
  ];
  const values: CustomerFieldValues = {
    rsvp_mode: 'postcard',
  };
  for (let i = 0; i < optionCount; i++) {
    values[`rsvp_option_${i}`] = options[i];
  }
  values['rsvp_return_address'] = longAddress
    ? 'Mr & Mrs J. Brown\n42 Wisteria Lane\nChipping Norton\nOxfordshire OX7 5AA\nUnited Kingdom'
    : 'The Smiths\n42 Wisteria Lane\nOX7 5AA';
  return values;
}

const CASES: TestCase[] = [
  {
    name: 'concertina-min-timeline',
    description: '3 events, short text, RSVP online',
    customerValues: {
      ...baseValues(),
      ...timelineEvents(3, false),
      ...rsvpOnline('https://example.com/rsvp'),
    },
    // 6 DB fields (panel 1+2 only) + 6 timeline (3×title+time) + 1 RSVP label = 13
    minFields: 13,
    expectTimeline: true,
    expectRsvp: true,
    expectQr: true,
  },
  {
    name: 'concertina-max-timeline',
    description: '8 events, max length titles, RSVP online',
    customerValues: {
      ...baseValues(),
      ...timelineEvents(8, true),
      ...rsvpOnline('https://example.com/rsvp'),
    },
    // 6 DB fields (panel 1+2 only) + 16 timeline (8×title+time) + 1 RSVP label = 23
    minFields: 23,
    expectTimeline: true,
    expectRsvp: true,
    expectQr: true,
  },
  {
    name: 'concertina-rsvp-online',
    description: '5 events, RSVP online with long URL',
    customerValues: {
      ...baseValues(),
      ...timelineEvents(5, false),
      ...rsvpOnline('https://www.example-wedding-website.com/rsvp-for-alice-and-james-2027'),
    },
    // 6 DB + 10 timeline + 1 label = 17
    minFields: 17,
    expectTimeline: true,
    expectRsvp: true,
    expectQr: true,
  },
  {
    name: 'concertina-rsvp-postcard',
    description: '5 events, RSVP postcard max options, long return address',
    customerValues: {
      ...baseValues(),
      ...timelineEvents(5, false),
      ...rsvpPostcard(4, true),
    },
    // 6 DB + 10 timeline + 4 options + 1 name line + 1 return addr = 22
    minFields: 22,
    expectTimeline: true,
    expectRsvp: true,
    expectQr: false,
  },
  {
    name: 'concertina-stress',
    description: 'Long names, long venue, max text everywhere, 8 events, postcard',
    customerValues: {
      couple_names: {
        name1: 'Alexandria Evangeline',
        name2: 'Christopher Benjamin',
        connector: '&',
      },
      event_date: '2027-09-25',
      venue_name: 'The Grand Orangery at Blenheim Palace Estate Gardens',
      venue_address: 'Woodstock, Oxfordshire, OX20 1PP\nUnited Kingdom of Great Britain',
      wording_heading: 'Together with their beloved families and dearest friends',
      wording_body: 'Mr and Mrs Richard Smith\nand Mr and Mrs David Brown\nrequest the honour of your presence\nat the marriage of their children\nAlexandria Evangeline and Christopher Benjamin\non Saturday, the twenty-fifth of September\ntwo thousand and twenty-seven\nat half past two in the afternoon',
      guest_info_heading: 'Important Guest Information',
      guest_info_col1: 'Please inform us of any\ndietary requirements or\nallergies by 1st August',
      guest_info_col2: 'Complimentary parking is\navailable at the venue.\nShuttle service from town.',
      rsvp_heading: 'Répondez s\'il vous plaît',
      rsvp_date: 'Kindly respond by the first of August two thousand and twenty-seven',
      ...timelineEvents(8, true),
      ...rsvpPostcard(4, true),
    },
    // 6 DB + 16 timeline + 4 options + 1 name + 1 return = 28
    minFields: 28,
    expectTimeline: true,
    expectRsvp: true,
    expectQr: false,
  },
];

// =============================================================================
// ASSERTIONS
// =============================================================================

function assertNoNaN(fields: ResolvedField[], assets: ResolvedAsset[], caseName: string): string[] {
  const failures: string[] = [];
  for (const f of fields) {
    if (isNaN(f.resolved_x_mm)) failures.push(`field ${f.field_key} NaN resolved_x_mm`);
    if (isNaN(f.resolved_y_mm)) failures.push(`field ${f.field_key} NaN resolved_y_mm`);
    if (isNaN(f.resolved_width_mm)) failures.push(`field ${f.field_key} NaN resolved_width_mm`);
    if (isNaN(f.resolved_font_size_pt)) failures.push(`field ${f.field_key} NaN resolved_font_size_pt`);
    if (f.resolved_x_mm === undefined) failures.push(`field ${f.field_key} undefined resolved_x_mm`);
    if (f.resolved_y_mm === undefined) failures.push(`field ${f.field_key} undefined resolved_y_mm`);
  }
  for (const a of assets) {
    if (isNaN(a.resolved_x_mm)) failures.push(`asset ${a.slot_key} NaN resolved_x_mm`);
    if (isNaN(a.resolved_y_mm)) failures.push(`asset ${a.slot_key} NaN resolved_y_mm`);
    if (isNaN(a.resolved_width_mm)) failures.push(`asset ${a.slot_key} NaN resolved_width_mm`);
    if (isNaN(a.resolved_height_mm)) failures.push(`asset ${a.slot_key} NaN resolved_height_mm`);
  }
  return failures;
}

function assertFieldCount(fields: ResolvedField[], minCount: number): string[] {
  if (fields.length < minCount) {
    return [`expected >= ${minCount} fields, got ${fields.length} (timeline/RSVP may have been silently skipped)`];
  }
  return [];
}

function assertTimelinePresent(fields: ResolvedField[], expected: boolean): string[] {
  const count = fields.filter((f) => f.field_key.startsWith('timeline_')).length;
  if (expected && count === 0) {
    return ['expected timeline fields but found 0 (preset guard may have skipped)'];
  }
  if (!expected && count > 0) {
    return [`expected no timeline fields but found ${count}`];
  }
  return [];
}

function assertRsvpPresent(fields: ResolvedField[], expected: boolean): string[] {
  const count = fields.filter((f) => f.field_key.startsWith('panel_4_')).length;
  if (expected && count === 0) {
    return ['expected RSVP fields but found 0 (preset guard may have skipped)'];
  }
  if (!expected && count > 0) {
    return [`expected no RSVP fields but found ${count}`];
  }
  return [];
}

function assertQrPresent(assets: ResolvedAsset[], expected: boolean): string[] {
  const qr = assets.filter((a) => a.slot_key === 'panel_4_qr');
  if (expected && qr.length === 0) {
    return ['expected QR asset (panel_4_qr) but found none'];
  }
  if (!expected && qr.length > 0) {
    return [`expected no QR asset but found ${qr.length}`];
  }
  // Verify QR has valid data URI
  if (expected && qr.length > 0 && !qr[0].asset_url.startsWith('data:')) {
    return [`QR asset_url is not a data URI: ${qr[0].asset_url.slice(0, 40)}`];
  }
  return [];
}

function assertTimelineInPanel(fields: ResolvedField[]): string[] {
  const failures: string[] = [];
  const tl = fields.filter((f) => f.field_key.startsWith('timeline_'));
  for (const f of tl) {
    if (f.resolved_y_mm < PANEL_3.safe_top_mm) {
      failures.push(`${f.field_key} y=${f.resolved_y_mm}mm < panel 3 safe top (${PANEL_3.safe_top_mm}mm)`);
    }
    if (f.resolved_y_mm > PANEL_3.safe_bottom_mm) {
      failures.push(`${f.field_key} y=${f.resolved_y_mm}mm > panel 3 safe bottom (${PANEL_3.safe_bottom_mm}mm)`);
    }
  }
  return failures;
}

function assertRsvpInPanel(fields: ResolvedField[], assets: ResolvedAsset[]): string[] {
  const failures: string[] = [];

  const rsvpFields = fields.filter((f) => f.field_key.startsWith('panel_4_'));
  const rsvpAssets = assets.filter((a) =>
    a.slot_key.startsWith('panel_4_') &&
    !a.slot_key.includes('perforation') &&
    !a.slot_key.includes('stamp'),
  );

  for (const f of rsvpFields) {
    if (f.resolved_y_mm < PANEL_4.safe_top_mm - 1) {
      failures.push(`${f.field_key} y=${f.resolved_y_mm}mm < panel 4 safe top (${PANEL_4.safe_top_mm}mm)`);
    }
    if (f.resolved_y_mm > PANEL_4.safe_bottom_mm) {
      failures.push(`${f.field_key} y=${f.resolved_y_mm}mm > panel 4 safe bottom (${PANEL_4.safe_bottom_mm}mm)`);
    }
    // Must not cross fold boundary
    if (f.resolved_y_mm < PANEL_4.y_start_mm) {
      failures.push(`${f.field_key} y=${f.resolved_y_mm}mm crosses fold at ${PANEL_4.y_start_mm}mm`);
    }
  }

  for (const a of rsvpAssets) {
    if (a.resolved_y_mm < PANEL_4.safe_top_mm - 1) {
      failures.push(`${a.slot_key} y=${a.resolved_y_mm}mm < panel 4 safe top`);
    }
    const bottom = a.resolved_y_mm + a.resolved_height_mm;
    if (bottom > PANEL_4.safe_bottom_mm + 1) {
      failures.push(`${a.slot_key} bottom=${bottom.toFixed(1)}mm > panel 4 safe bottom (${PANEL_4.safe_bottom_mm}mm)`);
    }
  }

  return failures;
}

function assertDimensions(): string[] {
  const spec = EFFECTIVE_STATE.product_template;
  const failures: string[] = [];
  if (spec.width_mm !== CARD_WIDTH) failures.push(`width=${spec.width_mm}mm expected ${CARD_WIDTH}mm`);
  if (spec.height_mm !== CARD_HEIGHT) failures.push(`height=${spec.height_mm}mm expected ${CARD_HEIGHT}mm`);
  return failures;
}

// =============================================================================
// LOGGING
// =============================================================================

function logDetails(fields: ResolvedField[], assets: ResolvedAsset[]): void {
  console.log(`    fields: ${fields.length}  assets: ${assets.length}`);

  // Timeline first + last title
  const titles = fields
    .filter((f) => f.field_key.startsWith('timeline_title_'))
    .sort((a, b) => a.resolved_y_mm - b.resolved_y_mm);
  if (titles.length > 0) {
    console.log(`    timeline first:  ${titles[0].field_key} y=${titles[0].resolved_y_mm}mm`);
    console.log(`    timeline last:   ${titles[titles.length - 1].field_key} y=${titles[titles.length - 1].resolved_y_mm}mm`);
  }

  // QR position
  const qr = assets.find((a) => a.slot_key === 'panel_4_qr');
  if (qr) {
    console.log(`    QR:              x=${qr.resolved_x_mm}mm y=${qr.resolved_y_mm}mm (${qr.resolved_width_mm}×${qr.resolved_height_mm}mm)`);
  }

  // Lowest field y
  if (fields.length > 0) {
    const lowest = fields.reduce((a, b) => a.resolved_y_mm > b.resolved_y_mm ? a : b);
    console.log(`    lowest field:    ${lowest.field_key} y=${lowest.resolved_y_mm}mm`);
  }

  // Lowest RSVP element (field or asset bottom edge)
  const rsvpFields = fields.filter((f) => f.field_key.startsWith('panel_4_'));
  const rsvpAssets = assets.filter((a) =>
    a.slot_key.startsWith('panel_4_') && !a.slot_key.includes('perforation'),
  );
  const allBottoms = [
    ...rsvpFields.map((f) => ({ key: f.field_key, y: f.resolved_y_mm })),
    ...rsvpAssets.map((a) => ({ key: a.slot_key, y: a.resolved_y_mm + a.resolved_height_mm })),
  ];
  if (allBottoms.length > 0) {
    const lowest = allBottoms.sort((a, b) => b.y - a.y)[0];
    console.log(`    lowest RSVP:     ${lowest.key} y=${lowest.y.toFixed(1)}mm (safe_bottom=${PANEL_4.safe_bottom_mm}mm)`);
  }
}

// =============================================================================
// RUNNER
// =============================================================================

interface CaseResult {
  name: string;
  fieldCount: number;
  assetCount: number;
  pdfGenerated: boolean;
  pdfBytes: number;
  failures: string[];
  error: string | null;
}

async function runCase(tc: TestCase): Promise<CaseResult> {
  const result: CaseResult = {
    name: tc.name,
    fieldCount: 0,
    assetCount: 0,
    pdfGenerated: false,
    pdfBytes: 0,
    failures: [],
    error: null,
  };

  try {
    // 1. Resolve layout
    const resolved = await resolveConcertinaLayout(
      EFFECTIVE_STATE,
      tc.customerValues,
      ACCENT_HEX,
    );

    if (!resolved.front) {
      result.failures.push('resolved.front is missing');
      return result;
    }

    const fields = resolved.front.fields;
    const assets = resolved.front.assets;
    result.fieldCount = fields.length;
    result.assetCount = assets.length;

    // 2. Log positions
    logDetails(fields, assets);

    // 3. Assertions
    result.failures.push(...assertDimensions());
    result.failures.push(...assertNoNaN(fields, assets, tc.name));
    result.failures.push(...assertFieldCount(fields, tc.minFields));
    result.failures.push(...assertTimelinePresent(fields, tc.expectTimeline));
    result.failures.push(...assertRsvpPresent(fields, tc.expectRsvp));
    result.failures.push(...assertQrPresent(assets, tc.expectQr));
    result.failures.push(...assertTimelineInPanel(fields));
    result.failures.push(...assertRsvpInPanel(fields, assets));

    // 4. Build snapshot
    const snapshot = buildPersonalisationSnapshot({
      orderItemId: `test-${tc.name}`,
      layoutTemplateVersion: 1,
      customerFieldValues: tc.customerValues,
      effectiveState: EFFECTIVE_STATE,
      accentColourHex: ACCENT_HEX,
      resolvedLayout: resolved,
      pricing: {
        pricing_template_name: 'Standard Concertina Pricing',
        currency: 'GBP',
        quantity: 50,
        unit_price_pence: 350,
        line_total_pence: 17500,
      },
    });

    // 5. Generate PDF (live-text mode — no Puppeteer dependency)
    const buffer = await generatePDFBuffer(
      snapshot as PersonalisationSnapshot,
      'live-text',
    );
    result.pdfBytes = buffer.length;
    result.pdfGenerated = true;

    if (result.pdfBytes === 0) {
      result.failures.push('PDF buffer is empty (0 bytes)');
    }

    // 6. Write PDF to test-output
    const outDir = path.join(process.cwd(), 'test-output');
    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, `${tc.name}.pdf`), buffer);
  } catch (err) {
    result.error = err instanceof Error ? err.message : String(err);
  }

  return result;
}

async function main() {
  console.log('TC3 Concertina Verification Harness');
  console.log('====================================');
  console.log(`Presets loaded: ${Object.keys(EFFECTIVE_STATE.typography_presets).length}`);
  console.log(`Fields in state: ${EFFECTIVE_STATE.fields.length}`);
  console.log(`Assets in state: ${EFFECTIVE_STATE.assets.length}`);
  console.log('');

  const results: CaseResult[] = [];
  let totalFailures = 0;

  for (const tc of CASES) {
    console.log(`  [${tc.name}]`);
    console.log(`    ${tc.description}`);

    const result = await runCase(tc);
    results.push(result);

    if (result.error) {
      console.log(`    ❌ CRASHED: ${result.error}`);
      totalFailures++;
      console.log('');
      continue;
    }

    totalFailures += result.failures.length;

    const pdfIcon = result.pdfGenerated && result.pdfBytes > 0 ? '✅' : '❌';
    const assertIcon = result.failures.length === 0 ? '✅' : '❌';

    console.log(`    PDF:        ${pdfIcon} (${result.pdfGenerated ? `${result.pdfBytes} bytes` : 'FAILED'})`);
    console.log(`    assertions: ${assertIcon}`);

    for (const f of result.failures) {
      console.log(`      ❌ ${f}`);
    }
    console.log('');
  }

  console.log('====================================');
  if (totalFailures === 0) {
    console.log(`ALL ${results.length} CASES PASSED ✅`);
    process.exit(0);
  } else {
    console.log(`${totalFailures} FAILURE(S) across ${results.length} cases ❌`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Harness crashed:', err);
  process.exit(1);
});
