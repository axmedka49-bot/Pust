'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { download, fetchFileUrl } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/** Shows an invoice PDF before it is saved. Print and Download both use the same file. */
export function InvoicePreview({ invoiceId, label, onClose }: { invoiceId: string | null; label: string; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!invoiceId) return;
    let objectUrl: string | null = null;
    let cancelled = false;
    setUrl(null);
    setError(null);
    fetchFileUrl(`/api/v1/finance/invoices/${invoiceId}/pdf`)
      .then((u) => {
        objectUrl = u;
        if (cancelled) URL.revokeObjectURL(u);
        else setUrl(u);
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [invoiceId]);

  const print = () => {
    const win = frame.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
    }
  };

  const save = async () => {
    if (!invoiceId) return;
    setSaving(true);
    try {
      await download(`/api/v1/finance/invoices/${invoiceId}/pdf`, `invoice-${label.replace(/\s+/g, '-').toLowerCase()}.pdf`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(invoiceId)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[90vh] max-w-4xl flex-col">
        <DialogHeader>
          <DialogTitle>Invoice preview</DialogTitle>
          <DialogDescription>{label}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-hidden rounded-md border bg-muted">
          {error ? (
            <p className="p-4 text-sm text-destructive">{error}</p>
          ) : url ? (
            <iframe ref={frame} src={url} title="Invoice preview" className="h-full w-full" />
          ) : (
            <p className="p-4 text-sm text-muted-foreground">Loading preview…</p>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={print} disabled={!url}>
            <Printer className="mr-1 h-4 w-4" /> Print
          </Button>
          <Button onClick={save} disabled={!invoiceId || saving}>
            <Download className="mr-1 h-4 w-4" /> {saving ? 'Downloading…' : 'Download PDF'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
