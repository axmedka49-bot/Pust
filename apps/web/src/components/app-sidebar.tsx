'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { breadcrumbs, buildNavigation, type NavItem } from '@/config/nav';
import { cn } from '@/lib/utils';
import { useBranding } from '@/components/brand-provider';
import { logoSrc } from '@/lib/branding';

export function useNavigation() {
  const { user } = useAuth();
  const pathname = usePathname();
  const sections = buildNavigation({ roles: user?.roles ?? [], permissions: user?.permissions ?? [] });
  return { sections, pathname, trail: breadcrumbs(sections, pathname) };
}

const itemCls = (active: boolean) =>
  cn(
    'flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
    active ? 'bg-primary text-primary-foreground' : 'text-foreground/80 hover:bg-accent hover:text-accent-foreground',
  );

function Item({
  item,
  collapsed,
  trail,
  onExpand,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  trail: { title: string }[];
  onExpand: () => void;
  onNavigate?: () => void;
}) {
  const current = trail[0]?.title === item.title;
  const [open, setOpen] = useState<boolean | null>(null);
  const expanded = open ?? current;

  if (!item.children) {
    return (
      <Link href={item.href!} title={item.title} onClick={onNavigate} className={itemCls(current)}>
        <item.icon className="h-4 w-4 shrink-0" />
        {!collapsed && <span>{item.title}</span>}
      </Link>
    );
  }

  return (
    <>
      <button
        type="button"
        title={item.title}
        aria-expanded={!collapsed && expanded}
        onClick={() => (collapsed ? (onExpand(), setOpen(true)) : setOpen(!expanded))}
        className={cn(itemCls(collapsed && current), !collapsed && current && 'text-primary')}
      >
        <item.icon className="h-4 w-4 shrink-0" />
        {!collapsed && (
          <>
            <span className="flex-1 text-left">{item.title}</span>
            <ChevronDown className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')} />
          </>
        )}
      </button>
      {!collapsed && expanded && (
        <ul className="ml-5 mt-1 space-y-0.5 border-l pl-3">
          {item.children.map((child) => {
            const active = current && trail[1]?.title === child.title;
            return (
              <li key={child.href}>
                <Link
                  href={child.href}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'block rounded-md px-3 py-1.5 text-sm',
                    active ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:bg-accent',
                  )}
                >
                  {child.title}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export function SidebarContent({
  collapsed,
  onToggle,
  onNavigate,
}: {
  collapsed: boolean;
  /** Absent in the mobile drawer, which cannot collapse. */
  onToggle?: () => void;
  onNavigate?: () => void;
}) {
  const { sections, trail } = useNavigation();
  const brand = useBranding();
  const logo = logoSrc(brand);

  return (
    <div className="flex h-full flex-col bg-card">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-3">
        {!collapsed && (
          logo ? (
            // The logo is uploaded by the institution and served by the API, so it is not a build-time image.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt={brand.universityName} className="h-8 w-auto max-w-[170px] object-contain" />
          ) : (
            <Image src="/pust_logo.png" alt={brand.shortName} width={140} height={40} className="h-8 w-auto object-contain" priority />
          )
        )}
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-md p-2 text-muted-foreground hover:bg-accent"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        )}
      </div>
      <nav aria-label="Main" className="flex-1 space-y-4 overflow-y-auto p-2">
        {sections.map((section) => (
          <div key={section.label}>
            {!collapsed && (
              <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {section.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => (
                <li key={item.title}>
                  <Item
                    item={item}
                    collapsed={collapsed}
                    trail={trail}
                    onExpand={() => onToggle?.()}
                    onNavigate={onNavigate}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}
