"use client";
import Link from "next/link";
import { useEffect } from "react";

// Shown when a page fails to load (for example the database is briefly
// unreachable), instead of a blank screen.
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="card mx-auto mt-8 max-w-xl p-8 text-center" role="alert">
      <h1 className="text-xl font-semibold">This page didn&apos;t load</h1>
      <p className="mt-2 text-sm text-muted">Usually this is brief: the market data service took too long to answer. Try again in a moment.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={reset} className="btn btn-primary">Try again</button>
        <Link href="/kwacha-today" className="btn btn-ghost">Kwacha Today</Link>
      </div>
      {error.digest && <p className="mt-4 text-[11px] text-muted">Reference: {error.digest}</p>}
    </div>
  );
}
