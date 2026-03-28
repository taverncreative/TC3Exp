import Link from 'next/link';

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="text-center">
        <h1 className="text-2xl font-medium tracking-tight mb-4">
          TC3 Wedding Stationery
        </h1>
        <Link
          href="/invitations"
          className="inline-block px-6 py-3 bg-brand-900 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity"
        >
          Browse Invitations
        </Link>
      </div>
    </main>
  );
}
