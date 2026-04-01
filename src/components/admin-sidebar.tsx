'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const WORKFLOW_SECTIONS = [
  {
    label: 'Setup',
    items: [
      { href: '/admin/pricing-templates', label: 'Pricing', description: 'Tier pricing tables' },
      { href: '/admin/design-templates', label: 'Design Templates', description: 'Product + layout + pricing bundles' },
      { href: '/admin/artboard-creator', label: 'Artboard Creator', description: 'Build custom layouts' },
    ],
  },
  {
    label: 'Production',
    items: [
      { href: '/admin/design-intake', label: 'Design Intake', description: 'Upload & assign artwork' },
      { href: '/admin/designs', label: 'Products', description: 'Configure & publish' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { href: '/admin/orders', label: 'Orders', description: 'Approval & print' },
      { href: '/admin/concertinas', label: 'Concertinas', description: 'Multi-panel designs' },
      { href: '/admin/gatefolds', label: 'Gatefolds', description: 'Gatefold invitations' },
      { href: '/admin/fonts', label: 'Fonts', description: 'Custom font files' },
      { href: '/admin/field-bank', label: 'Field Bank', description: 'Reusable field configs' },
    ],
  },
] as const;

export function AdminSidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-56 shrink-0 bg-neutral-900 border-r border-neutral-800 flex flex-col">
      {/* Workflow sections */}
      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
        {WORKFLOW_SECTIONS.map((section) => (
          <div key={section.label}>
            <p className="px-2 mb-1.5 text-[9px] font-semibold uppercase tracking-widest text-neutral-600">
              {section.label}
            </p>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`block rounded-md px-2 py-1.5 transition-colors ${
                      isActive
                        ? 'bg-neutral-800 text-white'
                        : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/50'
                    }`}
                  >
                    <span className="text-xs font-medium block">{item.label}</span>
                    <span className="text-[10px] text-neutral-600 block leading-tight">{item.description}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="px-3 py-3 border-t border-neutral-800">
        <Link
          href="/"
          className="block text-[10px] text-neutral-600 hover:text-neutral-400 transition-colors px-2"
        >
          View Site &rarr;
        </Link>
      </div>
    </aside>
  );
}
