"use client";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { PRODUCTS, RESOURCES } from "@/config/nav";
import { search, type SearchItem } from "@/lib/search";

type Stock = { symbol: string; name: string; sector: string | null; crypto: boolean; close: number | null; changePct: number | null };
const RECENT_KEY = "busongo:recent-search:v1";
const EXTRA_PAGES: SearchItem[] = [
  { kind: "page", label: "Kwacha Today", sub: "The dollar, prices and rates in plain words", href: "/kwacha-today", keywords: "dollar usd exchange rate inflation" },
  { kind: "page", label: "Dashboard", sub: "Your markets, strategies and alerts", href: "/dashboard" },
  { kind: "page", label: "All Stocks", sub: "Every LuSE share with its latest price", href: "/stocks", keywords: "shares equities list" },
  { kind: "page", label: "Yield Curve", sub: "GRZ bond and T-bill yields by tenor", href: "/fixed-income/yield-curve", keywords: "bonds treasury" },
  { kind: "page", label: "T-Bill Auctions", sub: "Every Bank of Zambia treasury bill auction", href: "/fixed-income/tbills", keywords: "treasury bills t-bill" },
  { kind: "page", label: "Bond Auctions", sub: "GRZ bond auction results", href: "/fixed-income/bonds" },
  { kind: "page", label: "Calculators", sub: "T-bill and bond returns after tax", href: "/fixed-income/calculator", keywords: "t-bill calculator interest" },
  { kind: "page", label: "Heatmap", sub: "LuSE shares coloured by today's move", href: "/market/heatmap" },
  { kind: "page", label: "Top movers", sub: "Biggest gainers and losers", href: "/market/movers", keywords: "gainers losers" },
];

const fmtPrice = (n: number | null) => (n == null ? "" : `K${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`);

export default function SearchPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [stocks, setStocks] = useState<Stock[] | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const router = useRouter();
  const listId = useId();

  const show = useCallback(() => {
    opener.current = document.activeElement as HTMLElement | null;
    try { setRecent(JSON.parse(localStorage.getItem(RECENT_KEY) || "[]")); } catch { setRecent([]); }
    setOpen(true);
  }, []);
  const close = useCallback(() => {
    setOpen(false);
    setQ("");
    setActive(0);
    opener.current?.focus?.();
  }, []);

  // Ctrl/⌘ K anywhere, or "/" when not typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (open) close(); else show(); }
      else if (e.key === "/" && !typing && !open) { e.preventDefault(); show(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, show, close]);

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    if (!stocks) fetch("/api/search-index").then((r) => r.json()).then((d) => setStocks(d.stocks || [])).catch(() => setStocks([]));
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [open, stocks]);

  const items = useMemo<SearchItem[]>(() => {
    const pages = [...PRODUCTS.flatMap((g) => g.items), ...RESOURCES].map((i) => ({ kind: "page" as const, label: i.label, sub: i.desc, href: i.href }));
    const seen = new Set<string>();
    const all = [
      ...(stocks || []).map((s) => ({ kind: "stock" as const, label: s.symbol, sub: [s.name, s.sector, s.close != null ? `${fmtPrice(s.close)}${s.changePct != null ? ` (${s.changePct > 0 ? "+" : ""}${s.changePct}%)` : ""}` : ""].filter(Boolean).join(" · "), href: `/${s.crypto ? "crypto" : "stocks"}/${encodeURIComponent(s.symbol)}`, keywords: s.name.toLowerCase() })),
      ...EXTRA_PAGES,
      ...pages,
    ];
    return all.filter((i) => (seen.has(i.href) ? false : (seen.add(i.href), true)));
  }, [stocks]);

  const results = useMemo(() => {
    if (q.trim()) return search(q, items, 12);
    const byHref = new Map(items.map((i) => [i.href, i]));
    const rec = recent.map((h) => byHref.get(h)).filter(Boolean) as SearchItem[];
    const starters = ["/kwacha-today", "/market", "/fixed-income/yield-curve", "/scanner", "/backtester"].map((h) => byHref.get(h)).filter(Boolean) as SearchItem[];
    return [...rec, ...starters.filter((s) => !rec.includes(s))].slice(0, 8);
  }, [q, items, recent]);

  const go = (item: SearchItem) => {
    const next = [item.href, ...recent.filter((h) => h !== item.href)].slice(0, 5);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch {}
    setOpen(false);
    setQ("");
    setActive(0);
    router.push(item.href);
  };

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter" && results[active]) { e.preventDefault(); go(results[active]); }
    else if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "Tab") e.preventDefault(); // keep focus in the dialog; arrows move through results
  };

  return (
    <>
      {/* One search window; a wide button on desktop, an icon on phones. */}
      <button type="button" onClick={show} aria-label="Search stocks and tools" className="grid h-9 w-9 place-items-center xl:hidden rounded-lg border border-line text-muted hover:text-fg">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      </button>
      <button type="button" onClick={show} className="hidden h-9 w-36 items-center gap-2 whitespace-nowrap rounded-lg border border-line bg-panel px-3 text-sm text-muted hover:border-brand/40 hover:text-fg xl:flex 2xl:w-60">
          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <span className="flex-1 truncate text-left">Search…</span>
          <kbd className="hidden rounded border border-line px-1.5 text-[11px] 2xl:inline">Ctrl K</kbd>
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/60 px-3 pt-[10vh] backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <div role="dialog" aria-modal="true" aria-label="Search Busongo" className="card w-full max-w-xl overflow-hidden shadow-2xl">
            <div className="flex items-center gap-2 border-b-2 border-line px-4 focus-within:border-brand">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <input
                ref={input}
                value={q}
                onChange={(e) => { setQ(e.target.value); setActive(0); }}
                onKeyDown={onInputKey}
                placeholder="Search a share (ZSUG, Zanaco…) or a tool"
                className="search-input h-14 min-w-0 flex-1 bg-transparent text-base"
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
                aria-autocomplete="list"
              />
              <button type="button" onClick={close} className="rounded border border-line px-1.5 text-[11px] text-muted">Esc</button>
            </div>
            <ul id={listId} role="listbox" aria-label="Results" className="max-h-[60vh] overflow-y-auto p-2">
              {!q.trim() && <li role="presentation" className="px-2 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{recent.length ? "Recent and popular" : "Popular"}</li>}
              {results.map((r, i) => (
                <li
                  key={r.href}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseMove={() => setActive(i)}
                  onClick={() => go(r)}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 ${i === active ? "bg-brand/15" : ""}`}
                >
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-md text-[10px] font-bold ${r.kind === "stock" ? "bg-sky-500/15 text-sky-300" : "bg-panel2 text-muted"}`}>{r.kind === "stock" ? "LuSE" : "Go"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{r.label}</span>
                    {r.sub && <span className="block truncate text-xs text-muted">{r.sub}</span>}
                  </span>
                  {i === active && <span aria-hidden="true" className="text-xs text-muted">↵</span>}
                </li>
              ))}
              {q.trim() && !results.length && <li role="presentation" className="px-3 py-6 text-center text-sm text-muted">{stocks ? `Nothing matches “${q}”.` : "Loading…"}</li>}
            </ul>
            <div className="flex gap-3 border-t border-line px-4 py-2 text-[11px] text-muted"><span>↑↓ to move</span><span>↵ to open</span><span>Esc to close</span></div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
