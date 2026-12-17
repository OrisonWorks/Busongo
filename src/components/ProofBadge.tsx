import Link from "next/link";
import { prisma } from "@/lib/db";
import { WEB3_ENABLED } from "@/config/features";

/** Tiny "✓ verifiable" link next to a figure whose proof exists on the Busongo Ledger. Renders nothing when there's no proof. */
export default async function ProofBadge({ series, date, tenor }: { series: string; date?: string | null; tenor?: string }) {
  if (!WEB3_ENABLED || !date) return null;
  const p = await prisma.proof.findFirst({
    where: { kind: "series", refId: `${series}:${tenor ? `${tenor}:` : ""}${date}` },
    select: { hash: true, txHash: true },
  });
  if (!p) return null;
  return (
    <Link href={`/verify/${p.hash}`} title="This figure is anchored on the public ledger — open the record and verify it yourself" className="ml-1.5 align-middle text-[10px] font-medium text-up hover:underline">
      ✓ verifiable{p.txHash ? "" : " (pending)"}
    </Link>
  );
}
