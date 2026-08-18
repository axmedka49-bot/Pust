'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { useAuth } from '@/lib/auth-context';
import { buildNavigation } from '@/config/nav';
import { cn } from '@/lib/utils';

export function AppSidebar() {
  const pathname = usePathname();
  const { user } = useAuth();

  const roles = user?.roles ?? [];
  const isAdmin = roles.includes('SUPER_ADMIN');
  const sections = buildNavigation({ isAdmin, roles });

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r bg-card/50 backdrop-blur lg:flex">
      <div className="flex h-16 shrink-0 items-center gap-2 border-b px-6">
        <Image src="/pust_logo.png" alt="PUST" width={140} height={40} className="h-9 w-auto object-contain" priority />
      </div>

      <nav className="flex-1 overflow-y-auto p-4">
        <div className="flex flex-col gap-6">
          {sections.map((section) => (
            <div key={section.label}>
              <p className="mb-2 px-3 text-[13px] font-semibold uppercase tracking-wider text-foreground/60">
                {section.label}
              </p>
              <ul className="space-y-1">
                {section.items.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={cn(
                          'group flex items-center gap-3 rounded-md px-3 py-2.5 text-[15px] font-medium transition-colors',
                          active
                            ? 'bg-primary text-primary-foreground'
                            : 'text-foreground/80 hover:bg-accent hover:text-accent-foreground',
                        )}
                      >
                        <item.icon className="h-5 w-5 shrink-0" />
                        <span className="flex-1">{item.title}</span>
                        {active && (
                          <motion.span layoutId="sidebar-active" className="h-1.5 w-1.5 rounded-full bg-primary-foreground" />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>
    </aside>
  );
}