export const dynamic = 'force-dynamic';

import {
  loadDraftUploads,
  loadDesignTemplateOptions,
  loadPricingTemplateOptions,
} from '@/lib/data/load-design-intake';
import { DesignIntakeClient } from './design-intake-client';

export default async function DesignIntakePage() {
  const [drafts, designTemplates, pricingTemplates] = await Promise.all([
    loadDraftUploads(),
    loadDesignTemplateOptions(),
    loadPricingTemplateOptions(),
  ]);

  return (
    <DesignIntakeClient
      drafts={drafts}
      designTemplates={designTemplates}
      pricingTemplates={pricingTemplates}
    />
  );
}
