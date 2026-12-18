"use client";

import clsx from "clsx";
import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, CircleAlert } from "lucide-react";
import { CONFIRMATION_TABLE, mtfCondition, type Bias } from "@/lib/playbook";

export function KeyTable({ head, rows, className }: { head: [string, string]; rows: [string, string][]; className?: string }) {
  return (
    <table className={clsx("w-full overflow-hidden rounded-xl border border-line text-sm", className)}>
      <thead className="bg-panel-2 text-left">
        <tr>{head.map((h) => <th key={h} scope="col" className="label px-3 py-2 font-semibold">{h}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map(([a, b]) => (
          <tr key={a} className="border-t border-line">
            <td className="px-3 py-2 text-muted">{a}</td>
            <td className="px-3 py-2 font-medium">{b}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ConfirmationTable({ className }: { className?: string }) {
  return <KeyTable {...CONFIRMATION_TABLE} className={className} />;
}

function BiasPick({ label, value, onChange }: { label: string; value: Bias; onChange: (b: Bias) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-semibold">{label}</span>
      <div role="radiogroup" aria-label={`${label} bias`} className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-panel p-1">
        {(["bull", "bear"] as const).map((b) => (
          <button key={b} type="button" role="radio" aria-checked={value === b} onClick={() => onChange(b)}
            className={clsx("flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-semibold", value === b ? (b === "bull" ? "bg-profit/20 text-profit" : "bg-loss/20 text-loss") : "text-muted hover:text-ink")}>
            {b === "bull" ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
            {b === "bull" ? "Bullish" : "Bearish"}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Pick the daily, 4H and 1H bias; get the playbook's multi-timeframe condition. */
export function MtfFinder() {
  const [d, setD] = useState<Bias>("bull");
  const [h4, setH4] = useState<Bias>("bull");
  const [h1, setH1] = useState<Bias>("bull");
  const a = mtfCondition(d, h4, h1);
  return (
    <div className="flex flex-col gap-3">
      <BiasPick label="Daily" value={d} onChange={setD} />
      <BiasPick label="4H" value={h4} onChange={setH4} />
      <BiasPick label="1H" value={h1} onChange={setH1} />
      <div role="status" className={clsx("mt-1 rounded-xl border p-3 text-sm", a.condition ? "border-accent/30 bg-accent/10" : "border-warn/30 bg-warn/10")}>
        <div className={clsx("mb-2 flex items-center gap-2 font-semibold", a.condition ? "text-accent" : "text-warn")}>
          {!a.condition && <CircleAlert className="h-4 w-4" />}{a.title}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          {a.direction && <><dt className="text-muted">Trade</dt><dd className={a.direction === "bull" ? "text-profit" : "text-loss"}>{a.direction === "bull" ? "Buys only" : "Sells only"}</dd></>}
          <dt className="text-muted">Follow</dt><dd>{a.follow}</dd>
          <dt className="text-muted">Confirm</dt><dd>{a.confirm}</dd>
        </dl>
      </div>
    </div>
  );
}
