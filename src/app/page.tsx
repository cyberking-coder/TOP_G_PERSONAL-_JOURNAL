"use client";

import clsx from "clsx";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Activity, ArrowRight, Banknote, FileText, LineChart, ShieldCheck, Sparkles, Target, Trophy, Wallet } from "lucide-react";
import { useApp } from "@/lib/store";
import { addDays, todayIst } from "@/lib/time";
import { fmtMoney, fmtR } from "@/lib/calc";
import * as A from "@/lib/analytics";
import { Button, Card, Coin, Empty, ProgressBar, Segmented, Stat, Tag } from "@/components/ui";
import { MonthCalendar, PerformanceChart } from "@/components/charts";
import { ActivityRow, StatsTable } from "@/components/dash";

type Period = "1D" | "1W" | "1M" | "3M" | "ALL";

function LinkFooter({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <div className="mt-5 border-t border-line pt-4 text-center">
      <Link href={href} className="inline-flex items-center gap-2 text-[15px] font-semibold text-accent hover:brightness-125">
        {children} <ArrowRight className="h-4 w-4" />
      </Link>
    </div>
  );
}

export default function Dashboard() {
  const { trades, versions, account, current, settings, ackedToday, updateSettings } = useApp();
  const [period, setPeriod] = useState<Period>("1M");
  const [calMode, setCalMode] = useState<"pnl" | "compliance">("pnl");
  const [breakdown, setBreakdown] = useState<"model" | "combo">("model");
  const [timeView, setTimeView] = useState<"hour" | "dow">("hour");
  const today = todayIst();

  const start = useMemo(() => {
    if (period === "1D") return addDays(today, -1);
    if (period === "1W") return addDays(today, -6);
    if (period === "1M") return addDays(today, -29);
    if (period === "3M") return addDays(today, -89);
    const first = trades.map((t) => t.date).sort()[0];
    return first ? addDays(first < addDays(today, -29) ? first : addDays(today, -29), 0) : addDays(today, -29);
  }, [period, trades, today]);
  const scoped = useMemo(() => (period === "ALL" ? trades : trades.filter((t) => t.date >= start)), [trades, period, start]);

  const k = A.kpis(scoped);
  const ds = A.detailedStats(scoped);
  const fvb = A.followedVsBroken(scoped);
  const rulesCost = A.costPerRule(scoped, versions);
  const edge = A.topgEdge(scoped, versions);
  const missed = A.missedSummary(scoped);
  const streak = A.streaks(trades);
  const target = settings?.challengeTarget ?? 20;
  const currency = account?.currency;
  const modelName = (id?: string, vid?: string) => versions.get(vid ?? "")?.entryModels.find((m) => m.id === id)?.name ?? "No model";
  const curve = A.dailyCumulative(trades, start, today);
  const days = A.byDay(trades);
  const recent = [...trades].sort((a, b) => b.entryAtUtc.localeCompare(a.entryAtUtc)).slice(0, 5);
  const open = trades.filter((t) => t.entryType !== "missed" && t.status === "open");
  const top = A.groupBy(scoped.filter((t) => t.entryType !== "missed"), (t) => modelName(t.entryModelId, t.versionId)).filter((g) => g.count).slice(0, 4);
  const clean = scoped.filter((t) => t.badge === "clean" && t.entryType !== "missed").length;

  if (trades.length === 0) {
    return (
      <Empty>
        <p className="mb-2 text-lg font-semibold text-ink">Your TOPG journal is empty</p>
        <p className="mb-5">Log your first trade to see performance, calendar and discipline stats here.</p>
        <Link href="/trades/new"><Button variant="primary">Add your first trade</Button></Link>
        <p className="mt-4">Or <Link href="/blueprint" className="text-accent underline">review the TOPG v{current?.version} blueprint</Link> first.</p>
      </Empty>
    );
  }

  const fvbRows = [fvb.clean, fvb.minor, fvb.broken];
  const tone = (n: number) => (n > 0 ? "profit" : n < 0 ? "loss" : undefined);

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      {/* KPI row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:gap-6">
        <Stat label="Total P&L" value={fmtMoney(k.totalPnl, currency)} tone={tone(k.totalPnl)} icon={<Wallet />}
          sub={<Link href="/journal" className="inline-flex items-center gap-1 text-accent"><ArrowRight className="h-3.5 w-3.5" />{k.count} trades</Link>} />
        <Stat label="Compliance" value={`${k.compliance}%`} icon={<Activity />} iconTone="gold" sub={`${clean} clean trade${clean === 1 ? "" : "s"}`} />
        <Stat label="Expectancy" value={fmtR(k.expectancyR)} tone={k.expectancyR !== undefined ? tone(k.expectancyR) : undefined} icon={<Banknote />} sub={`${ds.count} closed trades`} />
        <Stat label="Win rate" value={`${k.winRate.toFixed(0)}%`} icon={<Trophy />}>
          <div className="mt-3 max-w-[190px]"><ProgressBar pct={k.winRate} label="Win rate" /></div>
        </Stat>
      </div>

      {/* Performance + Monthly calendar */}
      <div className="grid gap-6 xl:grid-cols-12 xl:gap-8">
        <section className="surface p-5 sm:p-8 xl:col-span-7">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-[15px] font-semibold uppercase tracking-wide text-ink/85"><LineChart className="h-4 w-4 text-muted" />Performance</div>
              <div className={clsx("mt-1 text-4xl font-bold tracking-tight tabular-nums sm:text-[44px]", k.totalPnl > 0 ? "text-profit" : k.totalPnl < 0 ? "text-loss" : "")}>{fmtMoney(k.totalPnl, currency)}</div>
            </div>
            <Segmented<Period> className="!w-auto" tone="neutral" label="Period" value={period} onChange={setPeriod} options={(["1D", "1W", "1M", "3M", "ALL"] as Period[]).map((p) => ({ value: p, label: p }))} />
          </div>
          <PerformanceChart data={curve} />
        </section>

        <section className="surface p-5 sm:p-6 xl:col-span-5">
          <div className="mb-1 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Monthly P&amp;L</h2>
            <Segmented className="!w-auto" tone="neutral" label="Calendar colour" value={calMode} onChange={setCalMode} options={[{ value: "pnl", label: "P&L" }, { value: "compliance", label: "Rules" }]} />
          </div>
          <MonthCalendar days={days} mode={calMode} />
        </section>
      </div>

      {/* Open positions + recent activity */}
      <div className="grid gap-6 xl:grid-cols-2 xl:gap-8">
        <Card title={<span className="text-lg">Open Positions</span>} action={open.length ? <Tag>{open.length} open</Tag> : undefined}>
          {open.length === 0 ? (
            <div className="flex h-[150px] items-center justify-center gap-4 rounded-2xl border border-dashed border-line bg-panel-2/40 text-muted">
              <FileText className="h-10 w-10 text-faint" strokeWidth={1.3} />
              <span className="text-base">No open positions</span>
            </div>
          ) : (
            <div className="flex flex-col gap-3">{open.slice(0, 4).map((t) => <ActivityRow key={t.id} t={t} currency={currency} />)}</div>
          )}
          <LinkFooter href="/journal">View All Positions</LinkFooter>
        </Card>

        <Card title={<span className="text-lg">Recent Activity</span>} action={<span className="rounded-lg border border-line bg-panel-2 px-3 py-1 text-[13px] text-muted">{trades.length} trades</span>}>
          <div className="flex flex-col gap-3">{recent.map((t) => <ActivityRow key={t.id} t={t} currency={currency} />)}</div>
          <LinkFooter href="/journal">View All Activity</LinkFooter>
        </Card>
      </div>

      {/* Top performers + quick stats */}
      <div className="grid gap-6 xl:grid-cols-2 xl:gap-8">
        <Card title={<span className="text-lg">Top Performers</span>} sub="By entry model">
          {top.length === 0 ? <p className="text-sm text-muted">No closed trades in this period.</p> : (
            <div className="flex flex-wrap gap-3">
              {top.map((g, i) => (
                <div key={g.key} className="w-[170px] rounded-2xl border border-line bg-panel-2/60 p-4">
                  <div className="flex items-center justify-between">
                    <span className="rounded-md bg-accent/15 px-1.5 py-0.5 text-[11px] font-bold text-accent">#{i + 1}</span>
                    <Coin />
                  </div>
                  <div className="mt-3 truncate text-[15px] font-bold" title={g.key}>{g.key}</div>
                  <div className="text-[13px] text-muted">{g.count} trade{g.count === 1 ? "" : "s"}</div>
                  <div className={clsx("mt-2 text-lg font-bold tabular-nums", g.totalPnl > 0 ? "text-profit" : g.totalPnl < 0 ? "text-loss" : "")}>{fmtMoney(g.totalPnl)}</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title={<span className="text-lg">Quick Stats</span>}>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            {[
              ["Avg Win", ds.avgWin],
              ["Avg Loss", ds.avgLoss],
              ["Best Trade", ds.best],
              ["Worst Trade", ds.worst],
            ].map(([l, v]) => (
              <div key={l as string}>
                <div className="text-[13px] text-muted">{l}</div>
                <div className={clsx("mt-1 text-xl font-bold tabular-nums", (v as number) > 0 ? "text-profit" : (v as number) < 0 ? "text-loss" : "text-ink")}>{fmtMoney(v as number | undefined, currency)}</div>
              </div>
            ))}
            <div><div className="text-[13px] text-muted">Profit Factor</div><div className="mt-1 text-xl font-bold">{k.profitFactor === undefined ? "—" : k.profitFactor === Infinity ? "∞" : k.profitFactor.toFixed(2)}</div></div>
            <div><div className="text-[13px] text-muted">Avg Planned R:R</div><div className="mt-1 text-xl font-bold">{k.avgRR !== undefined ? `1:${k.avgRR.toFixed(1)}` : "—"}</div></div>
            <div><div className="text-[13px] text-muted">Avg Rating</div><div className="mt-1 text-xl font-bold">{k.avgRating !== undefined ? `${k.avgRating.toFixed(1)}/10` : "—"}</div></div>
            <div><div className="text-[13px] text-muted">Missed Setups</div><div className="mt-1 text-xl font-bold">{k.missed}</div></div>
          </div>
        </Card>
      </div>

      {/* TOPG discipline */}
      {edge && (
        <div className="surface flex items-start gap-4 border-accent/30 p-5">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><Sparkles className="h-5 w-5" /></span>
          <div>
            <div className="label !text-accent">TOPG edge</div>
            <p className="mt-1 text-[15px]">{edge.text}</p>
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3 xl:gap-8">
        <Card title="Followed vs. Broken" icon={<ShieldCheck />} sub="P&L by rule compliance" className="xl:col-span-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {fvbRows.map((r) => (
              <div key={r.key} className={clsx("rounded-2xl border p-4", r.key === "Clean" ? "border-profit/30 bg-profit/5" : r.key === "Rules broken" ? "border-loss/30 bg-loss/5" : "border-warn/30 bg-warn/5")}>
                <div className={clsx("label", r.key === "Clean" ? "!text-profit" : r.key === "Rules broken" ? "!text-loss" : "!text-warn")}>{r.key}</div>
                <div className={clsx("mt-1 text-2xl font-bold tabular-nums", r.totalPnl > 0 ? "text-profit" : r.totalPnl < 0 ? "text-loss" : "")}>{fmtMoney(r.totalPnl)}</div>
                <div className="mt-1 text-xs text-muted">{r.count} trades · {r.count ? r.winRate.toFixed(0) : 0}% win · {fmtR(r.expectancyR)}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Discipline Challenge" icon={<Target />} sub={ackedToday ? "Today's rules acknowledged" : "Today's rules not acknowledged yet"}>
          <div className="mb-2 flex items-end justify-between">
            <span className="text-3xl font-bold tabular-nums">{Math.min(streak.currentSessions, target)}<span className="text-base text-muted">/{target}</span></span>
            <span className="text-xs text-muted">clean sessions</span>
          </div>
          <ProgressBar pct={(streak.currentSessions / target) * 100} label="Clean session challenge" />
          <div className="mt-3 text-xs text-muted">Best {streak.bestSessions} sessions · {streak.currentClean} clean trades in a row</div>
          <label className="mt-3 flex items-center gap-2 text-xs text-muted">
            Target
            <input type="number" min={1} className="field !min-h-9 !w-20 !py-1" value={target} onChange={(e) => updateSettings({ challengeTarget: Math.max(1, Number(e.target.value) || 1) })} />
          </label>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2 xl:gap-8">
        <Card title="Cost of Each Rule" sub="P&L of trades where the rule was broken">
          {rulesCost.length === 0 ? <p className="text-sm text-muted">No rule breaches in this period.</p> : (
            <ol className="flex flex-col">
              {rulesCost.map((r) => (
                <li key={r.label} className="flex items-center gap-3 border-t border-line py-2.5 text-sm first:border-0">
                  <span className="flex-1 truncate" title={r.label}>{r.label}</span>
                  <Tag>{r.breaches}×</Tag>
                  <span className={clsx("w-24 text-right font-semibold tabular-nums", r.pnl < 0 ? "text-loss" : r.pnl > 0 ? "text-profit" : "")}>{fmtMoney(r.pnl)}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
        <Card title="Missed Setups" action={<Link href="/trades/new?type=missed" className="text-sm font-medium text-accent">+ Log missed setup</Link>}>
          <div className="grid grid-cols-3 gap-4">
            <div><div className="label">Missed</div><div className="mt-1 text-2xl font-bold">{missed.count}</div></div>
            <div><div className="label">Hypothetical R</div><div className={clsx("mt-1 text-2xl font-bold", missed.totalR > 0 && "text-profit")}>{fmtR(missed.totalR)}</div></div>
            <div><div className="label">With exit</div><div className="mt-1 text-2xl font-bold">{missed.withExit}/{missed.count}</div></div>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2 xl:gap-8">
        <Card title="By Session"><StatsTable rows={A.groupBy(scoped, (t) => (t.entryType === "missed" ? undefined : t.session))} /></Card>
        <Card title="By Setup Grade"><StatsTable rows={A.groupBy(scoped, (t) => (t.entryType === "missed" ? undefined : t.setupGrade)).sort((a, b) => a.key.localeCompare(b.key))} /></Card>
        <Card title={breakdown === "model" ? "By Entry Model" : "By Component Combination"} action={<Segmented className="!w-auto" tone="neutral" label="Breakdown" value={breakdown} onChange={setBreakdown} options={[{ value: "model", label: "Model" }, { value: "combo", label: "Combo" }]} />}>
          <StatsTable rows={A.groupBy(scoped, (t) => (t.entryType === "missed" ? undefined : breakdown === "model" ? modelName(t.entryModelId, t.versionId) : A.comboKey(t, versions.get(t.versionId))))} />
        </Card>
        <Card title={timeView === "hour" ? "By Time of Day (IST)" : "By Day of Week"} action={<Segmented className="!w-auto" tone="neutral" label="Time breakdown" value={timeView} onChange={setTimeView} options={[{ value: "hour", label: "Hour" }, { value: "dow", label: "Weekday" }]} />}>
          <StatsTable rows={A.groupBy(scoped, (t) => (t.entryType === "missed" ? undefined : timeView === "hour" ? A.hourKey(t) : A.dowKey(t))).sort((a, b) => (timeView === "hour" ? a.key.localeCompare(b.key) : 0))} />
        </Card>
      </div>
    </div>
  );
}
