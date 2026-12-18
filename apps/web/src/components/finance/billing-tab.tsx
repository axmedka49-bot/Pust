'use client';

import { useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { InvoicesTab } from './invoices-tab';
import { IssueInvoiceTab } from './issue-invoice-tab';
import { BillSemesterTab } from './bill-semester-tab';
import { PaymentsTab } from './payments-tab';

type Part = 'invoices' | 'issue' | 'bill' | 'payments';

/** Everything about what students owe and pay, one task per tab. */
export function BillingTab({ initial = 'invoices' }: { initial?: Part }) {
  const [part, setPart] = useState<Part>(initial);
  const toList = () => setPart('invoices');
  return (
    <Tabs value={part} onValueChange={(v) => setPart(v as Part)}>
      <TabsList>
        <TabsTrigger value="invoices">Invoices</TabsTrigger>
        <TabsTrigger value="issue">Issue invoice</TabsTrigger>
        <TabsTrigger value="bill">Bill a semester</TabsTrigger>
        <TabsTrigger value="payments">Payment history</TabsTrigger>
      </TabsList>
      <TabsContent value="invoices">
        <InvoicesTab />
      </TabsContent>
      <TabsContent value="issue">
        <IssueInvoiceTab onDone={toList} />
      </TabsContent>
      <TabsContent value="bill">
        <BillSemesterTab onDone={toList} />
      </TabsContent>
      <TabsContent value="payments">
        <PaymentsTab />
      </TabsContent>
    </Tabs>
  );
}
