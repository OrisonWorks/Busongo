import Link from "next/link";
import { prisma } from "@/lib/db";
import { WEB3_ENABLED } from "@/config/features";
import { fmtDate } from "@/lib/format";

export const revalidate = 900;
export const metadata = { title: "Proof history", description: "Every figure Busongo anchors to the public ledger, with links to verify each one independently." };

const LABELS: Record<string, string> = {
  series: "Data point",
  "market-data": "Daily market bundle",
  "roadmap-tally": "Roadmap vote tally",
  backtest: "Backtest result",
  strategy: "Strategy",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  if (!WEB3_ENABLED) {
    return <div className="mx-auto max-w-3xl px-4 py-16"><h1 className="text-3xl font-bold">Proof history</h1><p className="mt-3 text-muted">The Busongo Ledger is not enabled in this deployment.</p></div>;
  }
  const { kind } = await searchParams;
  // Only platform reference data is listed publicly. User backtest/strategy proofs stay verify-by-link: their owners share the hash, and listing them here would disclose private trading rules and results.
  const kinds = ["series", "market-data", "roadmap-tally"];
  const proofs = await prisma.proof.findMany({
    where: kind && kinds.includes(kind) ? { kind } : { kind: { in: kinds } },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { hash: true, kind: true, refId: true, txHash: true, createdAt: true, anchoredAt: true },
  });
  return (
    <div className="mx-auto max-w-[1100px] px-4 py-16">
      <h1 className="text-4xl font-bold">Proof history</h1>
      <p className="mt-3 max-w-3xl text-muted">
        Every record below is a figure or tally whose fingerprint was written to the public ledger at the time shown. Open any of them, re-hash the content yourself, and compare — the proof either matches or it doesn’t. No account, no permission, no trust required.
      </p>
      <div className="mt-6 flex flex-wrap gap-2 text-sm">
        <Link href="/proofs" className={`btn ${!kind ? "btn-primary" : "btn-ghost"}`}>All</Link>
        {kinds.map((k) => <Link key={k} href={`/proofs?kind=${k}`} className={`btn ${kind === k ? "btn-primary" : "btn-ghost"}`}>{LABELS[k]}</Link>)}
      </div>
      <div className="card mt-6 overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-left text-muted"><tr><th className="p-3">Record</th><th className="p-3">Reference</th><th className="p-3">Anchored</th><th className="p-3">Ledger</th><th className="p-3">Verify</th></tr></thead>
          <tbody>
            {proofs.map((p) => (
              <tr key={p.hash} className="border-t border-line">
                <td className="p-3">{LABELS[p.kind] ?? p.kind}</td>
                <td className="p-3 font-mono text-xs text-muted">{p.refId ?? "—"}</td>
                <td className="p-3 text-muted">{fmtDate(p.anchoredAt ?? p.createdAt)}</td>
                <td className="p-3">{p.txHash ? <span className="text-up">on-chain</span> : <span className="text-muted">pending</span>}</td>
                <td className="p-3"><Link className="text-brand hover:underline" href={`/verify/${p.hash}`}>Open →</Link></td>
              </tr>
            ))}
            {!proofs.length && <tr><td colSpan={5} className="p-6 text-center text-muted">No proofs recorded yet — they appear after the next daily ingest.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-sm text-muted">New here? <Link href="/developers" className="text-brand hover:underline">How verification works →</Link></p>
    </div>
  );
}
