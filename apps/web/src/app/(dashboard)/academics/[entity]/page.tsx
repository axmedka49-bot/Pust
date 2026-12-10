'use client';

import { use } from 'react';
import { notFound } from 'next/navigation';
import { ResourcePage } from '@/components/data/resource-page';
import { entityMeta } from '@/lib/academics';

export default function AcademicsEntityPage({ params }: { params: Promise<{ entity: string }> }) {
  const { entity } = use(params);
  if (!entityMeta(entity)) notFound();
  // Remount per resource so search, filters and page do not carry over.
  return <ResourcePage key={entity} entity={entity} />;
}
