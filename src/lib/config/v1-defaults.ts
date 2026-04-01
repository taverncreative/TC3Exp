/**
 * TC3 — V1 Defaults
 *
 * Single source of truth for the shared entities that all V1 invitation
 * designs reference. Avoids scattering hardcoded IDs across server actions.
 *
 * These are looked up by slug/name (not raw UUIDs) so they survive
 * database recreation and work across environments.
 */

export const V1_DEFAULTS = {
  /** The product type all V1 designs belong to */
  productType: { slug: 'invitation' },

  /** The physical card format all V1 designs use (5×7 inch = 127×177.8mm) */
  productTemplate: { slug: '5x7-portrait' },

  /** The shared layout template all V1 designs inherit from */
  layoutTemplate: { slug: 'centred-floral-5x7-portrait' },

  /** The pricing template applied to all V1 designs */
  pricingTemplate: { name: 'Standard Invitation Pricing' },

  /** The background asset slot on the layout template */
  backgroundSlot: { slotKey: 'background' },

  /** Layout template version all V1 DPIs are created at */
  layoutTemplateVersion: 1,

  /** Storage bucket for design assets */
  storageBucket: 'assets',

  /** Path convention for design artwork */
  assetPath: (suiteSlug: string) => ({
    cardFront: `designs/${suiteSlug}/card-front.png`,
    thumbnail: `designs/${suiteSlug}/thumbnail.png`,
  }),
} as const;
