import { loadFieldBank } from '@/app/admin/field-bank/actions';
import { ArtboardCreatorClient } from './artboard-creator-client';

export const dynamic = 'force-dynamic';

export default async function ArtboardCreatorPage() {
  const { templates } = await loadFieldBank();

  return <ArtboardCreatorClient fieldTemplates={templates} />;
}
