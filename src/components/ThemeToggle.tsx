"use client";
import { useEffect } from "react";
import { readPrefs, savePrefs, systemTheme } from "./A11yMenu";

/**
 * Sun/moon switch in the top bar. Both icons are rendered and CSS shows the
 * right one from <html data-theme>, so the server markup never mismatches.
 * With no saved choice the site follows the device, live.
 */
export default function ThemeToggle() {
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => { if (!readPrefs().theme) document.documentElement.dataset.theme = systemTheme(); };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const toggle = () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    const p = readPrefs();
    // Picking the theme the device already uses means "follow the device" again.
    savePrefs({ ...p, theme: next === systemTheme() ? undefined : next });
  };
  return (
    <button type="button" onClick={toggle} aria-label="Switch between light and dark theme" title="Light or dark theme" className="grid h-9 w-9 place-items-center rounded-lg border border-line text-muted hover:text-fg">
      <svg aria-hidden="true" className="theme-icon-moon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" /></svg>
      <svg aria-hidden="true" className="theme-icon-sun" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
    </button>
  );
}
