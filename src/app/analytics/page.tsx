"use client";

import { modelLabel } from "@/lib/grading";
import clsx from "clsx";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Activity, ArrowLeftRight, Award, Brain, Building2, CalendarDays, CheckCircle2, CircleCheck, ClipboardList, Compass, Globe, HeartPulse, Landmark, Lightbulb, ListChecks, ShieldCheck, Sparkles, Star, Sunrise, Target, ThumbsUp, TrendingDown, TrendingUp, TriangleAlert, Trophy, X } from "lucide-react";
import { useApp } from "@/lib/store";
import * as A from "@/lib/analytics";
import { dec, fmtMoney } from "@/lib/calc";
import { addDays, dayOfWeek, formatDuration, nowIstTime, toMinutes, todayIst } from "@/lib/time";
import type { Trade } from "@/lib/types";
import { Segmented, Tag } from "@/components/ui";
import { MonthCalendar, MonthNav, PerformanceChart, SplitBar } from "@/components/charts";
import { ActivityRow, TagTable } from "@/components/dash";
import { afterFirstWin, byBias, byScore, insights, rDistribution, tagStats } from "@/lib/insights";
import { POSITIVE_EMOTIONS } from "@/lib/review";
import Link from "next/link";

type Range = "today" | "7" | "30" | "90" | "365" | "all";
type Who = "all" | "win" | "loss";
type Tab = "overview" | "setups" | "discipline" | "psychology" | "calendar" | "stats";
const TABS: { value: Tab; label: string; icon: ReactNode }[] = [
  { value: "overview", label: "Overview", icon: <Activity /> },
  { value: "setups", label: "Setups", icon: <Target /> },
  { value: "discipline", label: "Discipline", icon: <ShieldCheck /> },
  { value: "psychology", label: "Psychology", icon: <Brain /> },
  { value: "calendar", label: "Calendar", icon: <CalendarDays /> },
  { value: "stats", label: "All stats", icon: <ClipboardList /> },
];

const money = (n?: number) => (n === undefined ? "—" : fmtMoney(n).replace(/^\+/, ""));
const signed = (n?: number) => (n === undefined ? "—" : fmtMoney(n));
const toneOf = (n?: number) => (n === undefined || n === 0 ? "" : n > 0 ? "text-profit" : "text-loss");

function Panel({ icon, title, sub, action, children, className, pad = true }: { icon?: ReactNode; title: ReactNode; sub?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={clsx("surface overflow-hidden", className)}>
      <div className="flex items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h2 className="flex items-center gap-2 text-[15px] font-semibold">{icon && <span className="text-accent [&>svg]:h-4 [&>svg]:w-4">{icon}</span>}{title}</h2>
          {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
        </div>
        {action}
      </div>
      <div className={clsx(pad && "p-5")}>{children}</div>
    </section>
  );
}

function Cell({ label, value, tone, sub, className }: { label: string; value: ReactNode; tone?: string; sub?: ReactNode; className?: string }) {
  return (
    <div className={clsx("px-4 py-4", className)}>
      <div className="label !text-[10px]">{label}</div>
      <div className={clsx("mt-1 text-[15px] font-bold tabular-nums", tone)}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

const SESSION_STYLE = [
  { bar: "bg-gradient-to-r from-[#f5b70a] to-[#f59e0b]", tile: "bg-gold/15 text-gold", line: "bg-gold", icon: Sunrise },
  { bar: "bg-gradient-to-r from-[#2f80ff] to-[#1f6fff]", tile: "bg-accent/15 text-accent", line: "bg-accent", icon: Landmark },
  { bar: "bg-gradient-to-r from-[#14b8a6] to-[#19c2a6]", tile: "bg-teal/15 text-teal", line: "bg-teal", icon: Building2 },
];

export default function AnalyticsPage() {
  const { trades, current, account, versions } = useApp();
  const [tab, setTab] = useState<Tab>("overview");
  const [range, setRange] = useState<Range>("30");
  const [who, setWho] = useState<Who>("all");
  const [mode, setMode] = useState<"equity" | "drawdown">("equity");
  const today = todayIst();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState<string>();
  const [now, setNow] = useState<string>();
  useEffect(() => {
    setNow(nowIstTime());
    const id = setInterval(() => setNow(nowIstTime()), 60_000);
    return () => clearInterval(id);
  }, []);

  const start = range === "today" ? today : range === "all" ? "" : addDays(today, -(Number(range) - 1));
  const inRange = useMemo(() => trades.filter((t) => t.entryType !== "missed" && (!start || t.date >= start)), [trades, start]);
  const scoped = useMemo(() => inRange.filter((t) => {
    if (who === "all") return true;
    const p = dec(t.pnl);
    return who === "win" ? !!p?.gt(0) : !!p?.lt(0);
  }), [inRange, who]);

  const s = A.detailedStats(scoped);
  const curveStart = start || (scoped.map((t) => t.date).sort()[0] ?? addDays(today, -29));
  const curve = A.dailyCumulative(scoped, curveStart === today ? addDays(today, -1) : curveStart, today);
  const closed = scoped.filter(A.isResult);
  const pnl = (t: Trade) => Number(t.pnl ?? 0);

  const dir = (d: "long" | "short") => {
    const ts = closed.filter((t) => t.direction === d);
    const w = ts.filter((t) => pnl(t) > 0).length;
    return { count: ts.length, win: ts.length ? (w / ts.length) * 100 : 0, pnl: ts.reduce((a, t) => a + pnl(t), 0) };
  };
  const L = dir("long"), S = dir("short");

  const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const dow = DOW.map((d) => ({ d, pnl: closed.filter((t) => dayOfWeek(t.date).startsWith(d)).reduce((a, t) => a + pnl(t), 0), n: closed.filter((t) => dayOfWeek(t.date).startsWith(d)).length }));
  const dowMax = Math.max(1, ...dow.map((x) => Math.abs(x.pnl)));
  const todayDow = dayOfWeek(today).slice(0, 3);

  const symbols = A.groupBy(closed, (t) => t.instrument);

  const sessions = (current?.sessions ?? []).slice(0, 3);
  const totalLots = closed.reduce((a, t) => a + Number(t.lots ?? 0) * Number(t.positions ?? 1), 0);
  const nowPct = now ? (toMinutes(now) / 1440) * 100 : undefined;
  const segs = sessions.flatMap((w, i) => {
    const a = toMinutes(w.startIst), b = toMinutes(w.endIst);
    return a <= b ? [{ i, from: a, to: b, name: w.name }] : [{ i, from: a, to: 1440, name: w.name }, { i, from: 0, to: b, name: "" }];
  }).sort((x, y) => x.from - y.from);

  const days = A.byDay(scoped);
  const dayTrades = day ? scoped.filter((t) => t.date === day) : [];
  const pf = s.profitFactor;
  const withMissed = trades.filter((t) => !start || t.date >= start);
  const modelOf = (t: Trade) => modelLabel(versions.get(t.versionId), t.entryModelId);
  const models = A.groupBy(scoped, (t) => modelOf(t) ?? "No model").sort((a, b) => b.totalPnl - a.totalPnl);
  const avgScore = (ts: Trade[]) => { const r = ts.filter((t) => t.rating !== undefined); return r.length ? r.reduce((a, t) => a + t.rating!, 0) / r.length : undefined; };
  const scoreAll = avgScore(scoped);
  const grades = (["A+", "A", "B", "C"] as const).map((g) => A.stats(g, scoped.filter((t) => t.setupGrade === g)));
  const bias = byBias(scoped);
  const rDist = rDistribution(scoped);
  const rMax = Math.max(1, ...rDist.map((x) => x.count));
  const fvb = A.followedVsBroken(scoped);
  const scoreRows = byScore(scoped);
  const ruleCost = A.costPerRule(scoped, versions);
  const late = afterFirstWin(scoped);
  const missed = A.missedSummary(withMissed);
  const streak = A.streaks(trades);
  const found = insights(scoped, versions);
  const emo = (k: "emotionsBefore" | "emotionsDuring" | "emotionsAfter") => tagStats(scoped, (t) => t[k]);
  const mistakes = tagStats(scoped, (t) => t.mistakes, 8);
  const again = { yes: A.stats("yes", scoped.filter((t) => t.wouldTakeAgain === "yes")), no: A.stats("no", scoped.filter((t) => t.wouldTakeAgain === "no")) };
  const calmVsNot = [
    A.stats("Calm / disciplined", scoped.filter((t) => [...t.emotionsBefore, ...t.emotionsDuring].some((e) => POSITIVE_EMOTIONS.includes(e)) && ![...t.emotionsBefore, ...t.emotionsDuring].some((e) => !POSITIVE_EMOTIONS.includes(e)))),
    A.stats("Any negative emotion", scoped.filter((t) => [...t.emotionsBefore, ...t.emotionsDuring].some((e) => !POSITIVE_EMOTIONS.includes(e)))),
  ];
  const pfLabel = pf === undefined ? "—" : pf === Infinity || pf >= 3 ? "Excellent" : pf >= 2 ? "Very good" : pf >= 1.5 ? "Good" : pf >= 1 ? "Break-even zone" : "Needs work";

  return (
    <div className="flex flex-col gap-5">
      {/* Header + filters */}
      <div className="flex min-w-0 flex-wrap items-end gap-x-6 gap-y-4 border-b border-line pb-4">
        <div className="mr-auto">
          <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight"><Activity className="h-6 w-6 text-accent" />Analysis</h1>
          <p className="mt-1 text-sm text-muted">{current ? `${current.strategyName} v${current.version}` : "TOPG"} · {scoped.length} trade{scoped.length === 1 ? "" : "s"} in this period{scoreAll !== undefined ? ` · average score ${scoreAll.toFixed(1)}/10` : ""}</p>
        </div>
        <div className="min-w-0 max-w-full">
          <div className="label mb-1.5 !text-[10px]">Time period</div>
          <Segmented<Range> className="!w-auto" label="Time period" value={range} onChange={setRange}
            options={[{ value: "today", label: "Today" }, { value: "7", label: "7 Days" }, { value: "30", label: "30 Days" }, { value: "90", label: "3 Months" }, { value: "365", label: "1 Year" }, { value: "all", label: "All Time" }]} />
        </div>
        <div className="min-w-0 max-w-full">
          <div className="label mb-1.5 !text-[10px]">Filter by</div>
          <Segmented<Who> className="!w-auto" label="Filter by" value={who} onChange={setWho}
            options={[{ value: "all", label: "All Trades" }, { value: "win", label: <><CheckCircle2 />Winners</> }, { value: "loss", label: <><X />Losers</> }]} />
        </div>
      </div>

      <div role="tablist" aria-label="Analysis sections" className="scroll-thin -mt-1 flex gap-1.5 overflow-x-auto">
        {TABS.map((x) => (
          <button key={x.value} role="tab" type="button" aria-selected={tab === x.value} onClick={() => setTab(x.value)}
            className={clsx("inline-flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition [&>svg]:h-4 [&>svg]:w-4",
              tab === x.value ? "border-accent bg-accent/15 text-accent" : "border-line bg-panel text-muted hover:border-faint hover:text-ink")}>
            {x.icon}{x.label}
          </button>
        ))}
      </div>

      {tab === "overview" && <>
      {/* KPI strip */}
      <div className="surface grid grid-cols-1 divide-y divide-line overflow-hidden sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x">
        <div className="relative overflow-hidden bg-gradient-to-br from-accent/10 to-transparent p-5">
          <div className="label !text-[10px]">Total P&amp;L</div>
          <div className={clsx("mt-1 text-[34px] font-bold tracking-tight tabular-nums", s.total < 0 ? "text-loss" : "text-profit")}>{money(s.total)}</div>
          <div className="text-xs text-muted">From {s.count} closed trade{s.count === 1 ? "" : "s"}</div>
        </div>
        <div className="p-5">
          <div className="label !text-[10px]">Win rate</div>
          <div className="mt-1 text-[34px] font-bold tracking-tight text-profit tabular-nums">{s.winRate.toFixed(1)}%</div>
          <SplitBar left={s.wins} right={s.losses} className="mt-1" />
          <div className="mt-2 text-xs text-muted">{s.wins} wins • {s.losses} losses</div>
        </div>
        <div className="p-5">
          <div className="label !text-[10px]">Profit factor</div>
          <div className="mt-1 text-[34px] font-bold tracking-tight text-profit tabular-nums">{pf === undefined ? "—" : pf === Infinity ? "∞" : pf.toFixed(2)}</div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted"><ThumbsUp className="h-3.5 w-3.5" />{pfLabel}</div>
        </div>
        <div className="p-5">
          <div className="label !text-[10px]">Expectancy</div>
          <div className={clsx("mt-1 text-[34px] font-bold tracking-tight tabular-nums", (s.expectancy ?? 0) < 0 ? "text-loss" : "text-profit")}>{money(s.expectancy)}</div>
          <div className="mt-1 text-xs text-muted">Per trade{s.count ? ` · ${fmtRAvg(scoped)}` : ""}</div>
        </div>
      </div>

      {found.length > 0 && (
        <Panel icon={<Lightbulb />} title="What your journal says" sub="Found in your trades for this period">
          <ul className="grid gap-2.5 md:grid-cols-2">
            {found.map((f) => (
              <li key={f.text} className={clsx("flex gap-3 rounded-xl border px-4 py-3 text-sm", f.tone === "good" ? "border-accent/25 bg-accent/5" : f.tone === "bad" ? "border-loss/25 bg-loss/5" : "border-line bg-panel-2/50")}>
                {f.tone === "good" ? <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> : f.tone === "bad" ? <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-loss" /> : <Compass className="mt-0.5 h-4 w-4 shrink-0 text-gold" />}
                {f.text}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* Equity curve */}
      <Panel icon={<Activity />} title="Equity Curve" sub="Cumulative P&L progression" pad={false}
        action={<Segmented className="!w-auto" label="Chart" value={mode} onChange={setMode} options={[{ value: "equity", label: "Equity" }, { value: "drawdown", label: "Drawdown" }]} />}>
        <div className="px-3 pb-2 pt-4 sm:px-5">
          {closed.length ? <PerformanceChart data={curve} dataKey={mode === "equity" ? "cum" : "dd"} fill height={300} /> : <div className="grid h-[300px] place-items-center text-sm text-muted">No closed trades in this period.</div>}
        </div>
        <div className="grid grid-cols-2 divide-x divide-y divide-line border-t border-line sm:grid-cols-4 sm:divide-y-0 xl:grid-cols-8">
          <Cell label="Avg winner" value={money(s.avgWin)} tone="text-profit" />
          <Cell label="Avg loser" value={signed(s.avgLoss)} tone="text-loss" />
          <Cell label="Best trade" value={money(s.best)} tone={toneOf(s.best)} />
          <Cell label="Worst trade" value={signed(s.worst)} tone={toneOf(s.worst)} />
          <Cell label="Win streak" value={s.maxConsecWins} />
          <Cell label="Loss streak" value={s.maxConsecLosses} />
          <Cell label="Risk:Reward" value={s.rrRatio !== undefined ? `1:${s.rrRatio.toFixed(2)}` : "—"} tone="text-profit" />
          <Cell label="Open trades" value={s.open} />
        </div>
      </Panel>

      {/* Win / loss distribution */}
      <Panel icon={<CircleCheck />} title="Win / Loss Distribution" action={<span className="text-xs text-muted">{s.wins} winners · {s.losses} losers</span>}>
        <div className="flex h-7 overflow-hidden rounded-lg bg-panel-3 text-xs font-bold text-white">
          {s.wins > 0 && <div className="grid place-items-center bg-gradient-to-r from-[#2f80ff] to-[#1f6fff]" style={{ width: `${(s.wins / Math.max(1, s.wins + s.losses)) * 100}%` }}>{s.wins}W</div>}
          {s.losses > 0 && <div className="grid flex-1 place-items-center bg-gradient-to-r from-[#d63a3a] to-[#f04444]">{s.losses}L</div>}
        </div>
        <div className="mt-4 grid grid-cols-1 divide-y divide-line rounded-xl border border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Cell label="Gross profit" value={money(s.grossProfit)} tone="text-profit" />
          <Cell label="Gross loss" value={signed(s.grossLoss)} tone="text-loss" />
          <Cell label="Net result" value={money(s.total)} tone={toneOf(s.total)} />
        </div>
      </Panel>

      {/* Long/short · day · symbols */}
      <div className="surface grid grid-cols-1 divide-y divide-line lg:grid-cols-3 lg:divide-x lg:divide-y-0">
        <div className="p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold"><ArrowLeftRight className="h-4 w-4 text-accent" />Long vs Short</h2>
          <p className="text-xs text-muted">Performance by trade direction</p>
          <SplitBar left={L.count} right={S.count} className="mt-4" />
          <div className="mt-4 divide-y divide-line rounded-xl border border-line">
            {([["Long", L, TrendingUp, "bg-profit"], ["Short", S, TrendingDown, "bg-loss"]] as const).map(([n, x, I, c]) => (
              <div key={n} className="flex items-center gap-2 px-3 py-3 text-sm">
                <i className={clsx("h-2 w-2 rounded-sm", c)} /><I className="h-3.5 w-3.5" /><span className="font-semibold">{n}</span>
                <span className="ml-auto text-xs text-muted">{x.count} trades · {x.win.toFixed(1)}%</span>
                <span className={clsx("w-20 text-right font-bold tabular-nums", toneOf(x.pnl))}>{x.count ? signed(x.pnl) : "—"}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold"><CalendarDays className="h-4 w-4 text-accent" />Day Performance</h2>
          <p className="text-xs text-muted">Find your best trading days</p>
          <div className="mt-4 flex flex-col gap-1.5">
            {dow.map((x) => (
              <div key={x.d} className="grid grid-cols-[40px_1fr_70px] items-center gap-2 text-xs">
                <span className={clsx("font-medium", x.d === todayDow ? "text-accent" : "text-muted")}>{x.d}</span>
                <div className="relative h-3 border-l border-line">
                  {x.n > 0 && <div className={clsx("absolute inset-y-0 left-0 rounded-r", x.pnl >= 0 ? "bg-profit" : "bg-loss")} style={{ width: `${(Math.abs(x.pnl) / dowMax) * 100}%` }} />}
                </div>
                <span className={clsx("text-right font-semibold tabular-nums", x.n ? toneOf(x.pnl) : "text-muted")}>{x.n ? money(x.pnl) : "—"}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold"><Trophy className="h-4 w-4 text-accent" />Top Symbols</h2>
          <p className="text-xs text-muted">Best performing assets</p>
          <div className="mt-4 flex flex-col gap-2">
            {symbols.length === 0 && <p className="text-sm text-muted">No closed trades.</p>}
            {symbols.map((g, i) => (
              <div key={g.key} className="flex items-center gap-3 rounded-xl border border-line px-4 py-3">
                <span className="text-xs text-muted">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold">{g.key}</div>
                  <div className="mt-1 flex items-center gap-2 text-[11px] text-muted"><span className="h-1 w-8 overflow-hidden rounded-full bg-panel-3"><i className="block h-full bg-profit" style={{ width: `${g.winRate}%` }} /></span>{g.count} trades · {g.winRate.toFixed(0)}% win</div>
                </div>
                <span className={clsx("text-sm font-bold tabular-nums", toneOf(g.totalPnl))}>{money(g.totalPnl)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Session performance */}
      <Panel icon={<Globe />} title="Session Performance" sub={`Breakdown by trading session — ${sessions.map((x) => x.name).join(", ")} (IST)`} pad={false}>
        <div className="px-5 pb-6 pt-8">
          <div className="relative">
            <div className="relative flex h-9 overflow-hidden rounded-lg bg-panel-3 text-xs font-bold text-white">
              {segs.map((g, k) => (
                <div key={k} className={clsx("absolute inset-y-0 grid place-items-center border-r border-bg/40", SESSION_STYLE[g.i % 3].bar)} style={{ left: `${(g.from / 1440) * 100}%`, width: `${((g.to - g.from) / 1440) * 100}%` }}>
                  {g.name && <span className="truncate px-1">{g.name}</span>}
                </div>
              ))}
            </div>
            {nowPct !== undefined && (
              <div className="absolute -top-6 bottom-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${nowPct}%` }}>
                <span className="rounded bg-white px-1.5 py-0.5 text-[9px] font-bold text-black">NOW</span>
                <span className="w-0.5 flex-1 bg-white" />
              </div>
            )}
          </div>
          <div className="relative mt-2 h-4 text-[10px] text-muted">
            {[0, 6, 12, 18, 24].map((h) => <span key={h} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: `${(h / 24) * 100}%` }}>{String(h).padStart(2, "0")}:00</span>)}
          </div>
        </div>
        <div className="grid grid-cols-1 divide-y divide-line border-t border-line md:grid-cols-3 md:divide-x md:divide-y-0">
          {sessions.map((w, i) => {
            const ts = closed.filter((t) => t.session === w.name);
            const st = A.stats(w.name, ts);
            const lots = ts.reduce((a, t) => a + Number(t.lots ?? 0) * Number(t.positions ?? 1), 0);
            const style = SESSION_STYLE[i % 3];
            const Icon = style.icon;
            return (
              <div key={w.id} className="p-5">
                <div className="flex items-center gap-3">
                  <span className={clsx("grid h-10 w-10 place-items-center rounded-xl", style.tile)}><Icon className="h-5 w-5" /></span>
                  <div>
                    <div className="flex items-center gap-2 font-semibold">{w.name}{!w.allowed && <Tag tone="loss">Blocked</Tag>}</div>
                    <div className="text-[11px] text-muted">{w.startIst} – {w.endIst} IST</div>
                  </div>
                </div>
                <div className={clsx("mt-3 text-2xl font-bold tabular-nums", ts.length ? toneOf(st.totalPnl) || "text-ink" : "text-muted")}>{ts.length ? money(st.totalPnl) : "—"}</div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-panel-3"><div className={clsx("h-full", style.line)} style={{ width: `${closed.length ? (ts.length / closed.length) * 100 : 0}%` }} /></div>
                <div className="mt-4 grid grid-cols-2 gap-y-3 text-sm">
                  <div><div className="label !text-[10px]">Trades</div><div className="font-bold">{ts.length}</div></div>
                  <div><div className="label !text-[10px]">Win rate</div><div className={clsx("font-bold", ts.length && "text-profit")}>{ts.length ? `${st.winRate.toFixed(1)}%` : "—"}</div></div>
                  <div><div className="label !text-[10px]">Avg trade</div><div className={clsx("font-bold", toneOf(st.totalPnl))}>{ts.length ? money(st.totalPnl / ts.length) : "—"}</div></div>
                  <div><div className="label !text-[10px]">Volume</div><div className="font-bold">{totalLots ? `${Math.round((lots / totalLots) * 100)}%` : "0%"}</div></div>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      </>}

      {tab === "setups" && <SetupsTab models={models} scoped={scoped} grades={grades} bias={bias} rDist={rDist} rMax={rMax} avgScore={avgScore} modelOf={modelOf} symbols={symbols} />}
      {tab === "discipline" && <DisciplineTab fvb={fvb} scoreRows={scoreRows} ruleCost={ruleCost} late={late} missed={missed} streak={streak} />}
      {tab === "psychology" && <PsychologyTab emo={emo} mistakes={mistakes} again={again} calmVsNot={calmVsNot} />}

      {tab === "calendar" && <>
      {/* Trading calendar */}
      <Panel icon={<CalendarDays />} title="Trading Calendar" sub="Daily P&L heatmap — click a day to see its trades" pad={false}
        action={<MonthNav large month={month} onShift={(n) => { const [y, m] = month.split("-").map(Number); setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)); }} />}>
        <div className="mt-4 grid grid-cols-1 border-t border-line lg:grid-cols-[1fr_340px]">
          <div className="p-5"><MonthCalendar days={days} month={month} onMonth={setMonth} hideHeader size="lg" selected={day} onSelect={(d) => setDay(d === day ? undefined : d)} /></div>
          <div className="border-t border-line lg:border-l lg:border-t-0">
            <div className="flex items-center gap-2 border-b border-line px-5 py-4 text-[15px] font-semibold"><ClipboardList className="h-4 w-4 text-accent" />Day Trades{day && <span className="ml-auto text-xs font-normal text-muted">{day}</span>}</div>
            {dayTrades.length ? (
              <div className="flex flex-col gap-2 p-4">{dayTrades.map((t) => <ActivityRow key={t.id} t={t} currency={account?.currency} />)}</div>
            ) : (
              <div className="grid h-[300px] place-items-center px-8 text-center text-sm text-muted">
                <div className="flex flex-col items-center gap-3"><CalendarDays className="h-10 w-10 text-faint" strokeWidth={1.3} />{day ? "No trades on this day" : "Click on a day with trades to view details"}</div>
              </div>
            )}
          </div>
        </div>
      </Panel>

      </>}

      {tab === "stats" && <>
      {/* Your stats */}
      <Panel icon={<ClipboardList />} title="Your Stats" pad={false} action={<Tag tone="accent" className="rounded-full !px-3 uppercase">{range === "all" ? "All time" : range === "today" ? "Today" : `${range} days`}</Tag>}>
        <div className="mt-4 grid grid-cols-1 divide-y divide-line border-y border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Cell className="!px-5" label="Best month" value={<span className="text-2xl">{money(s.bestMonth?.[1])}</span>} tone={toneOf(s.bestMonth?.[1])} sub={s.bestMonth ? monthLabel(s.bestMonth[0]) : "—"} />
          <Cell className="!px-5" label="Worst month" value={<span className="text-2xl">{money(s.worstMonth?.[1])}</span>} tone={toneOf(s.worstMonth?.[1])} sub={s.worstMonth ? monthLabel(s.worstMonth[0]) : "—"} />
          <Cell className="!px-5" label="Average" value={<span className="text-2xl">{money(s.avgMonth)}</span>} tone={toneOf(s.avgMonth)} sub="per Month" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 md:divide-x md:divide-line">
          <StatList rows={[
            ["Total P&L", money(s.total), toneOf(s.total)],
            ["Average daily volume", s.avgDailyVolume.toFixed(2)],
            ["Average winning trade", money(s.avgWin), "text-profit"],
            ["Average losing trade", signed(s.avgLoss), "text-loss"],
            ["Total number of trades", s.count],
            ["Number of winning trades", s.wins, "text-profit"],
            ["Number of losing trades", s.losses, "text-loss"],
            ["Number of break even trades", s.breakeven],
            ["Max consecutive wins", s.maxConsecWins, "text-profit"],
            ["Max consecutive losses", s.maxConsecLosses, "text-loss"],
            ["Total commissions", money(s.commissions)],
            ["Total swap", money(s.swap)],
            ["Largest profit", money(s.best), toneOf(s.best)],
            ["Largest loss", signed(s.worst), toneOf(s.worst)],
            ["Avg hold time (All)", formatDuration(s.holdAll)],
            ["Avg hold time (Winners)", formatDuration(s.holdWin)],
            ["Avg hold time (Losers)", formatDuration(s.holdLoss)],
          ]} />
          <StatList rows={[
            ["Open trades", s.open],
            ["Total trading days", s.tradingDays],
            ["Winning days", s.winningDays, "text-profit"],
            ["Losing days", s.losingDays, "text-loss"],
            ["Breakeven days", s.breakevenDays],
            ["Max consecutive winning days", s.maxConsecWinDays, "text-profit"],
            ["Max consecutive losing days", s.maxConsecLossDays, "text-loss"],
            ["Average daily P&L", money(s.avgDaily), toneOf(s.avgDaily)],
            ["Average winning day P&L", money(s.avgWinDay), "text-profit"],
            ["Average losing day P&L", signed(s.avgLossDay ?? 0), "text-loss"],
            ["Largest profitable day", money(s.bestDay), "text-profit"],
            ["Largest losing day", signed(s.worstDay ?? 0), "text-loss"],
            ["Trade expectancy", money(s.expectancy), toneOf(s.expectancy)],
            ["Max drawdown", signed(s.maxDD), "text-loss"],
            ["Max drawdown %", s.maxDDPct !== undefined ? `${s.maxDDPct.toFixed(2)}%` : "—", "text-loss"],
          ]} />
        </div>
      </Panel>
      </>}
    </div>
  );
}

function monthLabel(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}

function StatList({ rows }: { rows: [string, ReactNode, string?][] }) {
  return (
    <div>
      {rows.map(([k, v, tone]) => (
        <div key={k} className="flex items-center justify-between border-b border-line px-5 py-3 text-sm last:border-0">
          <span className="text-ink/80">{k}</span>
          <span className={clsx("font-semibold tabular-nums", tone)}>{v}</span>
        </div>
      ))}
    </div>
  );
}

function fmtRAvg(ts: Trade[]) {
  const rs = ts.filter(A.isResult).map((t) => t.rRealized).filter((r): r is number => r !== undefined);
  if (!rs.length) return "—";
  const a = rs.reduce((x, y) => x + y, 0) / rs.length;
  return `${a >= 0 ? "+" : ""}${a.toFixed(2)}R avg`;
}

/** One row per group: P&L bar (diverging from the middle), trades, win %, avg R. */
function GroupBars({ rows, extra, empty = "No closed trades in this period." }: { rows: A.GroupStats[]; extra?: (g: A.GroupStats) => ReactNode; empty?: string }) {
  const shown = rows.filter((r) => r.count > 0);
  if (!shown.length) return <p className="text-sm text-muted">{empty}</p>;
  const max = Math.max(1, ...shown.map((r) => Math.abs(r.totalPnl)));
  return (
    <div className="flex flex-col">
      {shown.map((g) => (
        <div key={g.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-t border-line py-3 first:border-0 sm:grid-cols-[minmax(110px,180px)_minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <div className="truncate font-semibold" title={g.key}>{g.key}</div>
            <div className="text-[11px] text-muted">{g.count} trade{g.count === 1 ? "" : "s"} · {g.winRate.toFixed(0)}% win · {g.avgR !== undefined ? `${g.avgR >= 0 ? "+" : ""}${g.avgR.toFixed(2)}R` : "—"}{extra ? <> · {extra(g)}</> : null}</div>
          </div>
          <div className="col-span-2 row-start-2 grid h-2.5 grid-cols-2 sm:col-span-1 sm:row-start-auto">
            <div className="flex justify-end border-r border-faint/40">{g.totalPnl < 0 && <div className="h-full rounded-l bg-loss" style={{ width: `${(Math.abs(g.totalPnl) / max) * 100}%` }} />}</div>
            <div>{g.totalPnl > 0 && <div className="h-full rounded-r bg-profit" style={{ width: `${(g.totalPnl / max) * 100}%` }} />}</div>
          </div>
          <div className={clsx("w-24 text-right font-bold tabular-nums", toneOf(g.totalPnl))}>{money(g.totalPnl)}</div>
        </div>
      ))}
    </div>
  );
}

function SetupsTab({ models, scoped, grades, bias, rDist, rMax, avgScore, modelOf, symbols }: {
  models: A.GroupStats[]; scoped: Trade[]; grades: A.GroupStats[]; bias: A.GroupStats[]; rDist: { key: string; count: number; positive: boolean }[]; rMax: number;
  avgScore: (ts: Trade[]) => number | undefined; modelOf: (t: Trade) => string | undefined; symbols: A.GroupStats[];
}) {
  return (
    <>
      <Panel icon={<Target />} title="Entry models" sub="Which TOPG setups make you money">
        <GroupBars rows={models} extra={(g) => { const sc = avgScore(scoped.filter((t) => (modelOf(t) ?? "No model") === g.key)); return sc !== undefined ? `score ${sc.toFixed(1)}` : "no score yet"; }} />
      </Panel>
      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel icon={<Award />} title="Setup grade" sub="A+ = every required item plus bonus confluence">
          <GroupBars rows={grades} empty="No graded trades in this period." />
        </Panel>
        <Panel icon={<Compass />} title="HTF bias" sub="Trading with the impulse vs. against it">
          <GroupBars rows={bias} empty="Record the HTF bias in the journal to see this." />
        </Panel>
      </div>
      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel icon={<Activity />} title="R-multiple distribution" sub="How far each closed trade ran, in R">
          <div className="flex h-44 items-end gap-2">
            {rDist.map((b) => (
              <div key={b.key} className="flex flex-1 flex-col items-center gap-1.5">
                <span className="text-xs font-semibold tabular-nums">{b.count || ""}</span>
                <div className={clsx("w-full rounded-t-md", b.positive ? "bg-profit" : b.key === "0R" ? "bg-faint" : "bg-loss")} style={{ height: `${(b.count / rMax) * 120}px`, minHeight: b.count ? 4 : 0 }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-2 border-t border-line pt-2">
            {rDist.map((b) => <span key={b.key} className="flex-1 text-center text-[10px] text-muted">{b.key}</span>)}
          </div>
        </Panel>
        <Panel icon={<Trophy />} title="Instruments">
          <GroupBars rows={symbols} />
        </Panel>
      </div>
    </>
  );
}

function DisciplineTab({ fvb, scoreRows, ruleCost, late, missed, streak }: {
  fvb: ReturnType<typeof A.followedVsBroken>; scoreRows: A.GroupStats[]; ruleCost: ReturnType<typeof A.costPerRule>; late: Trade[];
  missed: ReturnType<typeof A.missedSummary>; streak: ReturnType<typeof A.streaks>;
}) {
  const latePnl = late.reduce((a, t) => a + Number(t.pnl ?? 0), 0);
  const byBreaches = [...ruleCost].sort((a, b) => b.breaches - a.breaches).slice(0, 6);
  const maxB = Math.max(1, ...byBreaches.map((r) => r.breaches));
  return (
    <>
      <div className="grid gap-4 md:grid-cols-3">
        {[fvb.clean, fvb.minor, fvb.broken].map((r) => (
          <div key={r.key} className={clsx("surface p-5", r.key === "Clean" ? "!border-profit/30" : r.key === "Rules broken" ? "!border-loss/30" : "!border-warn/30")}>
            <div className={clsx("label", r.key === "Clean" ? "!text-profit" : r.key === "Rules broken" ? "!text-loss" : "!text-warn")}>{r.key === "Clean" ? "Every rule followed" : r.key === "Rules broken" ? "Critical rule broken" : "Minor slips"}</div>
            <div className={clsx("mt-1 text-3xl font-bold tabular-nums", toneOf(r.totalPnl))}>{money(r.totalPnl)}</div>
            <div className="mt-1 text-xs text-muted">{r.count} trades · {r.count ? r.winRate.toFixed(0) : 0}% win · {r.avgR !== undefined ? `${r.avgR >= 0 ? "+" : ""}${r.avgR.toFixed(2)}R avg` : "—"}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel icon={<Star />} title="Review score vs. results" sub="Your 1–10 process score from step 3">
          <GroupBars rows={scoreRows} empty="Finish the Review step on your trades to see this." />
        </Panel>
        <Panel icon={<ListChecks />} title="Rules you break most">
          {byBreaches.length === 0 ? <p className="text-sm text-accent">No rule broken in this period.</p> : (
            <ol className="flex flex-col gap-3">
              {byBreaches.map((r) => (
                <li key={r.label} className="text-sm">
                  <div className="flex items-center gap-3"><span className="min-w-0 flex-1 truncate" title={r.label}>{r.label}</span><Tag tone={r.severity === "Critical" ? "loss" : "warn"}>{r.breaches}×</Tag><span className={clsx("w-20 text-right font-semibold tabular-nums", toneOf(r.pnl))}>{money(r.pnl)}</span></div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-panel-2"><div className="h-full rounded-full bg-loss/70" style={{ width: `${(r.breaches / maxB) * 100}%` }} /></div>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="surface p-5">
          <div className="label">Rule 1 · after the first win</div>
          <div className={clsx("mt-1 text-3xl font-bold tabular-nums", late.length ? "text-loss" : "text-profit")}>{late.length}</div>
          <div className="mt-1 text-xs text-muted">{late.length ? `trades taken after a winning trade the same day, ${money(latePnl)}` : "You stopped after every first win."}</div>
        </div>
        <div className="surface p-5">
          <div className="label">Clean streak</div>
          <div className="mt-1 text-3xl font-bold tabular-nums">{streak.currentClean}<span className="text-base text-muted"> now</span></div>
          <div className="mt-1 text-xs text-muted">Best {streak.bestClean} clean trades in a row · {streak.bestSessions} clean sessions</div>
        </div>
        <div className="surface p-5">
          <div className="flex items-center justify-between"><span className="label">Missed setups</span><Link href="/trades/new?type=missed" className="text-xs text-accent">+ Log</Link></div>
          <div className="mt-1 text-3xl font-bold tabular-nums">{missed.count}</div>
          <div className="mt-1 text-xs text-muted">{missed.withExit ? `${missed.totalR >= 0 ? "+" : ""}${missed.totalR.toFixed(1)}R left on the table` : "No hypothetical exits logged"}</div>
        </div>
      </div>
    </>
  );
}

function PsychologyTab({ emo, mistakes, again, calmVsNot }: {
  emo: (k: "emotionsBefore" | "emotionsDuring" | "emotionsAfter") => ReturnType<typeof tagStats>; mistakes: ReturnType<typeof tagStats>;
  again: { yes: A.GroupStats; no: A.GroupStats }; calmVsNot: A.GroupStats[];
}) {
  return (
    <>
      <Panel icon={<HeartPulse />} title="Calm vs. emotional trades" sub="Emotions logged before and during the trade">
        <GroupBars rows={calmVsNot} empty="Log emotions in the journal to see this." />
      </Panel>
      <div className="grid gap-5 lg:grid-cols-3 [&>*]:min-w-0">
        <Panel icon={<HeartPulse />} title="Before the trade"><TagTable rows={emo("emotionsBefore")} empty="No emotions logged." showWin /></Panel>
        <Panel icon={<HeartPulse />} title="During the trade"><TagTable rows={emo("emotionsDuring")} empty="No emotions logged." showWin /></Panel>
        <Panel icon={<HeartPulse />} title="After the trade"><TagTable rows={emo("emotionsAfter")} empty="No emotions logged." showWin /></Panel>
      </div>
      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Panel icon={<TriangleAlert />} title="Mistakes that cost you" sub="P&L of trades tagged with each mistake">
          <TagTable rows={mistakes} empty="No mistakes tagged in this period." bar="bg-loss/60" />
        </Panel>
        <Panel icon={<ThumbsUp />} title="Would you take it again?" sub="Your answer in the Review step">
          <GroupBars rows={[{ ...again.yes, key: "Yes" }, { ...again.no, key: "No" }]} empty="Answer it in the Review step to see this." />
        </Panel>
      </div>
    </>
  );
}
