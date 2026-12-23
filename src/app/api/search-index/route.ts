import { NextResponse } from "next/server";
import { getQuotes } from "@/lib/market";
import { CRYPTO_ENABLED } from "@/config/features";

// Everything the site-wide search needs about securities, fetched once when
// the search box first opens. Public market data only.
export const revalidate = 3600;

export async function GET() {
  const [eq, cr] = await Promise.all([getQuotes("EQUITY"), CRYPTO_ENABLED ? getQuotes("CRYPTO") : Promise.resolve([])]);
  const stocks = [...eq, ...cr].map((q) => ({
    symbol: q.symbol,
    name: q.name,
    sector: q.sector,
    crypto: q.assetClass === "CRYPTO",
    close: q.close,
    changePct: q.changePct == null ? null : Math.round(q.changePct * 100) / 100,
  }));
  return NextResponse.json({ stocks }, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
}
