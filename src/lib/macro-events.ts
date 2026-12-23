// Dated macro events shown on the Macro dashboard and the calendar, so the
// kwacha and the street dollar premium can be read against them (and used
// as event dates in studies). Add an entry only from a primary or reported
// source, with its link. IMF arrangement sizes are set in SDR; US$ figures
// are as reported at the time.

export type MacroEventKind = "imf-approval" | "imf-staff-agreement" | "imf-review" | "imf-disbursement";

export type MacroEvent = {
  date: string; // YYYY-MM-DD
  kind: MacroEventKind;
  title: string;
  detail: string;
  source: string;
};

export const KIND_LABEL: Record<MacroEventKind, string> = {
  "imf-approval": "IMF approval",
  "imf-staff-agreement": "IMF staff-level agreement",
  "imf-review": "IMF programme review",
  "imf-disbursement": "IMF disbursement",
};

export const MACRO_EVENTS: MacroEvent[] = [
  {
    date: "2022-08-31",
    kind: "imf-approval",
    title: "IMF approves 38-month Extended Credit Facility (about US$1.3bn)",
    detail: "Programme backing Zambia's debt restructuring; about US$185m available immediately. It ended in January 2026.",
    source: "https://www.imf.org/en/Countries/ZMB",
  },
  {
    date: "2026-10-09",
    kind: "imf-staff-agreement",
    title: "Staff-level agreement on a new IMF programme",
    detail: "Board approval was conditional on prior actions: the 2027 budget, the Anti-Corruption Bill and reopening TAZAMA open-access fuel tenders.",
    source: "https://diggers.news/business/2026/12/15/imf-approves-1-43bn-credit-facility-for-zambia/",
  },
  {
    date: "2026-12-14",
    kind: "imf-approval",
    title: "IMF approves 36-month Extended Credit Facility (SDR 1,076m, about US$1.43bn)",
    detail: "110% of quota. Debt judged sustainable but at high risk of distress; growth projected at 5.6% in 2026 and 4.9% in 2027.",
    source: "https://www.zambiamonitor.com/imf-approves-1-43-billion-loan-programme-for-zambia-unlocks-205-million/",
  },
  {
    date: "2026-12-14",
    kind: "imf-disbursement",
    title: "Immediate disbursement of SDR 153.7m (about US$205m)",
    detail: "For balance-of-payments needs, budget financing and rebuilding reserves. Later tranches depend on programme reviews.",
    source: "https://www.zambiamonitor.com/imf-approves-1-43-billion-loan-programme-for-zambia-unlocks-205-million/",
  },
];

/** Short labels for chart markers, which must fit on a phone-width chart. */
export const MARKER_LABEL: Record<MacroEventKind, string> = {
  "imf-approval": "IMF board",
  "imf-staff-agreement": "IMF staff deal",
  "imf-review": "IMF review",
  "imf-disbursement": "IMF $",
};

/** Events sorted newest first, optionally of some kinds. */
export function macroEvents(kinds?: MacroEventKind[]): MacroEvent[] {
  return MACRO_EVENTS.filter((e) => !kinds || kinds.includes(e.kind)).sort((a, b) => b.date.localeCompare(a.date) || a.kind.localeCompare(b.kind));
}

/**
 * Places each event on the first chart date on or after it (charts use a
 * category axis, so a marker needs an x that exists in the data). Events
 * outside the series' range are dropped; events landing on one date merge.
 */
export function eventMarkers(dates: string[], events: MacroEvent[]): { x: string; label: string }[] {
  if (!dates.length) return [];
  const sorted = [...dates].sort();
  const out = new Map<string, string[]>();
  for (const e of events) {
    if (e.date < sorted[0]) continue;
    const x = sorted.find((d) => d >= e.date);
    if (!x) continue;
    out.set(x, [...(out.get(x) || []), MARKER_LABEL[e.kind]]);
  }
  return [...out].map(([x, labels]) => ({ x, label: [...new Set(labels)].join(" + ") }));
}

/**
 * Simple event window: the last value on or before `days` calendar days
 * ahead of the event, and the last value on or before `days` after it.
 * Returns null when either side has no data yet.
 */
export function eventWindow(rows: { date: string; value: number }[], date: string, days = 5): { before: number; after: number; change: number; changePct: number } | null {
  const shift = (n: number) => new Date(Date.parse(date + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const from = shift(-days);
  const to = shift(days);
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const at = (limit: string) => { let v: number | null = null; for (const r of sorted) { if (r.date <= limit) v = r.value; else break; } return v; };
  const before = at(from);
  const last = sorted[sorted.length - 1];
  if (before === null || !last || last.date < to) return null;
  const after = at(to);
  if (after === null) return null;
  return { before, after, change: after - before, changePct: ((after - before) / before) * 100 };
}
