'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScholarshipsTab } from './scholarships-tab';
import { DiscountsTab } from './discounts-tab';

/** Financial aid: scholarships and discounts, which reduce what an invoice asks for. */
export function AidTab() {
  return (
    <Tabs defaultValue="scholarships">
      <TabsList>
        <TabsTrigger value="scholarships">Scholarships</TabsTrigger>
        <TabsTrigger value="discounts">Discounts</TabsTrigger>
      </TabsList>
      <TabsContent value="scholarships">
        <ScholarshipsTab />
      </TabsContent>
      <TabsContent value="discounts">
        <DiscountsTab />
      </TabsContent>
    </Tabs>
  );
}
