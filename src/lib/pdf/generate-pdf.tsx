/**
 * TC3 — PDF Document Generator
 *
 * Renders a print-ready PDF from a personalisation snapshot.
 * Uses resolved_layout (Layer 3) and product_template_spec for exact output.
 *
 * The PDF is rendered at physical mm dimensions with bleed.
 * All positions from the resolved layout are in mm.
 */

import React from 'react';
import { Document, Page, View, Text, Image, renderToBuffer, StyleSheet } from '@react-pdf/renderer';
import { registerFonts } from './fonts';
import type {
  PersonalisationSnapshot,
  ResolvedField,
  ResolvedAsset,
  ProductTemplateSpec,
} from '../types/schema';

// react-pdf uses pt internally. 1mm = 2.8346pt
const MM_TO_PT = 2.8346;

export type PdfRenderMode = 'live-text' | 'flattened';

/**
 * Generates a print-ready PDF buffer from a personalisation snapshot.
 *
 * @param mode - 'flattened' (default): rasterise artwork to high-res PNG, place as full-page image.
 *               'live-text': compose text fields via @react-pdf/renderer (legacy fallback).
 */
export async function generatePDFBuffer(
  snapshot: PersonalisationSnapshot,
  mode: PdfRenderMode = 'flattened',
): Promise<Buffer> {
  if (mode === 'flattened') {
    return generateFlattenedPDF(snapshot);
  }

  registerFonts();

  const spec = snapshot.product_template_spec;
  const resolved = snapshot.resolved_layout;

  // Total page size including bleed on all sides
  const pageWidthMm = spec.width_mm + spec.bleed_mm * 2;
  const pageHeightMm = spec.height_mm + spec.bleed_mm * 2;
  const bleedMm = spec.bleed_mm;

  // Back page: only when resolved.back exists AND has content (never blank).
  // Content = repeater fields OR QR asset. resolved.back is only set by
  // resolveLayout when actual content exists (items or QR), so checking
  // fields OR assets is safe — no risk of blank artwork-only pages.
  const hasBack = resolved.back && (resolved.back.fields.length > 0 || resolved.back.assets.length > 0);

  const doc = (
    <Document>
      {/* Front page */}
      <Page
        size={{
          width: pageWidthMm * MM_TO_PT,
          height: pageHeightMm * MM_TO_PT,
        }}
        style={styles.page}
      >
        {/* Background asset(s) — full-bleed assets extend into bleed area */}
        {resolved.front.assets.map((asset) => (
          <AssetElement
            key={asset.slot_key}
            asset={asset}
            bleedMm={bleedMm}
            cardWidthMm={spec.width_mm}
            cardHeightMm={spec.height_mm}
          />
        ))}

        {/* Text fields — offset by bleed */}
        {resolved.front.fields.map((field) => (
          <FieldElement
            key={field.field_key}
            field={field}
            spec={spec}
            bleedMm={bleedMm}
          />
        ))}
      </Page>

      {/* Back page — only when reverse content exists */}
      {hasBack && (
        <Page
          size={{
            width: pageWidthMm * MM_TO_PT,
            height: pageHeightMm * MM_TO_PT,
          }}
          style={styles.page}
        >
          {resolved.back!.assets.map((asset) => (
            <AssetElement
              key={`back-${asset.slot_key}`}
              asset={asset}
              bleedMm={bleedMm}
              cardWidthMm={spec.width_mm}
              cardHeightMm={spec.height_mm}
            />
          ))}

          {resolved.back!.fields.map((field) => (
            <FieldElement
              key={field.field_key}
              field={field}
              spec={spec}
              bleedMm={bleedMm}
            />
          ))}
        </Page>
      )}
    </Document>
  );

  const buffer = await renderToBuffer(doc);
  return Buffer.from(buffer);
}

// =============================================================================
// ASSET ELEMENT
// =============================================================================

function AssetElement({
  asset,
  bleedMm,
  cardWidthMm,
  cardHeightMm,
}: {
  asset: ResolvedAsset;
  bleedMm: number;
  cardWidthMm: number;
  cardHeightMm: number;
}) {
  const isImage =
    asset.asset_url.startsWith('http') || asset.asset_url.startsWith('/') || asset.asset_url.startsWith('data:');

  if (!isImage) return null;

  // Full-bleed assets (covering >= 95% of card) extend into the bleed area
  const isFullBleed =
    asset.resolved_width_mm >= cardWidthMm * 0.95 &&
    asset.resolved_height_mm >= cardHeightMm * 0.95;

  const xMm = isFullBleed
    ? asset.resolved_x_mm          // starts at page origin (0,0) — no bleed offset needed
    : asset.resolved_x_mm + bleedMm;
  const yMm = isFullBleed
    ? asset.resolved_y_mm
    : asset.resolved_y_mm + bleedMm;
  const wMm = isFullBleed
    ? asset.resolved_width_mm + bleedMm * 2
    : asset.resolved_width_mm;
  const hMm = isFullBleed
    ? asset.resolved_height_mm + bleedMm * 2
    : asset.resolved_height_mm;

  return (
    <Image
      src={asset.asset_url}
      style={{
        position: 'absolute',
        left: xMm * MM_TO_PT,
        top: yMm * MM_TO_PT,
        width: wMm * MM_TO_PT,
        height: hMm * MM_TO_PT,
        opacity: asset.resolved_opacity,
      }}
    />
  );
}

// =============================================================================
// FIELD ELEMENT
// =============================================================================

function FieldElement({
  field,
  spec,
  bleedMm,
}: {
  field: ResolvedField;
  spec: ProductTemplateSpec;
  bleedMm: number;
}) {
  // For paired_names, render each line separately
  if (field.field_type === 'paired_names' && field.resolved_lines.length >= 3) {
    return (
      <PairedNamesElement field={field} spec={spec} bleedMm={bleedMm} />
    );
  }

  const renderedText = field.rendered_text;
  if (!renderedText) return null;

  return (
    <View
      style={{
        position: 'absolute',
        left: (field.resolved_x_mm + bleedMm) * MM_TO_PT,
        top: (field.resolved_y_mm + bleedMm) * MM_TO_PT,
        width: field.resolved_width_mm * MM_TO_PT,
      }}
    >
      <Text
        style={{
          fontFamily: field.resolved_font_family,
          fontSize: field.resolved_font_size_pt,
          fontWeight: field.resolved_font_weight,
          fontStyle: field.resolved_font_style,
          letterSpacing: field.resolved_letter_spacing_em * field.resolved_font_size_pt,
          lineHeight: field.resolved_line_height_ratio,
          textAlign: field.resolved_text_align,
          color: field.resolved_color_hex,
          textTransform: field.resolved_text_transform,
        }}
      >
        {renderedText}
      </Text>
    </View>
  );
}

// =============================================================================
// PAIRED NAMES — 3-line composition
// =============================================================================

function PairedNamesElement({
  field,
  spec,
  bleedMm,
}: {
  field: ResolvedField;
  spec: ProductTemplateSpec;
  bleedMm: number;
}) {
  const [name1, connector, name2] = field.resolved_lines;

  // Connector is typically smaller — scale proportionally
  // The resolved_font_size_pt is for the names; connector is ~60% of that
  const connectorSizePt = field.resolved_font_size_pt * 0.625;

  const baseStyle = {
    fontFamily: field.resolved_font_family,
    fontSize: field.resolved_font_size_pt,
    fontWeight: field.resolved_font_weight,
    fontStyle: field.resolved_font_style,
    letterSpacing: field.resolved_letter_spacing_em * field.resolved_font_size_pt,
    lineHeight: field.resolved_line_height_ratio,
    textAlign: field.resolved_text_align as 'left' | 'center' | 'right',
    color: field.resolved_color_hex,
  };

  return (
    <View
      style={{
        position: 'absolute',
        left: (field.resolved_x_mm + bleedMm) * MM_TO_PT,
        top: (field.resolved_y_mm + bleedMm) * MM_TO_PT,
        width: field.resolved_width_mm * MM_TO_PT,
        alignItems: 'center',
      }}
    >
      <Text style={baseStyle}>{name1}</Text>
      <Text
        style={{
          ...baseStyle,
          fontSize: connectorSizePt,
          marginTop: 1 * MM_TO_PT,
          marginBottom: 1 * MM_TO_PT,
        }}
      >
        {connector}
      </Text>
      <Text style={baseStyle}>{name2}</Text>
    </View>
  );
}

// =============================================================================
// FLATTENED MODE — rasterise artwork to PNG, place as full-page image
// =============================================================================

async function generateFlattenedPDF(
  snapshot: PersonalisationSnapshot,
): Promise<Buffer> {
  // Dynamic import to keep Puppeteer out of the default code path
  const { rasteriseArtwork } = await import('./rasterise-artwork');

  registerFonts();

  const spec = snapshot.product_template_spec;
  const pageWidthMm = spec.width_mm + spec.bleed_mm * 2;
  const pageHeightMm = spec.height_mm + spec.bleed_mm * 2;

  const rasterised = await rasteriseArtwork(snapshot);

  // Convert PNG buffers to data URIs for react-pdf Image
  const frontDataUri = pngBufferToDataUri(rasterised.front);
  const backDataUri = rasterised.back
    ? pngBufferToDataUri(rasterised.back)
    : null;

  const doc = (
    <Document>
      <Page
        size={{
          width: pageWidthMm * MM_TO_PT,
          height: pageHeightMm * MM_TO_PT,
        }}
        style={styles.page}
      >
        <Image
          src={frontDataUri}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: pageWidthMm * MM_TO_PT,
            height: pageHeightMm * MM_TO_PT,
          }}
        />
      </Page>

      {backDataUri && (
        <Page
          size={{
            width: pageWidthMm * MM_TO_PT,
            height: pageHeightMm * MM_TO_PT,
          }}
          style={styles.page}
        >
          <Image
            src={backDataUri}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: pageWidthMm * MM_TO_PT,
              height: pageHeightMm * MM_TO_PT,
            }}
          />
        </Page>
      )}
    </Document>
  );

  const buffer = await renderToBuffer(doc);
  return Buffer.from(buffer);
}

function pngBufferToDataUri(buffer: Buffer): string {
  return `data:image/png;base64,${buffer.toString('base64')}`;
}

// =============================================================================
// STYLES
// =============================================================================

const styles = StyleSheet.create({
  page: {
    position: 'relative',
    backgroundColor: '#ffffff',
  },
});
