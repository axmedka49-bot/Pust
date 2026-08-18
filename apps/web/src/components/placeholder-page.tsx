'use client';

import { motion } from 'framer-motion';
import { Construction } from 'lucide-react';
import { PageHeading } from '@/components/page-heading';
import { Card, CardContent } from '@/components/ui/card';

export function PlaceholderPage({
  title,
  description,
  icon,
  backHref,
  backLabel = 'Back',
}: {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  /** Fallback destination when there is no browser history. */
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      <PageHeading title={title} description={description} backHref={backHref} backLabel={backLabel} />
      <Card className="mt-6">
        <CardContent className="flex flex-col items-center justify-center gap-3 py-24 text-center">
          <div className="rounded-full bg-muted p-4">
            {icon ?? <Construction className="h-8 w-8 text-muted-foreground" />}
          </div>
          <p className="text-sm font-medium">Module under construction</p>
          <p className="max-w-sm text-xs text-muted-foreground">
            This module is scaffolded and ready for the next build iteration.
          </p>
        </CardContent>
      </Card>
    </motion.div>
  );
}