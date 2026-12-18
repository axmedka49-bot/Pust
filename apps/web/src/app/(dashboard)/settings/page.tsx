'use client';

import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Contact, Globe, ImageIcon, Palette, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Permission } from '@university-erp/shared';
import { useAuth } from '@/lib/auth-context';
import { applyTheme, faviconSrc, logoSrc } from '@/lib/branding';
import { getSettings, removeFavicon, removeLogo, updateSettings, uploadFavicon, uploadLogo, type SettingsInput } from '@/lib/settings-api';
import { useBranding } from '@/components/brand-provider';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

const PRESETS: { name: string; color: string }[] = [
  { name: 'Blue', color: '#1450d2' },
  { name: 'Indigo', color: '#4338ca' },
  { name: 'Teal', color: '#0f766e' },
  { name: 'Green', color: '#15803d' },
  { name: 'Crimson', color: '#be123c' },
  { name: 'Orange', color: '#c2410c' },
  { name: 'Slate', color: '#334155' },
];

const HEX = /^#[0-9a-fA-F]{6}$/;

type Form = Required<{ [K in keyof SettingsInput]: string }>;
const EMPTY: Form = {
  universityName: '', shortName: '', systemTitle: '', primaryColor: '#1450d2', currencySymbol: '$',
  address: '', phone: '', email: '', website: '',
};

export default function SettingsPage() {
  const { user } = useAuth();
  const allowed = (user?.permissions ?? []).includes(Permission.MANAGE_SYSTEM_SETTINGS);
  const qc = useQueryClient();
  const brand = useBranding();
  const fileRef = useRef<HTMLInputElement>(null);
  const iconRef = useRef<HTMLInputElement>(null);

  const q = useQuery({ queryKey: ['system-settings'], queryFn: getSettings, enabled: allowed });
  const [form, setForm] = useState<Form>(EMPTY);

  useEffect(() => {
    if (!q.data) return;
    const s = q.data;
    setForm({
      universityName: s.universityName, shortName: s.shortName, systemTitle: s.systemTitle, primaryColor: s.primaryColor,
      currencySymbol: s.currencySymbol, address: s.address ?? '', phone: s.phone ?? '', email: s.email ?? '', website: s.website ?? '',
    });
  }, [q.data]);

  // Show a chosen colour straight away. Leaving the page without saving puts the saved colour back.
  useEffect(() => {
    if (HEX.test(form.primaryColor)) applyTheme(form.primaryColor);
  }, [form.primaryColor]);
  useEffect(() => () => applyTheme(brand.primaryColor), [brand.primaryColor]);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['system-settings'] });
    qc.invalidateQueries({ queryKey: ['branding'] });
  };
  const save = useMutation({
    mutationFn: () => updateSettings(form),
    onSuccess: () => { toast.success('Settings saved'); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const upload = useMutation({
    mutationFn: uploadLogo,
    onSuccess: () => { toast.success('Logo updated'); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: removeLogo,
    onSuccess: () => { toast.success('Logo removed'); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });

  const uploadIcon = useMutation({
    mutationFn: uploadFavicon,
    onSuccess: () => { toast.success('Favicon updated'); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const removeIcon = useMutation({
    mutationFn: removeFavicon,
    onSuccess: () => { toast.success('Favicon removed'); refresh(); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!allowed) {
    return (
      <div className="space-y-6">
        <PageHeading title="Settings" description="Institution configuration and system preferences." hideBack />
        <p className="text-sm text-muted-foreground">You do not have permission to change the system settings.</p>
      </div>
    );
  }

  const logo = logoSrc(brand);
  const icon = faviconSrc(brand);
  const s = q.data;
  const dirty = s
    ? (Object.keys(form) as (keyof Form)[]).some((k) => form[k] !== ((s[k as keyof typeof s] as string | null) ?? ''))
    : false;
  const valid = form.universityName.trim() && form.shortName.trim() && form.systemTitle.trim() && HEX.test(form.primaryColor) && form.currencySymbol.trim();

  const pickLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast.error('The logo must be 2 MB or smaller'); return; }
    upload.mutate(file);
  };

  const pickIcon = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 512 * 1024) { toast.error('The favicon must be 512 KB or smaller'); return; }
    uploadIcon.mutate(file);
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="Settings"
        description="The name, logo and colour of your institution, shown across the system and on printed documents."
        hideBack
        actions={
          <Button onClick={() => save.mutate()} disabled={!dirty || !valid || save.isPending}>
            {save.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        }
      />

      {q.isLoading ? (
        <div className="space-y-3">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-40" />)}</div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" /> Institution</CardTitle>
              <CardDescription>Used on the login page, invoices, receipts and emails.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="universityName">University name</Label>
                <Input id="universityName" value={form.universityName} onChange={set('universityName')} maxLength={120} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="shortName">Short name</Label>
                  <Input id="shortName" value={form.shortName} onChange={set('shortName')} maxLength={20} placeholder="PUST" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="systemTitle">System name</Label>
                  <Input id="systemTitle" value={form.systemTitle} onChange={set('systemTitle')} maxLength={60} placeholder="University ERP" />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">The system name appears in the browser tab and in emails.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><ImageIcon className="h-5 w-5" /> Logo</CardTitle>
              <CardDescription>PNG, JPG or WEBP, up to 2 MB. A wide logo on a transparent or white background works best.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex h-28 items-center justify-center rounded-md border bg-muted/40 p-3">
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo} alt="Current logo" className="max-h-full max-w-full object-contain" />
                ) : (
                  <p className="text-sm text-muted-foreground">No logo uploaded. The default logo is shown.</p>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pickLogo} />
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={upload.isPending}>
                  <Upload className="h-4 w-4" /> {upload.isPending ? 'Uploading…' : logo ? 'Replace logo' : 'Upload logo'}
                </Button>
                {logo ? (
                  <Button variant="ghost" onClick={() => remove.mutate()} disabled={remove.isPending}>Remove</Button>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Globe className="h-5 w-5" /> Favicon</CardTitle>
              <CardDescription>The small icon in the browser tab. Use a square image (PNG, JPG or WEBP, up to 512 KB), ideally 64 × 64 or larger.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-md border bg-muted/40 p-2">
                  {icon ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={icon} alt="Current favicon" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <span className="text-center text-[10px] text-muted-foreground">Default icon</span>
                  )}
                </div>
                <input ref={iconRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={pickIcon} />
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => iconRef.current?.click()} disabled={uploadIcon.isPending}>
                    <Upload className="h-4 w-4" /> {uploadIcon.isPending ? 'Uploading…' : icon ? 'Replace favicon' : 'Upload favicon'}
                  </Button>
                  {icon ? <Button variant="ghost" onClick={() => removeIcon.mutate()} disabled={removeIcon.isPending}>Remove</Button> : null}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Palette className="h-5 w-5" /> Brand colour</CardTitle>
              <CardDescription>Buttons, links and highlights across the system. You see the change as you pick; it is kept when you save.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p.color}
                    type="button"
                    title={p.name}
                    aria-label={p.name}
                    onClick={() => setForm((f) => ({ ...f, primaryColor: p.color }))}
                    className={`h-8 w-8 rounded-full border-2 ${form.primaryColor.toLowerCase() === p.color ? 'border-foreground' : 'border-transparent'}`}
                    style={{ backgroundColor: p.color }}
                  />
                ))}
              </div>
              <div className="flex items-end gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="colorPicker">Pick</Label>
                  <input
                    id="colorPicker"
                    type="color"
                    value={HEX.test(form.primaryColor) ? form.primaryColor : '#1450d2'}
                    onChange={set('primaryColor')}
                    className="h-10 w-16 cursor-pointer rounded-md border bg-background p-1"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="primaryColor">Hex code</Label>
                  <Input id="primaryColor" value={form.primaryColor} onChange={set('primaryColor')} className="w-32 font-mono" maxLength={7} />
                </div>
                <Button variant="ghost" size="sm" onClick={() => setForm((f) => ({ ...f, primaryColor: '#1450d2' }))}>Reset</Button>
              </div>
              {!HEX.test(form.primaryColor) ? <p className="text-sm text-destructive">Use a hex colour such as #1450d2.</p> : null}
              <div className="flex flex-wrap items-center gap-3 rounded-md border bg-muted/30 p-3">
                <Button size="sm">Primary button</Button>
                <Button size="sm" variant="outline">Outline</Button>
                <span className="text-sm font-medium text-primary">Link text</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Contact className="h-5 w-5" /> Contact and currency</CardTitle>
              <CardDescription>Printed under the university name on invoices and receipts. Leave a field empty to leave it out.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="address">Address</Label>
                <Input id="address" value={form.address} onChange={set('address')} maxLength={300} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="phone">Phone</Label>
                  <Input id="phone" value={form.phone} onChange={set('phone')} maxLength={40} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" value={form.email} onChange={set('email')} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="website">Website</Label>
                  <Input id="website" value={form.website} onChange={set('website')} maxLength={200} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="currencySymbol">Currency symbol</Label>
                  <Input id="currencySymbol" value={form.currencySymbol} onChange={set('currencySymbol')} maxLength={6} className="w-24" placeholder="$" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
