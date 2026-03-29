/**
 * TC3 — Reverse Side Live Preview
 *
 * Renders the back side of an invitation with a repeater-based
 * content block centred in a defined safe zone. Reuses the front
 * artwork as background. Optionally renders a QR code at fixed
 * bottom-centre of the safe zone.
 */

'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { PT_TO_MM } from '@/lib/engine/auto-fit';
import { AssetLayer, fontSizeCqi } from './preview-shared';
import type {
  EffectiveAssetPlacement,
  ProductTemplateSpec,
  RepeaterItem,
} from '@/lib/types/schema';
import {
  DEFAULT_REVERSE_CONFIG,
  clampOffset,
  generateQrDataUrl,
  type ReverseContentConfig,
} from '@/lib/engine/reverse-config';

// =============================================================================
// PROPS
// =============================================================================

interface ReversePreviewProps {
  productTemplate: ProductTemplateSpec;
  /** Front-side assets reused as background */
  assets: EffectiveAssetPlacement[];
  accentHex: string;
  items: RepeaterItem[];
  verticalOffsetMm: number;
  config?: ReverseContentConfig;
  /** Callback with estimated block height as % of card */
  onBlockHeightChange?: (heightPct: number) => void;
  /** Show safe zone guides */
  showSafeZone?: boolean;
  /** Show background artwork (default true) */
  showBackground?: boolean;
  /** QR code enabled */
  qrEnabled?: boolean;
  /** QR code URL */
  qrUrl?: string;
}

// =============================================================================
// COMPONENT
// =============================================================================

export function ReversePreview({
  productTemplate,
  assets,
  accentHex,
  items,
  verticalOffsetMm,
  config = DEFAULT_REVERSE_CONFIG,
  onBlockHeightChange,
  showSafeZone = false,
  showBackground = true,
  qrEnabled = false,
  qrUrl = '',
}: ReversePreviewProps) {
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    document.fonts.ready.then(() => setFontsReady(true));
  }, []);

  const blockRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const { width_mm, height_mm, bleed_mm } = productTemplate;
  const aspectRatio = width_mm / height_mm;

  const sortedAssets = [...assets]
    .filter((a) => a.side === 'front') // reuse front assets
    .sort((a, b) => a.z_index - b.z_index);

  // ── QR data URL generation (efficient: only regenerate when qrUrl changes) ──
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  useEffect(() => {
    // Clear immediately when QR is disabled or URL is empty
    if (!qrEnabled || !qrUrl) {
      setQrDataUrl(null);
      return;
    }
    let cancelled = false;
    generateQrDataUrl(qrUrl)
      .then((dataUrl) => { if (!cancelled) setQrDataUrl(dataUrl); })
      .catch(() => { if (!cancelled) setQrDataUrl(null); });
    return () => { cancelled = true; };
  }, [qrEnabled, qrUrl]);

  // ── Safe zone boundaries — shrink when QR enabled ──
  const safeTopPct = config.safeZoneTopPct;
  const safeBottomPct = config.safeZoneBottomPct;
  const qrHeightPct = qrEnabled
    ? ((config.qrConfig.sizeMm + config.qrConfig.gapAboveMm) / height_mm) * 100
    : 0;
  const effectiveBottomPct = safeBottomPct - qrHeightPct;
  const safeCentrePct = (safeTopPct + effectiveBottomPct) / 2;

  // Convert offset from mm to percentage of card height
  const offsetPct = (verticalOffsetMm / height_mm) * 100;

  // Measure block height and report to parent for slider range calculation
  useEffect(() => {
    if (!blockRef.current || !containerRef.current || !onBlockHeightChange) return;
    const observer = new ResizeObserver(() => {
      const blockH = blockRef.current?.offsetHeight ?? 0;
      const containerH = containerRef.current?.offsetHeight ?? 0;
      if (containerH > 0) {
        onBlockHeightChange((blockH / containerH) * 100);
      }
    });
    observer.observe(blockRef.current);
    return () => observer.disconnect();
  }, [items, onBlockHeightChange]);

  // Typography sizes as cqi
  const headerFontSize = fontSizeCqi(config.headerTypography.fontSizePt, width_mm);
  const bodyFontSize = fontSizeCqi(config.bodyTypography.fontSizePt, width_mm);

  // Gaps as cqi
  const itemGapCqi = (config.itemGapMm / width_mm) * 100;
  const headerBodyGapCqi = (config.headerBodyGapMm / width_mm) * 100;

  // Filter to items with at least some content for preview
  const visibleItems = items.filter((item) => item.header || item.body);

  // QR size as percentage of card width
  const qrSizeWidthPct = (config.qrConfig.sizeMm / width_mm) * 100;

  return (
    <div style={{ containerType: 'inline-size' }}>
      <div
        ref={containerRef}
        className="relative w-full overflow-hidden rounded-lg shadow-lg bg-white"
        style={{ aspectRatio }}
      >
        {/* Background — front assets reused when enabled */}
        {showBackground && sortedAssets.map((asset) => (
          <AssetLayer
            key={asset.slot_key}
            asset={asset}
            cardWidth={width_mm}
            cardHeight={height_mm}
            bleedMm={bleed_mm}
          />
        ))}

        {/* Safe zone visualisation (admin/debug) */}
        {showSafeZone && (
          <div
            className="absolute pointer-events-none"
            style={{
              top: `${safeTopPct}%`,
              left: `${(100 - config.blockWidthPct) / 2}%`,
              width: `${config.blockWidthPct}%`,
              height: `${effectiveBottomPct - safeTopPct}%`,
              border: '1px dashed rgba(59,130,246,0.3)',
              borderRadius: '4px',
            }}
          />
        )}

        {/* Unsafe zone indicator — bottom */}
        <div
          className="absolute pointer-events-none"
          style={{
            bottom: 0,
            left: 0,
            width: '100%',
            height: `${100 - safeBottomPct}%`,
          }}
        />

        {/* Content block — vertically centred in effective safe zone + offset */}
        <div
          className={`absolute transition-opacity duration-300 pointer-events-none`}
          style={{
            opacity: fontsReady ? 1 : 0,
            top: `${safeCentrePct + offsetPct}%`,
            left: `${(100 - config.blockWidthPct) / 2}%`,
            width: `${config.blockWidthPct}%`,
            transform: 'translateY(-50%)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
          }}
        >
          <div
            ref={blockRef}
            style={{
              width: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: `${itemGapCqi}cqi`,
            }}
          >
            {visibleItems.map((item, idx) => (
              <div
                key={idx}
                style={{
                  width: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: `${headerBodyGapCqi}cqi`,
                }}
              >
                {/* Header */}
                {item.header && (
                  <span
                    style={{
                      fontFamily: config.headerTypography.fontFamily,
                      fontSize: headerFontSize,
                      fontWeight: config.headerTypography.fontWeight,
                      fontStyle: config.headerTypography.fontStyle,
                      letterSpacing: `${config.headerTypography.letterSpacingEm}em`,
                      lineHeight: config.headerTypography.lineHeightRatio,
                      textTransform: config.headerTypography.textTransform as React.CSSProperties['textTransform'],
                      textAlign: config.headerTypography.textAlign as React.CSSProperties['textAlign'],
                      color: config.headerTypography.useAccentColour ? accentHex : config.bodyTypography.colorHex,
                      display: 'block',
                      width: '100%',
                    }}
                  >
                    {item.header}
                  </span>
                )}

                {/* Body */}
                {item.body && (
                  <span
                    style={{
                      fontFamily: config.bodyTypography.fontFamily,
                      fontSize: bodyFontSize,
                      fontWeight: config.bodyTypography.fontWeight,
                      fontStyle: config.bodyTypography.fontStyle,
                      letterSpacing: `${config.bodyTypography.letterSpacingEm}em`,
                      lineHeight: config.bodyTypography.lineHeightRatio,
                      textTransform: config.bodyTypography.textTransform as React.CSSProperties['textTransform'],
                      textAlign: config.bodyTypography.textAlign as React.CSSProperties['textAlign'],
                      color: config.bodyTypography.colorHex,
                      display: 'block',
                      width: '100%',
                      whiteSpace: 'pre-line',
                    }}
                  >
                    {item.body}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* QR code — fixed bottom-centre of safe zone */}
        {qrDataUrl && (
          <img
            src={qrDataUrl}
            alt="QR code"
            className="absolute pointer-events-none"
            style={{
              left: '50%',
              bottom: `${100 - safeBottomPct}%`,
              width: `${qrSizeWidthPct}%`,
              aspectRatio: '1',
              transform: 'translateX(-50%)',
            }}
          />
        )}
      </div>
    </div>
  );
}
