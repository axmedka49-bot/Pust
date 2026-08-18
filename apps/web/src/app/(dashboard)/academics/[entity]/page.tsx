import { EntityCrud } from '@/components/academics/entity-crud';
import { entityMeta } from '@/lib/academics';
import { notFound } from 'next/navigation';

export default function AcademicsEntityPage({ params }: { params: Promise<{ entity: string }> }) {
  return <AsyncAcademicsEntityPage params={params} />;
}

async function AsyncAcademicsEntityPage({ params }: { params: Promise<{ entity: string }> }) {
  const { entity } = await params;
  const meta = entityMeta(entity);
  if (!meta) notFound();
  return <EntityCrud entity={entity} />;
}
