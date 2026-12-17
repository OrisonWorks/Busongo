import Link from "next/link";
import { prisma } from "@/lib/db";
import { WEB3_ENABLED } from "@/config/features";

/** Tiny "✓ verifiable" link next to a figure whose proof exists on the Busongo Ledger AND matches the number being displayed.
 *  Renders nothing when there's no proof — or when a same-day correction means the proof certifies a different value. */
export default async function ProofBadge({ series, date, tenor, value }: { series: string; date?: string | null; tenor?: string; value?: number | null }) {
  if (!WEB3_ENABLED || !date) return null;
  const proofs = await prisma.proof.findMany({
    where: { kind: "series", refId: `${series}:${tenor ? `${tenor}:` : ""}${date}` },
    orderBy: { createdAt: "desc" },
    select: { hash: true, txHash: true, payload: true },
  });
  // A same-day correction can leave several proofs under one refId; only a proof whose recorded value matches what the page shows counts.
  const certified = (p: (typeof proofs)[number]) => {
    if (value == null) return true;
    const d = (p.payload as { data?: { value?: number; yield?: number } })?.data;
    const v = d?.value ?? d?.yield;
    return typeof v === "number" && Math.abs(v - value) < 1e-9;
  };
  const p = proofs.find(certified);
  if (!p) return null;
  return (
    <Link href={`/verify/${p.hash}`} title="This figure is anchored on the public ledger — open the record and verify it yourself" className="ml-1.5 align-middle text-[10px] font-medium text-up hover:underline">
      ✓ verifiable{p.txHash ? "" : " (pending)"}
    </Link>
  );
}
