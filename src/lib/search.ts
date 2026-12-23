// Ranking for the site-wide search (Ctrl/⌘ K). Pure so it can be tested.

export type SearchItem = {
  kind: "stock" | "page";
  label: string; // e.g. "ZSUG" or "Yield Curve"
  sub?: string; // e.g. "Zambia Sugar Plc · Consumer Staples"
  href: string;
  keywords?: string; // extra words to match, lower-case
};

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s/-]/gu, " ").replace(/\s+/g, " ").trim();

/** Higher is better; 0 means no match. */
export function score(q: string, item: SearchItem): number {
  const query = norm(q);
  if (!query) return 0;
  const label = norm(item.label);
  const hay = norm(`${item.label} ${item.sub ?? ""} ${item.keywords ?? ""}`);
  const words = hay.split(" ");
  const stock = item.kind === "stock";
  if (label === query) return stock ? 100 : 90;
  if (label.startsWith(query)) return stock ? 80 : 70;
  const terms = query.split(" ");
  // Every term must match the start of some word, or appear inside the text.
  let s = 0;
  for (const t of terms) {
    if (words.some((w) => w.startsWith(t))) s += 20;
    else if (hay.includes(t)) s += 8;
    else return 0;
  }
  return s + (stock ? 5 : 0);
}

/** Best matches first; ties keep stocks before pages, then alphabetical. */
export function search(q: string, items: SearchItem[], limit = 12): SearchItem[] {
  return items
    .map((item) => ({ item, s: score(q, item) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || (a.item.kind === b.item.kind ? a.item.label.localeCompare(b.item.label) : a.item.kind === "stock" ? -1 : 1))
    .slice(0, limit)
    .map((x) => x.item);
}
