import Link from 'next/link';

export default function AccountPage() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50 bg-brand-50/95 backdrop-blur-sm border-b border-brand-200/40">
        <div className="max-w-4xl mx-auto px-4 h-12 flex items-center justify-between">
          <Link href="/invitations" className="text-sm font-medium text-brand-900/70">
            TC3
          </Link>
          <div className="flex items-center gap-4">
            <Link href="/invitations" className="text-sm text-brand-900/50 hover:text-brand-900 transition-colors">
              Browse Designs
            </Link>
            <span className="text-sm text-brand-900/50">My Account</span>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="text-xl font-medium tracking-tight mb-8">Your Dashboard</h1>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Current Orders */}
          <DashboardCard
            title="Current Orders"
            icon="📦"
            description="View and manage your active orders. Edit designs before your print deadline."
            linkText="View Orders"
            linkHref="/account/orders"
          />

          {/* Order History */}
          <DashboardCard
            title="Order History"
            icon="📋"
            description="View all your past orders and reorder previous designs."
            linkText="View History"
            linkHref="/account/orders"
          />

          {/* Account Settings */}
          <DashboardCard
            title="Account Settings"
            icon="⚙️"
            description="Manage your name, email, shipping address and password."
            linkText="Edit Settings"
            linkHref="/account/settings"
          />

          {/* Invoices */}
          <DashboardCard
            title="Invoices"
            icon="🧾"
            description="Download invoices and receipts for your orders."
            linkText="View Invoices"
            linkHref="/account/invoices"
          />

          {/* Saved Designs */}
          <DashboardCard
            title="Saved Designs"
            icon="💾"
            description="Access your saved invitation designs and continue editing."
            linkText="View Designs"
            linkHref="/account/designs"
          />

          {/* Get Help */}
          <DashboardCard
            title="Get Help"
            icon="💬"
            description="Questions about your order? Our team is here to help."
            linkText="Contact Support"
            linkHref="/account/help"
          />

          {/* Mailing List */}
          <DashboardCard
            title="Stay in Touch"
            icon="💌"
            description="Get updates on new designs, seasonal collections and exclusive offers."
            linkText="Manage Preferences"
            linkHref="/account/preferences"
          />

          {/* Refer a Friend */}
          <DashboardCard
            title="Refer a Friend"
            icon="🎁"
            description="Share the love — refer a friend and both receive a discount."
            linkText="Get Referral Link"
            linkHref="/account/referral"
          />
        </div>
      </main>
    </div>
  );
}

function DashboardCard({
  title,
  icon,
  description,
  linkText,
  linkHref,
}: {
  title: string;
  icon: string;
  description: string;
  linkText: string;
  linkHref: string;
}) {
  return (
    <div className="rounded-lg border border-brand-200/60 bg-white p-5 flex flex-col">
      <div className="flex items-start gap-3 mb-3">
        <span className="text-xl">{icon}</span>
        <h2 className="text-sm font-medium text-brand-900">{title}</h2>
      </div>
      <p className="text-xs text-brand-900/50 mb-4 flex-1">{description}</p>
      <Link
        href={linkHref}
        className="text-xs font-medium text-brand-900/60 hover:text-brand-900 transition-colors"
      >
        {linkText} →
      </Link>
    </div>
  );
}
