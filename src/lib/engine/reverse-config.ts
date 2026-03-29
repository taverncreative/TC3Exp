/**
 * TC3 — Reverse Side Configuration
 *
 * Code-defined config for the optional reverse side content block.
 * Typography is fixed and role-based — Montserrat sans-serif,
 * centred, structured hierarchy. Not dynamically coupled to
 * front preset changes.
 */

import type { CustomerFieldValues, RepeaterItem } from '../types/schema';

// =============================================================================
// CONFIG
// =============================================================================

export interface ReverseContentConfig {
  /** Maximum repeater items */
  maxItems: number;
  /** Content block width as percentage of card */
  blockWidthPct: number;
  /** Safe zone top edge as percentage of card height */
  safeZoneTopPct: number;
  /** Safe zone bottom edge as percentage of card height */
  safeZoneBottomPct: number;
  /** Maximum auto-shrink ratio (1.0 = no shrink, 0.85 = up to 15%) */
  maxShrinkRatio: number;
  /** Gap between repeater items in mm */
  itemGapMm: number;
  /** Gap between header and body within one item in mm */
  headerBodyGapMm: number;
  /** QR code placement config */
  qrConfig: {
    /** QR code size in mm (square) */
    sizeMm: number;
    /** Gap between QR and repeater content above it in mm */
    gapAboveMm: number;
  };
  /** Header typography — fixed, code-defined */
  headerTypography: {
    fontFamily: string;
    fontSizePt: number;
    fontWeight: number;
    fontStyle: 'normal' | 'italic';
    letterSpacingEm: number;
    lineHeightRatio: number;
    textTransform: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
    textAlign: 'left' | 'center' | 'right';
    /** true = use accent colour; false = use body colour */
    useAccentColour: boolean;
  };
  /** Body typography — fixed, code-defined */
  bodyTypography: {
    fontFamily: string;
    fontSizePt: number;
    fontWeight: number;
    fontStyle: 'normal' | 'italic';
    letterSpacingEm: number;
    lineHeightRatio: number;
    textTransform: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
    textAlign: 'left' | 'center' | 'right';
    /** Colour hex for body text */
    colorHex: string;
  };
}

/**
 * Default reverse-side configuration.
 *
 * Typography uses Montserrat — clean, modern sans-serif that pairs
 * well with the front design language. Headers are uppercase
 * accent-coloured at 7.5pt semibold; body is sentence-case dark
 * at 9pt regular weight. Content block is 70% card width (15%
 * inset each side) within a 15%–85% vertical safe zone.
 */
export const DEFAULT_REVERSE_CONFIG: ReverseContentConfig = {
  maxItems: 4,
  blockWidthPct: 70,
  safeZoneTopPct: 15,
  safeZoneBottomPct: 85,
  maxShrinkRatio: 0.85,
  itemGapMm: 8,
  headerBodyGapMm: 2,
  qrConfig: {
    sizeMm: 15,
    gapAboveMm: 4,
  },
  headerTypography: {
    fontFamily: 'Montserrat',
    fontSizePt: 7.5,
    fontWeight: 600,
    fontStyle: 'normal',
    letterSpacingEm: 0.1,
    lineHeightRatio: 1.3,
    textTransform: 'uppercase',
    textAlign: 'center',
    useAccentColour: true,
  },
  bodyTypography: {
    fontFamily: 'Montserrat',
    fontSizePt: 9,
    fontWeight: 400,
    fontStyle: 'normal',
    letterSpacingEm: 0.02,
    lineHeightRatio: 1.4,
    textTransform: 'none',
    textAlign: 'center',
    colorHex: '#2d2926',
  },
};

// =============================================================================
// PARSING — derive items from indexed keys, never trust a count field
// =============================================================================

/**
 * Parse repeater items from flat CustomerFieldValues.
 * Derives items from indexed reverse_header_N / reverse_body_N keys.
 * Only returns COMPLETE pairs (both header and body non-empty).
 */
export function parseRepeaterItems(values: CustomerFieldValues): RepeaterItem[] {
  const items: RepeaterItem[] = [];
  for (let i = 0; i < 20; i++) {
    const header = values[`reverse_header_${i}`];
    const body = values[`reverse_body_${i}`];
    if (typeof header !== 'string' && typeof body !== 'string') break;
    const h = typeof header === 'string' ? header.trim() : '';
    const b = typeof body === 'string' ? body.trim() : '';
    // Only include complete pairs
    if (h && b) {
      items.push({ header: h, body: b });
    }
  }
  return items;
}

/**
 * Parse repeater items including incomplete ones (for UI state).
 * Returns all items that have at least one key present, preserving
 * empty strings so the UI can show validation errors.
 */
export function parseRepeaterItemsRaw(values: CustomerFieldValues): RepeaterItem[] {
  const items: RepeaterItem[] = [];
  for (let i = 0; i < 20; i++) {
    const header = values[`reverse_header_${i}`];
    const body = values[`reverse_body_${i}`];
    if (typeof header !== 'string' && typeof body !== 'string') break;
    items.push({
      header: typeof header === 'string' ? header : '',
      body: typeof body === 'string' ? body : '',
    });
  }
  return items;
}

/**
 * Serialise repeater items + offset to flat CustomerFieldValues.
 */
export function repeaterItemsToValues(
  items: RepeaterItem[],
  offsetMm: number,
  backgroundEnabled: boolean = true,
  qrEnabled: boolean = false,
  qrUrl: string = '',
): CustomerFieldValues {
  const values: CustomerFieldValues = {};
  items.forEach((item, i) => {
    values[`reverse_header_${i}`] = item.header;
    values[`reverse_body_${i}`] = item.body;
  });
  values['reverse_vertical_offset_mm'] = String(offsetMm);
  values['reverse_background_enabled'] = backgroundEnabled ? 'true' : 'false';
  values['reverse_qr_enabled'] = qrEnabled ? 'true' : 'false';
  if (qrEnabled && qrUrl) values['reverse_qr_url'] = qrUrl;
  return values;
}

/**
 * Check if CustomerFieldValues contains any reverse content.
 */
export function hasReverseContent(values: CustomerFieldValues): boolean {
  return typeof values['reverse_header_0'] === 'string' || values['reverse_qr_enabled'] === 'true';
}

// =============================================================================
// QR CODE — shared generation + validation
// =============================================================================

/**
 * Parse QR state from flat CustomerFieldValues.
 */
export function parseQrState(values: CustomerFieldValues): { enabled: boolean; url: string } {
  return {
    enabled: values['reverse_qr_enabled'] === 'true',
    url: typeof values['reverse_qr_url'] === 'string' ? (values['reverse_qr_url'] as string) : '',
  };
}

/**
 * Validate a QR URL — must be a valid http:// or https:// URL.
 */
export function isValidQrUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Shared QR data URL generator — single source of truth for both
 * preview rendering and resolve/PDF pipeline.
 */
export async function generateQrDataUrl(url: string): Promise<string> {
  const QRCode = await import('qrcode');
  return QRCode.toDataURL(url, {
    width: 256,
    margin: 0,
    color: { dark: '#000000', light: '#ffffff00' },
  });
}

/**
 * Compute the effective safe zone bottom when QR is enabled.
 * The QR sits at the bottom of the safe zone, so the repeater's
 * available space shrinks by the QR height + gap.
 */
export function getEffectiveSafeZoneBottomPct(
  qrEnabled: boolean,
  cardHeightMm: number,
  config: ReverseContentConfig = DEFAULT_REVERSE_CONFIG,
): number {
  if (!qrEnabled) return config.safeZoneBottomPct;
  const qrHeightMm = config.qrConfig.sizeMm + config.qrConfig.gapAboveMm;
  return config.safeZoneBottomPct - (qrHeightMm / cardHeightMm) * 100;
}

// =============================================================================
// CLAMPING — keep block within safe zone
// =============================================================================

/**
 * Clamp a user offset so the content block stays within the safe zone.
 *
 * @param offsetMm   User's desired offset from centre (positive = down)
 * @param blockHeightPct  Total block height as percentage of card height
 * @param cardHeightMm  Card height in mm
 * @param config  Reverse content config
 * @returns Clamped offset in mm
 */
export function clampOffset(
  offsetMm: number,
  blockHeightPct: number,
  cardHeightMm: number,
  config: ReverseContentConfig = DEFAULT_REVERSE_CONFIG,
): number {
  const safeTopMm = (config.safeZoneTopPct / 100) * cardHeightMm;
  const safeBottomMm = (config.safeZoneBottomPct / 100) * cardHeightMm;
  const safeHeightMm = safeBottomMm - safeTopMm;
  const blockHeightMm = (blockHeightPct / 100) * cardHeightMm;

  // Centre of safe zone
  const safeCentreMm = (safeTopMm + safeBottomMm) / 2;

  // With offset, block top and bottom
  const halfBlock = blockHeightMm / 2;
  const blockTopMm = safeCentreMm + offsetMm - halfBlock;
  const blockBottomMm = safeCentreMm + offsetMm + halfBlock;

  let clamped = offsetMm;
  if (blockTopMm < safeTopMm) {
    clamped = offsetMm + (safeTopMm - blockTopMm);
  }
  if (blockBottomMm > safeBottomMm) {
    clamped = offsetMm - (blockBottomMm - safeBottomMm);
  }

  // If block is taller than safe zone, just centre it
  if (blockHeightMm >= safeHeightMm) {
    clamped = 0;
  }

  return clamped;
}

/**
 * Get the maximum allowed offset range for the slider.
 */
export function getOffsetRange(
  blockHeightPct: number,
  cardHeightMm: number,
  config: ReverseContentConfig = DEFAULT_REVERSE_CONFIG,
): { min: number; max: number } {
  const safeTopMm = (config.safeZoneTopPct / 100) * cardHeightMm;
  const safeBottomMm = (config.safeZoneBottomPct / 100) * cardHeightMm;
  const safeHeightMm = safeBottomMm - safeTopMm;
  const blockHeightMm = (blockHeightPct / 100) * cardHeightMm;

  if (blockHeightMm >= safeHeightMm) return { min: 0, max: 0 };

  const slack = (safeHeightMm - blockHeightMm) / 2;
  return { min: -slack, max: slack };
}
