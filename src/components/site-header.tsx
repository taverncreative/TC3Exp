'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCart } from '@/lib/cart-context';

const NAV_LINKS = [
  { href: '/invitations', label: 'Invitations' },
  { href: '/account', label: 'Account' },
  { href: '/orders/lookup', label: 'Order Lookup' },
] as const;

const ADMIN_LINKS = [
  { href: '/admin/designs', label: 'Designs' },
  { href: '/admin/concertinas', label: 'Concertinas' },
  { href: '/admin/orders', label: 'Orders' },
  { href: '/admin/fonts', label: 'Fonts' },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const { items } = useCart();
  const isAdmin = pathname.startsWith('/admin');
  const cartCount = items.reduce((sum, item) => sum + 1, 0);

  if (isAdmin) {
    return (
      <header className="sticky top-0 z-50 bg-neutral-900 text-white">
        <div className="max-w-5xl mx-auto px-4 h-12 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/admin" className="text-xs font-mono text-neutral-400 hover:text-white transition-colors">
              ADMIN
            </Link>
            <nav className="flex items-center gap-4">
              {ADMIN_LINKS.map((link) => {
                const isActive = pathname === link.href || pathname.startsWith(link.href + '/');
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`text-xs transition-colors ${
                      isActive
                        ? 'text-white font-medium'
                        : 'text-neutral-500 hover:text-neutral-300'
                    }`}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>
          </div>
          <Link
            href="/"
            className="text-xs text-neutral-500 hover:text-neutral-300 transition-colors"
          >
            View Site
          </Link>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-50 bg-brand-50/95 backdrop-blur-sm border-b border-brand-200/40">
      <div className="max-w-5xl mx-auto px-4 h-12 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link href="/" className="text-sm font-medium text-brand-900/70 hover:text-brand-900 transition-colors">
            TC3
          </Link>
          <nav className="flex items-center gap-4">
            {NAV_LINKS.map((link) => {
              const isActive = pathname === link.href || pathname.startsWith(link.href + '/');
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`text-xs transition-colors ${
                    isActive
                      ? 'text-brand-900 font-medium'
                      : 'text-brand-900/40 hover:text-brand-900/70'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="flex items-center gap-4">
          <Link
            href="/admin"
            className="text-xs text-brand-900/30 hover:text-brand-900/60 transition-colors"
          >
            Admin
          </Link>
          <Link
            href="/cart"
            className="text-xs font-medium text-brand-900/70 hover:text-brand-900 transition-colors"
          >
            Cart{cartCount > 0 && ` (${cartCount})`}
          </Link>
        </div>
      </div>
    </header>
  );
}
