"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Thumb-reach navigation for phones: the five places people go most.
const TABS = [
  { href: "/kwacha-today", label: "Today", match: ["/kwacha-today"], icon: <path d="M12 3v2m0 14v2M5 12H3m18 0h-2M6.3 6.3 4.9 4.9m14.2 14.2-1.4-1.4M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" /> },
  { href: "/market", label: "Markets", match: ["/market"], icon: <path d="M4 19V5m0 14h16M8 15l3-4 3 2 5-6" /> },
  { href: "/stocks", label: "Stocks", match: ["/stocks", "/scanner", "/fundamentals", "/sens"], icon: <path d="M4 6h16M4 12h16M4 18h10" /> },
  { href: "/fixed-income", label: "Bonds & bills", match: ["/fixed-income", "/macro"], icon: <path d="M4 18c4-1 6-6 8-9s5-4 8-4M4 6h4m-4 6h7" /> },
  { href: "/dashboard", label: "Me", match: ["/dashboard", "/watchlist", "/alerts", "/strategies", "/journal", "/profile", "/notifications", "/login", "/register"], icon: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0" /> },
];

export default function MobileTabBar() {
  const path = usePathname();
  if (path.startsWith("/admin")) return null;
  return (
    <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map((t) => {
          const on = t.match.some((m) => path === m || path.startsWith(m + "/"));
          return (
            <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${on ? "text-brand" : "text-muted"}`}>
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{t.icon}</svg>
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
