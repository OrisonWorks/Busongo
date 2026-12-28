"use client";
import { useOptimistic, useTransition } from "react";
import { setWeeklyDigest } from "@/app/(app)/profile/actions";

export default function DigestToggle({ on }: { on: boolean }) {
  const [value, setValue] = useOptimistic(on);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="text-sm">
        <b>Weekly summary by email</b>
        <span className="block text-muted">Every Friday: how these shares did, alerts reached, and the market in a few lines.</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        aria-label="Weekly summary by email"
        disabled={pending}
        onClick={() => start(async () => { setValue(!value); await setWeeklyDigest(!value); })}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${value ? "bg-brand" : "bg-panel2 ring-1 ring-line"}`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${value ? "left-[1.375rem]" : "left-0.5"}`} />
      </button>
    </div>
  );
}
