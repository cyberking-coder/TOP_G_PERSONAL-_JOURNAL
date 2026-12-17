"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/lib/store";
import { ShieldCheck } from "lucide-react";
import { Button, Modal } from "./ui";
import { todayIst, dayOfWeek } from "@/lib/time";
import clsx from "clsx";

/** "Read before you trade today": shown once per IST day; Add Trade stays locked until ticked. */
export function RulesGate({ open, onDone }: { open: boolean; onDone: () => void }) {
  const { current, acknowledge } = useApp();
  const [checked, setChecked] = useState(false);
  if (!current) return null;
  const date = todayIst();
  return (
    <Modal open={open} onClose={onDone} title="Read before you trade today" dismissable={false} icon={<ShieldCheck className="h-5 w-5" />}>
      <p className="mb-3 text-xs text-muted">
        {dayOfWeek(date)}, {date} (IST) · {current.strategyName} v{current.version}
      </p>
      <ol className="mb-4 max-h-[50vh] space-y-2 overflow-y-auto pr-1">
        {current.rules.map((r) => (
          <li key={r.id} className="flex gap-3 rounded-lg border border-line bg-panel-2 p-2.5 text-sm">
            <span className="font-bold text-accent tabular-nums">{r.number}</span>
            <span className="flex-1">{r.text}</span>
            <span
              className={clsx(
                "self-start rounded px-1.5 text-[10px] font-semibold uppercase",
                r.severity === "Critical" ? "bg-loss/15 text-loss" : r.severity === "Major" ? "bg-warn/15 text-warn" : "bg-panel text-muted",
              )}
            >
              {r.severity}
            </span>
          </li>
        ))}
      </ol>
      <label className="mb-4 flex cursor-pointer items-start gap-2 text-sm">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
        I&apos;ve read my rules and I&apos;ll follow them today
      </label>
      <div className="flex items-center justify-between gap-2">
        <Link href="/blueprint" className="text-xs text-muted underline hover:text-accent" onClick={onDone}>
          Edit rules
        </Link>
        <Button
          variant="primary"
          disabled={!checked}
          onClick={async () => {
            await acknowledge();
            onDone();
          }}
        >
          Start trading day
        </Button>
      </div>
    </Modal>
  );
}
