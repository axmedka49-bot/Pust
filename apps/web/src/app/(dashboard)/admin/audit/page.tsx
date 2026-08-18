import { FileText } from 'lucide-react';
import { PlaceholderPage } from '@/components/placeholder-page';

export default function AdminAuditPage() {
  return (
    <PlaceholderPage
      title="Audit Logs"
      description="Immutable trail of administrative actions."
      icon={<FileText className="h-8 w-8 text-muted-foreground" />}
      backHref="/dashboard"
      backLabel="Dashboard"
    />
  );
}