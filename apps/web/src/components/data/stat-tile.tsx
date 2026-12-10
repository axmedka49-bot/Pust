import Link from 'next/link';
import { Card } from '@/components/ui/card';

export function StatTile({ label, value, href }: { label: string; value: string | number; href?: string }) {
  const tile = (
    <Card className={href ? 'h-full p-4 transition-colors hover:border-primary' : 'h-full p-4'}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </Card>
  );
  return href ? <Link href={href}>{tile}</Link> : tile;
}
