"use client";

import clsx from "clsx";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useApp } from "@/lib/store";
import { addDays, todayIst } from "@/lib/time";
import { fmtMoney, fmtR } from "@/lib/calc";
import { tradeCode } from "@/lib/factory";
import * as A from "@/lib/analytics";
import type { GroupStats } from "@/lib/analytics";
import { Button, Card, Empty, ProgressBar, Segmented, Stat } from "@/components/ui";
import { CalendarHeatmap, EquityChart, MonthlyChart } from "@/components/charts";

type Period = "1D" | "1W" | "1M" | "3M" | "All";

function StatsTable({ rows, empty = "No closed trades yet." }: { rows: GroupStats[]; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase text-muted">
            <th className="py-1 pr-2 font-medium"></th>
            <th className="px-2 py-1 text-right font-medium">Trades</th>
            <th className="px-2 py-1 text-right font-medium">Win %</th>
            <th className="px-2 py-1 text-right font-medium">Avg R</th>
            <th className="py-1 pl-2 text-right font-medium">P&amp;L</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-line/60">
              <td className="py-1.5 pr-2">{r.key}</td>
              <td className="px-2 text-right tabular-nums">{r.count}</td>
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

export default function Dashboard() {
  const { trades, versions, account, current, settings, ackedToday, updateSettings } = useApp();
  const [period, setPeriod] = useState<Period>("All");
  const [calMode, setCalMode] = useState<"pnl" | "compliance">("pnl");
  const [breakdown, setBreakdown] = useState<"model" | "combo">("model");
  const [timeView, setTimeView] = useState<"hour" | "dow">("hour");

  const scoped = useMemo(() => {
    const today = todayIst();
    const start = period === "1D" ? today : period === "1W" ? addDays(today, -6) : period === "1M" ? addDays(today, -29) : period === "3M" ? addDays(today, -89) : "";
    return start ? trades.filter((t) => t.date >= start) : trades;
  }, [trades, period]);

  const k = A.kpis(scoped);
  const fvb = A.followedVsBroken(scoped);
  const rulesCost = A.costPerRule(scoped, versions);
  const edge = A.topgEdge(scoped, versions);
  const missed = A.missedSummary(scoped);
  const streak = A.streaks(trades);
  const target = settings?.challengeTarget ?? 20;
  const currency = account?.currency;
  const modelName = (id?: string, vid?: string) => versions.get(vid ?? "")?.entryModels.find((m) => m.id === id)?.name ?? "No model";

  if (trades.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold">Dashboard</h1>
        <Empty>
          <p className="mb-3 text-base text-ink">Your TOPG journal is empty.</p>
          <Link href="/trades/new"><Button variant="primary">Add your first trade</Button></Link>
          <p className="mt-3">Or <Link href="/blueprint" className="text-accent underline">review the TOPG v{current?.version} blueprint</Link> first.</p>
        </Empty>
      </div>
    );
  }

  const fvbRows = [fvb.clean, fvb.minor, fvb.broken];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-bold">Dashboard</h1>
        <div className="w-full sm:w-72">
          <Segmented<Period> label="Period" value={period} onChange={setPeriod} options={(["1D", "1W", "1M", "3M", "All"] as Period[]).map((p) => ({ value: p, label: p }))} />
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        <Stat label="Total P&L" value={fmtMoney(k.totalPnl, currency)} tone={k.totalPnl > 0 ? "profit" : k.totalPnl < 0 ? "loss" : undefined} sub={`${k.count} trades`} />
        <Stat label="Compliance" value={`${k.compliance}%`} tone="accent" sub="avg rule compliance" />
        <Stat label="Win rate" value={`${k.winRate.toFixed(0)}%`} />
        <Stat label="Expectancy" value={fmtR(k.expectancyR)} sub="avg realized R" />
        <Stat label="Profit factor" value={k.profitFactor === undefined ? "—" : k.profitFactor === Infinity ? "∞" : k.profitFactor.toFixed(2)} />
        <Stat label="Avg planned R:R" value={k.avgRR !== undefined ? `1:${k.avgRR.toFixed(1)}` : "—"} />
        <Stat label="Clean streak" value={streak.currentClean} sub={`best ${streak.bestClean}`} tone="accent" />
        <Stat label="Avg win" value={fmtMoney(k.avgWin, currency)} tone="profit" />
        <Stat label="Avg loss" value={fmtMoney(k.avgLoss, currency)} tone="loss" />
        <Stat label="Best trade" value={k.best ? fmtMoney(k.best.pnl, currency) : "—"} sub={k.best && tradeCode(k.best.seq)} />
        <Stat label="Worst trade" value={k.worst ? fmtMoney(k.worst.pnl, currency) : "—"} sub={k.worst && tradeCode(k.worst.seq)} />
        <Stat label="Avg rating" value={k.avgRating !== undefined ? `${k.avgRating.toFixed(1)}/10` : "—"} />
        <Stat label="Missed setups" value={k.missed} />
        <Stat label="Trades" value={k.count} />
      </div>

      {edge && (
        <div className="rounded-xl border border-accent/40 bg-accent/10 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-accent">TOPG edge</div>
          <p className="mt-1 text-sm sm:text-base">{edge.text}</p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Equity curve"><EquityChart data={A.equityCurve(scoped, account?.startingBalance ?? 0)} /></Card>
        <Card title="Monthly P&L"><MonthlyChart data={A.monthly(scoped)} /></Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Followed vs. broken" action={<Link href="/journal" className="text-xs text-muted underline">open journal</Link>}>
          <div className="grid grid-cols-3 gap-2">
            {fvbRows.map((r) => (
              <div key={r.key} className={clsx("rounded-lg border p-3", r.key === "Clean" ? "border-profit/30" : r.key === "Rules broken" ? "border-loss/30" : "border-warn/30")}>
                <div className={clsx("text-xs font-semibold", r.key === "Clean" ? "text-profit" : r.key === "Rules broken" ? "text-loss" : "text-warn")}>{r.key}</div>
                <div className="mt-1 text-lg font-bold tabular-nums">{fmtMoney(r.totalPnl)}</div>
                <div className="text-[11px] text-muted">{r.count} trades · {r.count ? r.winRate.toFixed(0) : 0}% win</div>
                <div className="text-[11px] text-muted">expectancy {fmtR(r.expectancyR)}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Cost of each rule">
          {rulesCost.length === 0 ? (
            <p className="text-sm text-muted">No rule breaches in this period.</p>
          ) : (
            <ol className="flex flex-col gap-1.5">
              {rulesCost.map((r) => (
                <li key={r.label} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 truncate" title={r.label}>{r.label}</span>
                  <span className="text-xs text-muted">{r.breaches}×</span>
                  <span className={clsx("w-24 text-right font-semibold tabular-nums", r.pnl < 0 ? "text-loss" : r.pnl > 0 ? "text-profit" : "")}>{fmtMoney(r.pnl)}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Performance calendar" className="lg:col-span-2" action={<div className="w-44"><Segmented label="Calendar colour" value={calMode} onChange={setCalMode} options={[{ value: "pnl", label: "P&L" }, { value: "compliance", label: "Compliance" }]} /></div>}>
          <CalendarHeatmap days={A.byDay(trades)} mode={calMode} />
        </Card>
        <Card title="Daily rules and discipline">
          <div className="flex flex-col gap-3 text-sm">
            <div className={clsx("rounded-lg p-2.5 text-xs", ackedToday ? "bg-profit/10 text-profit" : "bg-warn/10 text-warn")}>
              {ackedToday ? "✓ Today's rules acknowledged" : "Today's rules not acknowledged yet"}
            </div>
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span>Challenge: {target} clean sessions</span>
                <span className="tabular-nums">{Math.min(streak.currentSessions, target)}/{target}</span>
              </div>
              <ProgressBar pct={(streak.currentSessions / target) * 100} label="Clean session challenge" />
              <div className="mt-1 text-[11px] text-muted">Current {streak.currentSessions} · best {streak.bestSessions} clean sessions · {streak.currentClean} clean trades in a row</div>
            </div>
            <label className="flex items-center gap-2 text-xs text-muted">
              Target
              <input type="number" min={1} className="field !min-h-8 !w-20 !py-0.5" value={target} onChange={(e) => updateSettings({ challengeTarget: Math.max(1, Number(e.target.value) || 1) })} />
            </label>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="By session"><StatsTable rows={A.groupBy(scoped, (t) => (t.entryType === "missed" ? undefined : t.session))} /></Card>
        <Card title="By setup grade"><StatsTable rows={A.groupBy(scoped, (t) => (t.entryType === "missed" ? undefined : t.setupGrade)).sort((a, b) => a.key.localeCompare(b.key))} /></Card>
        <Card title={breakdown === "model" ? "By entry model" : "By component combination"} action={<div className="w-56"><Segmented label="Breakdown" value={breakdown} onChange={setBreakdown} options={[{ value: "model", label: "Entry model" }, { value: "combo", label: "Combination" }]} /></div>}>
          <StatsTable rows={A.groupBy(scoped, (t) => (t.entryType === "missed" ? undefined : breakdown === "model" ? modelName(t.entryModelId, t.versionId) : A.comboKey(t, versions.get(t.versionId))))} />
        </Card>
        <Card title={timeView === "hour" ? "By time of day (IST)" : "By day of week"} action={<div className="w-44"><Segmented label="Time breakdown" value={timeView} onChange={setTimeView} options={[{ value: "hour", label: "Hour" }, { value: "dow", label: "Weekday" }]} /></div>}>
          <StatsTable rows={A.groupBy(scoped, (t) => (t.entryType === "missed" ? undefined : timeView === "hour" ? A.hourKey(t) : A.dowKey(t))).sort((a, b) => (timeView === "hour" ? a.key.localeCompare(b.key) : 0))} />
        </Card>
      </div>

      <Card title="Missed setups" action={<Link href="/trades/new?type=missed" className="text-xs text-accent underline">+ log missed setup</Link>}>
        <div className="flex flex-wrap gap-6 text-sm">
          <div><div className="text-[11px] text-muted">Missed</div><div className="text-lg font-bold">{missed.count}</div></div>
          <div><div className="text-[11px] text-muted">Hypothetical R missed</div><div className="text-lg font-bold">{fmtR(missed.totalR)}</div></div>
          <div className="self-end text-xs text-muted">{missed.withExit} of {missed.count} have a hypothetical exit</div>
        </div>
      </Card>
    </div>
  );
}
