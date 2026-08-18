import { Settings } from 'lucide-react';
import { PlaceholderPage } from '@/components/placeholder-page';

export default function SettingsPage() {
  return (
    <PlaceholderPage
      title="Settings"
      description="Institution configuration and system preferences."
      icon={<Settings className="h-8 w-8 text-muted-foreground" />}
    />
  );
}