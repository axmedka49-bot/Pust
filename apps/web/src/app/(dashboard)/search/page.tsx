import { Search } from 'lucide-react';
import { PlaceholderPage } from '@/components/placeholder-page';

export default function SearchPage() {
  return (
    <PlaceholderPage
      title="Search"
      description="Global search across students, courses and records."
      icon={<Search className="h-8 w-8 text-muted-foreground" />}
    />
  );
}