import Link from "next/link";
import { prisma } from "@/lib/db";
import { SERIES } from "@/lib/feed";
import { brand } from "@/config/brand";
import { WEB3_ENABLED } from "@/config/features";
import { fmtDate } from "@/lib/format";

export const revalidate = 3600;
export const metadata = { title: "Developers", description: "Build on open, verifiable Zambian market data: free JSON/CSV feeds, embeddable charts and on-chain proofs you can check yourself." };

export default async function Page() {
  const base = brand.siteUrl;
  const proofs = WEB3_ENABLED
    ? await prisma.proof.findMany({
        where: { kind: { in: ["market-data", "roadmap-tally"] }, txHash: { not: null } },
        orderBy: { createdAt: "desc" },
        take: 6,
        select: { hash: true, kind: true, refId: true, txHash: true, createdAt: true },
      })
    : [];
  return (
    <div className="mx-auto max-w-[1100px] px-4 py-16">
      <h1 className="text-4xl font-bold">Build on Zambian market data</h1>
      <p className="mt-3 max-w-3xl text-muted">
        {brand.name} is open infrastructure for Zambian markets. Every figure we publish is free to reuse, and the important ones are stamped onto a public blockchain so you never have to take our word for them — <strong className="text-fg">verify, don’t trust.</strong> No keys, no sign-up, no fees.
      </p>

      <div className="mt-10 grid gap-4 md:grid-cols-3">
        <div className="card p-5">
          <h2 className="font-semibold">1. Open data feeds</h2>
          <p className="mt-2 text-sm text-muted">LASI, GRZ T-bill and bond yields, USD/ZMW, policy rate and inflation as JSON, CSV or embeddable charts — straight from your browser or app, cross-origin enabled.</p>
          <p className="mt-3 text-sm"><Link href="/data" className="text-brand hover:underline">Full API documentation →</Link></p>
        </div>
        <div className="card p-5">
          <h2 className="font-semibold">2. Verifiable by design</h2>
          <p className="mt-2 text-sm text-muted">Each day’s reference data is hashed (SHA-256) and the hash written to NEAR, a public blockchain. Altering a figure afterwards would break the hash — anyone can check.</p>
          {WEB3_ENABLED && <p className="mt-3 text-sm"><a href="#verify" className="text-brand hover:underline">How to verify →</a> · <a href="/proofs" className="text-brand hover:underline">Proof history →</a></p>}
        </div>
        <div className="card p-5">
          <h2 className="font-semibold">3. Community-governed</h2>
          <p className="mt-2 text-sm text-muted">Users vote on what gets built next, and the daily vote tally itself is anchored on-chain — so even our governance can’t be quietly rewritten.</p>
          <p className="mt-3 text-sm"><Link href="/roadmap" className="text-brand hover:underline">See the roadmap →</Link></p>
        </div>
      </div>

      <h2 className="mt-14 text-2xl font-bold">Quickstart</h2>
      <pre className="card mt-3 overflow-x-auto p-4 text-xs">{`# List every series
curl ${base}/api/v1

# LASI history as JSON
curl ${base}/api/v1/lasi

# T-bill auction yields as CSV
curl "${base}/api/v1/tbills.csv"

# USD/ZMW since a date
curl "${base}/api/v1/usdzmw?from=2026-01-01"`}</pre>

      <div className="card mt-6 overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-left text-muted"><tr><th className="p-3">Series</th><th className="p-3">Source</th><th className="p-3">Get it</th></tr></thead>
          <tbody>
            {SERIES.map((s) => (
              <tr key={s.id} className="border-t border-line">
                <td className="p-3"><div className="font-medium">{s.title}</div><code className="text-xs text-muted">{s.id}</code></td>
                <td className="p-3 text-muted">{s.source}</td>
                <td className="whitespace-nowrap p-3"><a className="text-brand" href={`/api/v1/${s.id}`}>JSON</a> · <a className="text-brand" href={`/api/v1/${s.id}.csv`}>CSV</a> · <a className="text-brand" href={`/embed/${s.id}`} target="_blank" rel="noopener">Chart</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {WEB3_ENABLED && (
        <>
          <h2 id="verify" className="mt-14 scroll-mt-20 text-2xl font-bold">The Busongo Ledger: how to verify anything</h2>
          <div className="mt-3 max-w-3xl space-y-3 text-muted">
            <p>Every day at market close we take the reference figures — LASI close, the latest T-bill auction yields, USD/ZMW — arrange them in a fixed JSON format, hash them with SHA-256, and write that hash to a public key on the NEAR blockchain. The hash is a fingerprint: change one digit anywhere in the data and the fingerprint changes completely.</p>
            <p>To check a figure yourself:</p>
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              <li>Open any record below and read its canonical JSON.</li>
              <li>Hash it with SHA-256 (<code>shasum -a 256</code>, or any online tool) and compare — the hash must match.</li>
              <li>Follow the transaction link to confirm the hash was written to the public blockchain on that date. It cannot have been changed since.</li>
            </ol>
            <p className="text-sm">The chain never stores the data itself — only the fingerprint. That’s deliberate: the blockchain does what it’s good at (proof), and open infrastructure does what it’s good at (serving data fast and free, even on a 2G phone).</p>
          </div>

          {proofs.length > 0 && (
            <div className="card mt-6 overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead className="text-left text-muted"><tr><th className="p-3">Record</th><th className="p-3">Reference</th><th className="p-3">Anchored</th><th className="p-3">Verify</th></tr></thead>
                <tbody>
                  {proofs.map((p) => (
                    <tr key={p.hash} className="border-t border-line">
                      <td className="p-3">{p.kind === "market-data" ? "Daily market data" : "Roadmap vote tally"}</td>
                      <td className="p-3 text-muted">{p.refId}</td>
                      <td className="p-3 text-muted">{fmtDate(p.createdAt)}{p.txHash ? " · on-chain" : " · pending"}</td>
                      <td className="p-3"><Link className="text-brand hover:underline" href={`/verify/${p.hash}`}>Open record →</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <h2 className="mt-14 text-2xl font-bold">What you can build</h2>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">
        <li>Classroom exercises and student research with real Zambian numbers.</li>
        <li>News articles with embedded, auto-updating LASI or yield charts.</li>
        <li>Dashboards, bots or analysis notebooks pulling the CSV feeds.</li>
        <li>Independent audits of our published figures against their proofs.</li>
      </ul>

      <h2 className="mt-14 text-2xl font-bold">Terms</h2>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">
        <li>Free to use with credit to {brand.name} and a link back. Index-level and official summary figures only — not individual stock prices.</li>
        <li>Figures come from public LuSE and Bank of Zambia releases, may be delayed or contain errors, and are provided as is.</li>
        <li>For research and education only. Nothing here is investment advice, and no trading or payments happen anywhere on {brand.name}.</li>
      </ul>
    </div>
  );
}
