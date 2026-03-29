import Link from 'next/link';

export default function PreferencesPage() {
  return (
    <div className="min-h-screen">
      <main className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="text-xl font-medium tracking-tight mb-6">Communication Preferences</h1>

        <div className="rounded-lg border border-brand-200/60 bg-white p-8 text-center">
          <p className="text-sm text-brand-900/50 mb-2">Manage your email preferences and newsletter subscription.</p>
          <p className="text-xs text-brand-900/30">Coming soon</p>
        </div>
      </main>
    </div>
  );
}
