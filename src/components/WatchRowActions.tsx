"use client";
import { useState, useTransition } from "react";
import { deleteAlert, quickAlert, toggleWatch } from "@/app/(app)/actions";

/** Quick ±5% alerts and remove, on one watchlist row. */
export function QuickAlerts({ symbol }: { symbol: string }) {
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | undefined>();
  const [pending, start] = useTransition();
  const run = (pct: number) => start(async () => setMsg(await quickAlert(symbol, pct)));
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-muted">Alert me if it</span>
      <button type="button" disabled={pending} onClick={() => run(-5)} className="rounded-md border border-line px-2 py-0.5 text-xs hover:border-down/60" aria-label={`Alert me if ${symbol} falls 5%`}>falls 5%</button>
      <button type="button" disabled={pending} onClick={() => run(5)} className="rounded-md border border-line px-2 py-0.5 text-xs hover:border-up/60" aria-label={`Alert me if ${symbol} rises 5%`}>rises 5%</button>
      <span role="status" className={`text-xs ${msg?.error ? "text-down" : "text-up"}`}>{msg?.error ?? msg?.ok ?? ""}</span>
    </div>
  );
}

export function RemoveAlert({ id, label }: { id: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(() => deleteAlert(id))} aria-label={`Remove alert: ${label}`} className="ml-1 text-muted hover:text-down">×</button>
  );
}

export function Unwatch({ symbol }: { symbol: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => start(async () => { await toggleWatch(symbol); })} className="text-xs text-muted hover:text-down" aria-label={`Remove ${symbol} from watchlist`}>
      {pending ? "Removing…" : "Remove"}
    </button>
  );
}
