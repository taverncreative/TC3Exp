import type { Metadata } from 'next';
import { CartProvider } from '@/lib/cart-context';
import { CustomFontLoader } from '@/components/custom-font-loader';
import { SiteHeader } from '@/components/site-header';
import './globals.css';

export const metadata: Metadata = {
  title: 'TC3 — Wedding Stationery',
  description: 'Personalise your wedding invitations',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,600;1,400&family=Dancing+Script:wght@400;700&family=Montserrat:wght@300;400;500;600&family=Playfair+Display:ital,wght@0,400;0,700;1,400&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-brand-50 text-brand-900 antialiased font-sans">
        <CartProvider>
          <CustomFontLoader />
          <SiteHeader />
          {children}
        </CartProvider>
      </body>
    </html>
  );
}
