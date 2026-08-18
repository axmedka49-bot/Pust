import { FileBadge } from 'lucide-react';
import { PlaceholderPage } from '@/components/placeholder-page';

export default function CertificatesPage() {
  return (
    <PlaceholderPage
      title="Certificates"
      description="QR-verified academic documents and transcripts."
      icon={<FileBadge className="h-8 w-8 text-muted-foreground" />}
    />
  );
}