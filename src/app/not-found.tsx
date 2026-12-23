import Link from "next/link";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="mx-auto grid min-h-[60vh] max-w-xl place-items-center px-4 py-16 text-center">
      <div>
        <p className="text-sm font-semibold text-brand">404</p>
        <h1 className="mt-2 text-2xl font-semibold">We couldn&apos;t find that page</h1>
        <p className="mt-2 text-sm text-muted">It may have moved, or it isn&apos;t switched on yet. These are good places to start:</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/kwacha-today" className="btn btn-primary">Kwacha Today</Link>
          <Link href="/market" className="btn btn-ghost">Market Terminal</Link>
          <Link href="/fixed-income" className="btn btn-ghost">Fixed Income</Link>
          <Link href="/" className="btn btn-ghost">Home</Link>
        </div>
      </div>
    </div>
  );
}
