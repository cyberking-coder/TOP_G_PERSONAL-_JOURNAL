"use client";

import clsx from "clsx";
import Link from "next/link";
import { Check } from "lucide-react";

const STEPS = [
  { n: 1, label: "Trade", sub: "What you took" },
  { n: 2, label: "Journal", sub: "Rules, emotions, screenshots" },
  { n: 3, label: "Review", sub: "Score and lessons" },
] as const;

/** 1 Trade → 2 Journal → 3 Review. Each step saves before moving on. */
export function Stepper({ step, tradeId }: { step: 1 | 2 | 3; tradeId?: string }) {
  const href = (n: number) =>
    !tradeId ? undefined : n === 1 ? `/trades/edit?id=${tradeId}` : n === 2 ? `/journal?id=${tradeId}` : `/journal/review?id=${tradeId}`;
  return (
    <nav aria-label="Steps" className="surface p-3 sm:p-4">
      <ol className="flex items-center gap-2 sm:gap-3">
        {STEPS.map((s, i) => {
          const done = s.n < step;
          const active = s.n === step;
          const link = href(s.n);
          const body = (
            <span className="flex items-center gap-2.5">
              <span className={clsx("grid h-8 w-8 shrink-0 place-items-center rounded-full border text-sm font-bold",
                active ? "border-accent bg-accent text-accent-ink" : done ? "border-accent/40 bg-accent/15 text-accent" : "border-line text-muted")}>
                {done ? <Check className="h-4 w-4" /> : s.n}
              </span>
              <span className="min-w-0">
                <span className={clsx("block text-sm font-semibold", active ? "text-ink" : "text-muted")}>{s.label}</span>
                <span className="hidden truncate text-[11px] text-faint md:block">{s.sub}</span>
              </span>
            </span>
          );
          return (
            <li key={s.n} className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3" aria-current={active ? "step" : undefined}>
              {link && !active ? <Link href={link} className="min-w-0 hover:opacity-80">{body}</Link> : body}
              {i < STEPS.length - 1 && <span className={clsx("h-px flex-1", done ? "bg-accent/50" : "bg-line")} />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
