import { CampusesTab } from '@/components/campuses/campuses-tab';
import { PageHeading } from '@/components/page-heading';

export default function AdminCampusesPage() {
  return (
    <div className="space-y-6">
      <PageHeading
        title="Campuses"
        description="Manage campuses, sites and facilities."
        backHref="/dashboard"
        backLabel="Dashboard"
      />
      <CampusesTab />
    </div>
  );
}