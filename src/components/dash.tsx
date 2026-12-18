"use client";

import clsx from "clsx";
import Link from "next/link";
import type { GroupStats } from "@/lib/analytics";
import type { TagRow } from "@/lib/insights";
import type { Trade } from "@/lib/types";
import { fmtMoney, fmtR } from "@/lib/calc";
import { Coin, Tag } from "./ui";
import { shortDate } from "./charts";

export function StatsTable({ rows, empty = "No closed trades yet." }: { rows: GroupStats[]; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left">
            <th className="label py-2 pr-2 font-semibold"></th>
            <th className="label px-2 py-2 text-right font-semibold">Trades</th>
            <th className="label px-2 py-2 text-right font-semibold">Win %</th>
            <th className="label px-2 py-2 text-right font-semibold">Avg R</th>
            <th className="label py-2 pl-2 text-right font-semibold">P&amp;L</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-line">
              <td className="py-2.5 pr-2 font-medium">{r.key}</td>
              <td className="px-2 text-right tabular-nums text-muted">{r.count}</td>
              <td className="px-2 text-right tabular-nums">{r.count ? `${r.winRate.toFixed(0)}%` : "—"}</td>
              <td className="px-2 text-right tabular-nums">{fmtR(r.avgR)}</td>
              <td className={clsx("pl-2 text-right font-semibold tabular-nums", r.totalPnl > 0 ? "text-profit" : r.totalPnl < 0 ? "text-loss" : "")}>{fmtMoney(r.totalPnl)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const tradeLots = (t: Trade) => {
  const n = Number(t.lots ?? 0) * Number(t.positions ?? 1);
  return n ? `${Number(n.toFixed(2))} lots` : "";
};

export function ActivityRow({ t }: { t: Trade; currency?: string }) {
  const pnl = Number(t.pnl ?? 0);
  const missed = t.entryType === "missed";
  return (
    <Link href={`/trades?open=${t.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-panel-2/60 px-4 py-3.5 transition hover:border-faint sm:px-5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <Coin />
          <span className="text-[15px] font-bold tracking-tight sm:text-base">{t.instrument}</span>
          <Tag tone={t.direction === "long" ? "accent" : "loss"} className="uppercase">{t.direction}</Tag>
          {missed && <Tag>Missed</Tag>}
        </div>
        <div className="mt-1 text-[13px] text-muted">{shortDate(t.date)} · {t.session}</div>
      </div>
      <span className="hidden text-sm text-muted sm:inline">{tradeLots(t)}</span>
      <span className={clsx("text-right text-lg font-bold tabular-nums sm:text-xl", missed ? "text-muted" : t.status === "open" ? "text-ink" : pnl > 0 ? "text-profit" : pnl < 0 ? "text-loss" : "text-ink")}>
        {missed ? fmtR(t.hypotheticalR) : t.status === "open" ? "Open" : fmtMoney(t.pnl)}
      </span>
    </Link>
  );
}


export function TagTable({ rows, empty, showWin, bar = "bg-accent/60" }: { rows: TagRow[]; empty: string; showWin?: boolean; bar?: string }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.count));
  return (
    <ol className="flex flex-col">
      {rows.map((r) => (
        <li key={r.key} className="flex items-center gap-3 border-t border-line py-2.5 text-sm first:border-0">
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium" title={r.key}>{r.key}</div>
            <div className="mt-1.5 h-1.5 rounded-full bg-panel-2"><div className={clsx("h-full rounded-full", bar)} style={{ width: `${(r.count / max) * 100}%` }} /></div>
          </div>
          <Tag>{r.count}×</Tag>
          {showWin && <span className="w-12 text-right text-xs tabular-nums text-muted">{r.count ? Math.round((r.wins / r.count) * 100) : 0}% W</span>}
          <span className={clsx("w-24 text-right font-semibold tabular-nums", r.pnl < 0 ? "text-loss" : r.pnl > 0 ? "text-profit" : "")}>{fmtMoney(r.pnl)}</span>
        </li>
      ))}
    </ol>
  );
}

