"use client";

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowRight, Banknote, CircleCheck, Clock, HeartPulse, LineChart, NotebookPen, Plus, ShieldCheck, Sparkles, Target, TriangleAlert, Trophy, Wallet } from "lucide-react";
import type { SessionWindow, Trade } from "@/lib/types";
import { useApp } from "@/lib/store";
import { tradeCode } from "@/lib/factory";
import { addDays, dayOfWeek, inWindow, nowIstTime, todayIst, toMinutes } from "@/lib/time";
import { fmtMoney, fmtR } from "@/lib/calc";
import * as A from "@/lib/analytics";
import { Button, Card, Empty, ProgressBar, Segmented, Stat, Tag } from "@/components/ui";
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


interface TagRow { key: string; count: number; wins: number; pnl: number }

function tagStats(trades: Trade[], pick: (t: Trade) => string[]): TagRow[] {
  const m = new Map<string, TagRow>();
  for (const t of trades) {
    const res = A.isResult(t);
    const pnl = res ? Number(t.pnl ?? 0) : 0;
    for (const tag of pick(t)) {
      const r = m.get(tag) ?? { key: tag, count: 0, wins: 0, pnl: 0 };
      r.count++;
      if (res && pnl > 0) r.wins++;
      r.pnl += pnl;
      m.set(tag, r);
    }
  }
  return [...m.values()].sort((a, b) => a.pnl - b.pnl || b.count - a.count).slice(0, 6);
}

function TagTable({ rows, empty, showWin }: { rows: TagRow[]; empty: string; showWin?: boolean }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.count));
  return (
    <ol className="flex flex-col">
      {rows.map((r) => (
        <li key={r.key} className="flex items-center gap-3 border-t border-line py-2.5 text-sm first:border-0">
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium" title={r.key}>{r.key}</div>
            <div className="mt-1.5 h-1.5 rounded-full bg-panel-2"><div className="h-full rounded-full bg-accent/60" style={{ width: `${(r.count / max) * 100}%` }} /></div>
          </div>
          <Tag>{r.count}×</Tag>
          {showWin && <span className="w-12 text-right text-xs tabular-nums text-muted">{r.count ? Math.round((r.wins / r.count) * 100) : 0}% W</span>}
          <span className={clsx("w-24 text-right font-semibold tabular-nums", r.pnl < 0 ? "text-loss" : r.pnl > 0 ? "text-profit" : "")}>{fmtMoney(r.pnl)}</span>
        </li>
      ))}
    </ol>
  );
}

const fmtIn = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`);

/** Where the IST clock sits against the blueprint's session windows. */
function sessionNow(sessions: SessionWindow[], time: string) {
  const now = toMinutes(time);
  const current = sessions.find((w) => inWindow(time, w));
  const next = sessions
    .filter((w) => w.allowed && w !== current)
    .map((w) => ({ w, in: (toMinutes(w.startIst) - now + 1440) % 1440 }))
    .sort((a, b) => a.in - b.in)[0];
  const endsIn = current ? (toMinutes(current.endIst) - now + 1440) % 1440 : 0;
  return { current, endsIn, next };
}

function greeting(time: string) {
  const h = Number(time.slice(0, 2));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function TodayHero() {
  const { trades, current, account, ackedToday } = useApp();
  const [time, setTime] = useState(() => nowIstTime());
  useEffect(() => {
    const id = setInterval(() => setTime(nowIstTime()), 30_000);
    return () => clearInterval(id);
  }, []);
  const today = todayIst();
  const todays = trades.filter((t) => t.date === today && t.entryType !== "missed");
  const max = current?.maxTradesPerDay ?? 2;
  const won = todays.some((t) => t.status === "closed" && Number(t.pnl ?? 0) > 0);
  const done = won || todays.length >= max;
  const pnl = todays.reduce((s, t) => s + (A.isResult(t) ? Number(t.pnl ?? 0) : 0), 0);
  const open = todays.filter((t) => t.status === "open").length;
  const pending = trades.filter((t) => t.completenessPct < 100).length;
  const s = sessionNow(current?.sessions ?? [], time);

  let status: { tone: "profit" | "loss" | "warn" | "muted"; title: string; sub: string };
  if (done) status = { tone: won ? "profit" : "warn", title: won ? "Win booked. Done for today." : "Max trades taken. Done for today.", sub: won ? "Rule 1: no more trades after the first win." : `Rule 1: max ${max} trades a day.` };
  else if (s.current && s.current.allowed) status = { tone: "profit", title: `${s.current.name} session is open`, sub: `Closes in ${fmtIn(s.endsIn)} (${s.current.endIst} IST)` };
  else if (s.current) status = { tone: "loss", title: `${s.current.name}: don't trade`, sub: s.next ? `Next: ${s.next.w.name} at ${s.next.w.startIst} IST, in ${fmtIn(s.next.in)}` : "This session is blocked in your blueprint." };
  else status = { tone: "muted", title: "Outside your sessions", sub: s.next ? `Next: ${s.next.w.name} at ${s.next.w.startIst} IST, in ${fmtIn(s.next.in)}` : "No allowed session set in your blueprint." };

  const dot = { profit: "bg-profit", loss: "bg-loss", warn: "bg-warn", muted: "bg-faint" }[status.tone];

  return (
    <section className="surface relative overflow-hidden p-5 sm:p-7">
      <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-accent/10 blur-3xl" />
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-muted">{dayOfWeek(today)}, {today} · {time} IST</div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{greeting(time)}, trader</h1>
          <div className="mt-3 flex items-start gap-2.5">
            <span className={clsx("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", dot, status.tone === "profit" && !done && "animate-pulse")} />
            <div>
              <div className="text-[15px] font-semibold">{status.title}</div>
              <div className="text-[13px] text-muted">{status.sub}</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:w-[560px]">
          <div className="rounded-2xl border border-line bg-panel-2/60 p-3.5">
            <div className="label">Trades today</div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{todays.length}<span className="text-base text-muted">/{max}</span></div>
            <div className="mt-2 flex gap-1">{Array.from({ length: max }, (_, i) => <span key={i} className={clsx("h-1.5 flex-1 rounded-full", i < todays.length ? (done ? "bg-warn" : "bg-accent") : "bg-panel")} />)}</div>
          </div>
          <div className="rounded-2xl border border-line bg-panel-2/60 p-3.5">
            <div className="label">Today P&amp;L</div>
            <div className={clsx("mt-1 truncate text-2xl font-bold tabular-nums", pnl > 0 ? "text-profit" : pnl < 0 ? "text-loss" : "")}>{fmtMoney(pnl, account?.currency)}</div>
            <div className="mt-1 text-xs text-muted">{open ? `${open} open` : "No open trades"}</div>
          </div>
          <Link href="/journal" className={clsx("rounded-2xl border p-3.5 transition", pending ? "border-warn/30 bg-warn/5 hover:border-warn/60" : "border-line bg-panel-2/60 hover:border-faint")}>
            <div className="label">To journal</div>
            <div className={clsx("mt-1 text-2xl font-bold tabular-nums", pending && "text-warn")}>{pending}</div>
            <div className="mt-1 text-xs text-muted">{pending ? "Open journal →" : "All caught up"}</div>
          </Link>
          <div className="rounded-2xl border border-line bg-panel-2/60 p-3.5">
            <div className="label">Rules</div>
            <div className={clsx("mt-1 text-[17px] font-bold leading-8", ackedToday ? "text-profit" : "text-warn")}>{ackedToday ? "Read ✓" : "Not read"}</div>
            <div className="mt-1 text-xs text-muted">{ackedToday ? "Acknowledged today" : "Read before trading"}</div>
          </div>
        </div>
      </div>
      <div className="relative mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
        <Link href="/trades/new"><Button variant={done ? "ghost" : "primary"}><Plus className="h-4 w-4" />Add trade</Button></Link>
        <Link href="/plan"><Button><Clock className="h-4 w-4" />Daily plan</Button></Link>
        <Link href="/playbook"><Button variant="ghost"><Sparkles className="h-4 w-4" />Playbook</Button></Link>
      </div>
    </section>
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
  const toJournal = [...trades].filter((t) => t.completenessPct < 100).sort((a, b) => b.entryAtUtc.localeCompare(a.entryAtUtc));
  const mistakes = tagStats(scoped, (t) => t.mistakes);
  const emotions = tagStats(scoped, (t) => [...new Set([...t.emotionsBefore, ...t.emotionsDuring])]);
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
      <TodayHero />

      {/* KPI row */}
      <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:gap-4 xl:grid-cols-4 xl:gap-6">
        <Stat label="Net P&L" value={fmtMoney(k.totalPnl, currency)} tone={tone(k.totalPnl)} icon={<Wallet />}
          sub={<Link href="/trades" className="inline-flex items-center gap-1 text-accent"><ArrowRight className="h-3.5 w-3.5" />{k.count} trades</Link>} />
        <Stat label="Win rate" value={`${k.winRate.toFixed(0)}%`} icon={<Trophy />} sub={`${ds.count} closed`}>
          <div className="mt-2 max-w-[190px]"><ProgressBar pct={k.winRate} label="Win rate" /></div>
        </Stat>
        <Stat label="Expectancy" value={fmtR(k.expectancyR)} tone={k.expectancyR !== undefined ? tone(k.expectancyR) : undefined} icon={<Banknote />} iconTone="teal"
          sub={`Profit factor ${k.profitFactor === undefined ? "—" : k.profitFactor === Infinity ? "∞" : k.profitFactor.toFixed(2)}`} />
        <Stat label="Rules followed" value={`${k.compliance}%`} icon={<Activity />} iconTone="gold" sub={`${clean} clean trade${clean === 1 ? "" : "s"}`} />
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

      {/* Journal queue + recent activity */}
      <div className="grid gap-6 xl:grid-cols-2 xl:gap-8 [&>*]:min-w-0">
        <Card title={<span className="text-lg">Journal queue</span>} icon={<NotebookPen />}
          action={toJournal.length ? <Tag tone="warn">{toJournal.length} to journal</Tag> : <Tag tone="accent">All done</Tag>}>
          {toJournal.length === 0 ? (
            <div className="flex h-[150px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-panel-2/40 text-center text-muted">
              <CircleCheck className="h-9 w-9 text-accent" strokeWidth={1.5} />
              <span className="text-base">Every trade is journaled. Good discipline.</span>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {toJournal.slice(0, 4).map((t) => (
                <Link key={t.id} href={`/journal?id=${t.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-panel-2/60 px-4 py-3 transition hover:border-warn/50">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-bold">{tradeCode(t.seq)}</span>
                      <Tag tone={t.direction === "long" ? "accent" : "loss"} className="uppercase">{t.direction}</Tag>
                      {t.entryType === "missed" && <Tag>Missed</Tag>}
                    </div>
                    <div className="mt-1 text-[13px] text-muted">{t.date} · {t.session}</div>
                  </div>
                  <div className="w-24">
                    <div className="mb-1 text-right text-xs font-semibold text-warn">{t.completenessPct}%</div>
                    <ProgressBar pct={t.completenessPct} label={`${tradeCode(t.seq)} journal`} />
                  </div>
                </Link>
              ))}
            </div>
          )}
          <LinkFooter href="/journal">Open journal</LinkFooter>
        </Card>

        <Card title={<span className="text-lg">Recent trades</span>} action={open.length ? <Tag>{open.length} open</Tag> : <span className="rounded-lg border border-line bg-panel-2 px-3 py-1 text-[13px] text-muted">{trades.length} trades</span>}>
          <div className="flex flex-col gap-3">{recent.map((t) => <ActivityRow key={t.id} t={t} currency={currency} />)}</div>
          <LinkFooter href="/trades">View all trades</LinkFooter>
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

      <div className="grid gap-6 xl:grid-cols-3 xl:gap-8 [&>*]:min-w-0">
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

      <div className="grid gap-6 xl:grid-cols-2 xl:gap-8 [&>*]:min-w-0">
        <Card title="Mistakes that cost you" icon={<TriangleAlert />} sub="From your journal · P&L of trades tagged with each mistake">
          <TagTable rows={mistakes} empty="No mistakes tagged in this period. Tag them in the Journal." />
        </Card>
        <Card title="Emotions vs. results" icon={<HeartPulse />} sub="Emotions before / during the trade">
          <TagTable rows={emotions} empty="No emotions logged in this period. Add them in the Journal." showWin />
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2 xl:gap-8 [&>*]:min-w-0">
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

      <div className="grid gap-6 xl:grid-cols-2 xl:gap-8 [&>*]:min-w-0">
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
