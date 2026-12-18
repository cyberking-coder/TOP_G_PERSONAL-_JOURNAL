"use client";

import clsx from "clsx";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ConfirmationTable, MtfFinder } from "@/components/playbook-tools";
import { ModelPicker } from "@/components/ModelPicker";
import { useApp } from "@/lib/store";
import { blankTrade, PLAN_KEY } from "@/lib/factory";
import { deriveTrade } from "@/lib/derive";
import { componentsForModels, gradeSetup, modelLabel, modelsOf, relevantComponentIds, requiredComponentIds } from "@/lib/grading";
import { deriveSession, istToUtcIso, nowIstTime, todayIst } from "@/lib/time";
import { ArrowRight, CalendarCheck, Check, CircleCheck, CircleDashed, CircleX, Clock, Compass, Crosshair, Puzzle, RotateCcw, ShieldCheck, Trophy, Zap } from "lucide-react";
import { Button, DirectionToggle, Field, GradeChip, SectionLabel, Segmented, Tag } from "@/components/ui";
import type { Direction, HtfBias, StrategyComponent as Component, StrategyVersion, Trade } from "@/lib/types";

/** What the plan remembers for the day, so leaving the page doesn't lose it. */
interface SavedPlan {
  time: string;
  direction: Direction;
  htfBias?: HtfBias;
  entryModelId?: string;
  componentIds: string[];
  confirmed: string[];
}
const storeKey = (day: string) => `topg-plan-${day}`;

function loadPlan(day: string): SavedPlan | undefined {
  try {
    const raw = localStorage.getItem(storeKey(day));
    return raw ? (JSON.parse(raw) as SavedPlan) : undefined;
  } catch {
    return undefined;
  }
}

/** Pre-trade check: read the market, pick the setup, tick the checklist, confirm the rules. GO or NO-GO. */
export default function PlanPage() {
  const { current, account, settings, trades } = useApp();
  const router = useRouter();
  const today = todayIst();
  const [time, setTime] = useState(nowIstTime());
  const [t, setT] = useState<Trade>();
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());

  // Start from a blank trade, then restore today's saved plan if there is one.
  useEffect(() => {
    if (t || !current || !account || !settings) return;
    const base: Trade = { ...blankTrade(current, account.id, settings.nextSeq), slMoved: "no" };
    const saved = loadPlan(today);
    if (saved) {
      const ids = new Set(current.components.map((c) => c.id));
      const models = new Set(current.entryModels.map((m) => m.id));
      const entryModelId = saved.entryModelId?.split("+").filter((id) => models.has(id)).join("+") || undefined;
      setT({ ...base, direction: saved.direction, htfBias: saved.htfBias, entryModelId, componentIds: saved.componentIds.filter((id) => ids.has(id)) });
      setTime(saved.time || nowIstTime());
      setConfirmed(new Set(saved.confirmed));
    } else setT(base);
  }, [t, current, account, settings, today]);

  useEffect(() => {
    if (!t) return;
    const plan: SavedPlan = { time, direction: t.direction, htfBias: t.htfBias, entryModelId: t.entryModelId, componentIds: t.componentIds, confirmed: [...confirmed] };
    localStorage.setItem(storeKey(today), JSON.stringify(plan));
  }, [t, time, confirmed, today]);

  const result = useMemo(() => {
    if (!t || !current) return undefined;
    const draft = { ...t, date: today, entryAtUtc: istToUtcIso(today, time), session: deriveSession(time, current.sessions) };
    const d = deriveTrade(draft, current, trades, { before: false, after: false });
    const grade = gradeSetup(current, draft.componentIds, draft.entryModelId);
    const fails: string[] = [];
    if (!draft.entryModelId) fails.push("Choose an entry model (one or a combination)");
    if (!draft.htfBias) fails.push("Set the HTF bias from your MTA");
    grade.missingRequired.forEach((n) => fails.push(`Required component missing: ${n}`));
    for (const r of current.rules.filter((r) => r.severity === "Critical")) {
      const c = d.trade.ruleChecks.find((x) => x.ruleId === r.id);
      const autoDecided = c?.auto && r.checkMethod !== "Manual";
      if (autoDecided && c?.result === "broken") fails.push(`Rule ${r.number}: ${c.reason ?? r.text}`);
      if (!autoDecided && !confirmed.has(r.id)) fails.push(`Rule ${r.number}: confirm “${r.text}”`);
    }
    return { draft, d, grade, fails };
  }, [t, current, time, trades, confirmed, today]);

  if (!t || !current || !result) return null;
  const set = (p: Partial<Trade>) => setT({ ...t, ...p });
  const required = new Set(requiredComponentIds(current, t.entryModelId));
  const relevant = relevantComponentIds(current, t.entryModelId);
  const go = result.fails.length === 0;
  const manualCriticals = current.rules.filter((r) => r.severity === "Critical" && (r.checkMethod === "Manual" || !r.autoCheckKey));
  const todays = trades.filter((x) => x.date === today && x.entryType !== "missed");
  const won = todays.some((x) => x.status === "closed" && Number(x.pnl ?? 0) > 0);
  const limitHit = todays.length >= current.maxTradesPerDay;
  const session = current.sessions.find((x) => x.name === result.draft.session);
  const models = modelsOf(current, t.entryModelId);
  const label = modelLabel(current, t.entryModelId);
  const shown = current.components.filter((c) => relevant.has(c.id) || t.componentIds.includes(c.id));
  const autoChecks = current.rules
    .filter((r) => r.autoCheckKey && r.checkMethod !== "Manual")
    .map((r) => ({ r, c: r.autoCheckKey === "journal_complete" ? undefined : result.d.trade.ruleChecks.find((x) => x.ruleId === r.id) }));

  const total = 2 + required.size + current.rules.filter((r) => r.severity === "Critical").length;
  const passed = Math.max(0, total - result.fails.length);
  const steps = {
    market: !!t.htfBias,
    setup: !!t.entryModelId,
    checklist: !!t.entryModelId && result.grade.missingRequired.length === 0,
    rules: confirmed.size === manualCriticals.length,
  };

  const toggleConfirm = (id: string) => {
    const n = new Set(confirmed);
    if (n.has(id)) n.delete(id); else n.add(id);
    setConfirmed(n);
  };
  const reset = () => {
    localStorage.removeItem(storeKey(today));
    setT({ ...blankTrade(current, t.accountId, settings?.nextSeq ?? 1), slMoved: "no" });
    setTime(nowIstTime());
    setConfirmed(new Set());
  };
  const turnIntoTrade = () => {
    const { draft } = result;
    const plan: Partial<Trade> = {
      direction: draft.direction, entryModelId: draft.entryModelId, htfBias: draft.htfBias, componentIds: draft.componentIds,
      date: draft.date, entryAtUtc: draft.entryAtUtc, session: draft.session,
      ruleChecks: manualCriticals.filter((r) => confirmed.has(r.id) && r.checkMethod === "Manual" && !r.autoCheckKey).map((r) => ({ ruleId: r.id, result: "followed" as const, auto: false })),
      preAnalysis: `Planned via pre-trade check: ${go ? "GO" : "NO-GO"}${label ? ` · ${label}` : ""}${go ? "" : ` (${result.fails.join("; ")})`}`,
    };
    sessionStorage.setItem(PLAN_KEY, JSON.stringify(plan));
    router.push("/trades/new?plan=1");
  };

  const day = won
    ? { tone: "profit", title: "Win booked. Done for today.", sub: "Rule 1: no more trades after the first win. Plan tomorrow's trade instead." }
    : limitHit
      ? { tone: "warn", title: "Max trades taken. Done for today.", sub: `Rule 1: max ${current.maxTradesPerDay} trades a day.` }
      : session?.allowed
        ? { tone: "accent", title: `${session.name} is open`, sub: `Window ${session.startIst} – ${session.endIst} IST. Wait for the setup, don't chase it.` }
        : { tone: "muted", title: session ? `${session.name}: no trading` : "Outside every trading window", sub: "Plan now, enter only inside an allowed session." };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="mr-auto min-w-0">
          <div className="label">Pre-trade check · {today}</div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Daily Plan</h1>
          <div className="mt-2 flex items-center gap-2 text-sm text-muted">
            <i className="h-2 w-2 rounded-full bg-accent" /> Checked against {current.strategyName} v{current.version}
          </div>
        </div>
        <Button onClick={reset}><RotateCcw />Reset plan</Button>
        <Button variant="primary" onClick={turnIntoTrade}><ArrowRight />Turn plan into trade</Button>
      </div>

      {/* Today */}
      <section className="surface overflow-hidden">
        <div className="grid [&>*]:min-w-0 sm:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className={clsx("flex items-start gap-3 p-5", day.tone === "profit" && "bg-profit/10", day.tone === "warn" && "bg-warn/10", day.tone === "accent" && "bg-accent/10")}>
            <span className={clsx("grid h-11 w-11 shrink-0 place-items-center rounded-xl border [&>svg]:h-5 [&>svg]:w-5",
              day.tone === "profit" ? "border-profit/30 text-profit" : day.tone === "warn" ? "border-warn/30 text-warn" : day.tone === "accent" ? "border-accent/30 text-accent" : "border-line text-muted")}>
              {won ? <Trophy /> : <Clock />}
            </span>
            <div className="min-w-0">
              <div className="text-[15px] font-semibold">{day.title}</div>
              <div className="mt-0.5 text-xs text-muted">{day.sub}</div>
            </div>
          </div>
          <TodayCell label="Session" value={result.draft.session} sub={session ? `${session.allowed ? "Allowed" : "Blocked"} at ${time}` : `at ${time} IST`} tone={session?.allowed ? "accent" : "loss"} />
          <TodayCell label="Trades today" value={`${todays.length}/${current.maxTradesPerDay}`} sub={limitHit ? "Limit reached" : `${current.maxTradesPerDay - todays.length} left`} tone={limitHit || won ? "loss" : "accent"} icon={<CalendarCheck />} />
          <TodayCell label="Checks passed" value={`${passed}/${total}`} sub={go ? "Ready" : `${result.fails.length} to fix`} tone={go ? "accent" : "warn"} icon={<ShieldCheck />} />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* 1 · Market */}
          <Step n={1} done={steps.market} icon={<Compass />} title="Read the market" sub="Daily → 4H → 1H. Find the bias first."
            action={<Link href="/playbook#mtf" className="text-xs font-medium text-accent">Playbook</Link>}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <span className="label mb-1.5 block">HTF bias</span>
                <Segmented<HtfBias> label="HTF bias" value={t.htfBias} onChange={(v) => set({ htfBias: v })} options={[{ value: "bullish", label: "Bullish" }, { value: "bearish", label: "Bearish" }, { value: "range", label: "Range" }]} />
              </div>
              <div>
                <span className="label mb-1.5 block">Direction</span>
                <DirectionToggle value={t.direction} onChange={(v: Direction) => set({ direction: v })} />
              </div>
            </div>
            {t.htfBias && t.htfBias !== "range" && (t.htfBias === "bullish") !== (t.direction === "long") && (
              <p className="mt-3 rounded-xl border border-warn/30 bg-warn/10 px-4 py-2.5 text-sm text-warn">You are planning a {t.direction} against a {t.htfBias} HTF bias. Only take it if the playbook allows a counter-trend entry.</p>
            )}
            <details className="group mt-4 rounded-xl border border-line bg-panel-2">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium">
                Timeframe finder & entry confirmation
                <span className="text-xs text-muted group-open:hidden">Show</span><span className="hidden text-xs text-muted group-open:inline">Hide</span>
              </summary>
              <div className="grid gap-6 border-t border-line p-4 md:grid-cols-2">
                <MtfFinder />
                <div>
                  <span className="label mb-2 block">Entry confirmation</span>
                  <ConfirmationTable />
                </div>
              </div>
            </details>
          </Step>

          {/* 2 · Setup */}
          <Step n={2} done={steps.setup} icon={<Crosshair />} title="Pick the setup" sub="One entry model, or combine several (e.g. QML + M15 A+).">
            <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
              <Field label="Planned entry time (IST)" hint={`Session: ${result.draft.session}`}>
                {(id) => <input id={id} type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />}
              </Field>
              <div className="hidden sm:block" />
            </div>
            <div className="mt-4">
              <ModelPicker version={current} value={t.entryModelId} label="Entry model" required
                onChange={(next) => set({ entryModelId: next, componentIds: componentsForModels(current, t.componentIds, next) })} />
            </div>
            {models.length > 0 && (
              <div className={clsx("mt-4 grid gap-3", models.length > 1 && "md:grid-cols-2")}>
                {models.map((m) => (
                  <div key={m.id} className="rounded-xl border border-line bg-panel-2 px-4 py-3 text-sm">
                    <div className="font-semibold text-accent">{m.name}</div>
                    {m.description && <p className="mt-1 text-ink/80">{m.description}</p>}
                    {m.requiredComponentIds.length > 0 && (
                      <p className="mt-1.5 text-xs text-muted">Needs: {m.requiredComponentIds.map((id) => current.components.find((c) => c.id === id)?.name).filter(Boolean).join(", ")}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Step>

          {/* 3 · Checklist */}
          <Step n={3} done={steps.checklist} icon={<Puzzle />} title="Confluence checklist"
            sub={label ? `Only the items that count for ${label}.` : "Pick an entry model to narrow this to what counts."}
            action={<span className="flex items-center gap-2">{t.entryModelId && result.grade.grade && <GradeChip grade={result.grade.grade} />}<Tag tone={result.grade.missingRequired.length ? "loss" : "accent"}>{t.componentIds.filter((id) => relevant.has(id)).length} present</Tag></span>}>
            <ScoreMeter score={result.grade.score} max={result.grade.maxScore} bonus={result.grade.bonusCount} need={current.grading.bonusForAPlus} />
            <div className="mt-4 flex flex-col gap-5">
              {(["required", "bonus", "optional"] as const).map((type) => {
                const list = shown.filter((c) => (type === "required" ? required.has(c.id) : !required.has(c.id) && c.type === type));
                if (!list.length) return null;
                return (
                  <div key={type}>
                    <div className="label mb-2">{type === "required" ? "Required for this setup" : type === "bonus" ? "Bonus (pushes the grade to A+)" : "Optional confluence"}</div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {list.map((c) => (
                        <ComponentRow key={c.id} c={c} on={t.componentIds.includes(c.id)} req={type === "required"} version={current}
                          onToggle={() => set({ componentIds: t.componentIds.includes(c.id) ? t.componentIds.filter((x) => x !== c.id) : [...t.componentIds, c.id] })} />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Step>

          {/* 4 · Rules */}
          <Step n={4} done={steps.rules} icon={<ShieldCheck />} title="Critical rules to confirm" sub="Say each one to yourself before you click."
            action={<Tag tone={steps.rules ? "accent" : "warn"}>{confirmed.size}/{manualCriticals.length}</Tag>}>
            <div className="flex flex-col gap-2.5">
              {manualCriticals.map((r) => {
                const on = confirmed.has(r.id);
                return (
                  <label key={r.id} className={clsx("flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border px-4 text-[15px] transition", on ? "border-accent/50 bg-accent/10" : "border-line bg-panel-2 hover:border-faint")}>
                    <input type="checkbox" className="h-5 w-5 rounded-md accent-[var(--accent)]" checked={on} onChange={() => toggleConfirm(r.id)} />
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent/15 text-xs font-bold text-accent">{r.number}</span>
                    <span className="flex-1">{r.text}</span>
                  </label>
                );
              })}
              {manualCriticals.length === 0 && <p className="text-sm text-muted">No critical rules need a manual check.</p>}
              {manualCriticals.length > 1 && !steps.rules && (
                <button type="button" className="self-start text-xs font-medium text-accent" onClick={() => setConfirmed(new Set(manualCriticals.map((r) => r.id)))}>I confirm all of them</button>
              )}
            </div>
          </Step>
        </div>

        <aside className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-[112px] xl:self-start">
          <section role="status" className={clsx("surface overflow-hidden", go ? "!border-accent/40" : "!border-loss/40")}>
            <div className={clsx("flex items-center gap-5 px-6 py-6", go ? "bg-accent/10" : "bg-loss/10")}>
              <Ring value={passed} total={total} go={go} />
              <div className="min-w-0">
                <div className={clsx("text-4xl font-black tracking-[0.2em]", go ? "text-accent" : "text-loss")}>{go ? "GO" : "NO-GO"}</div>
                <p className="mt-1 text-sm text-muted">{go ? "Every Critical rule and Required item is met." : `${result.fails.length} thing${result.fails.length === 1 ? "" : "s"} to fix before you enter`}</p>
              </div>
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-line px-6 py-4 text-sm">
              <dt className="text-muted">Setup</dt><dd className="truncate text-right font-semibold" data-testid="plan-setup">{label ?? "—"}</dd>
              <dt className="text-muted">Trade</dt><dd className="text-right">{t.direction === "long" ? "Long" : "Short"} · {t.instrument}</dd>
              <dt className="text-muted">Bias</dt><dd className="text-right capitalize">{t.htfBias ?? "—"}</dd>
              <dt className="text-muted">Entry</dt><dd className="text-right">{time} IST · {result.draft.session}</dd>
              <dt className="text-muted">Grade</dt><dd className="text-right">{t.entryModelId && result.grade.grade ? result.grade.grade : "—"}</dd>
            </dl>
            {!go && (
              <ul className="flex flex-col gap-2 border-t border-line px-6 py-4">
                {result.fails.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm"><CircleX className="mt-0.5 h-4 w-4 shrink-0 text-loss" /><span>{f}</span></li>
                ))}
              </ul>
            )}
            <div className="border-t border-line p-5">
              <Button variant="primary" className="w-full" onClick={turnIntoTrade}><ArrowRight />Turn plan into trade</Button>
              <p className="mt-2 text-center text-[11px] text-faint">The plan is kept for today, even if you leave this page.</p>
            </div>
          </section>

          <section className="surface p-5">
            <SectionLabel icon={<Zap />}>Auto checks</SectionLabel>
            <div className="mt-3 flex flex-col">
              {autoChecks.map(({ r, c }) => (
                <div key={r.id} className="flex items-start gap-2.5 border-b border-line py-2.5 text-sm last:border-0">
                  {c?.result === "broken" ? <CircleX className="mt-0.5 h-4 w-4 shrink-0 text-loss" /> : c?.result === "followed" ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> : <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-faint" />}
                  <span className="min-w-0 flex-1"><strong className="mr-1 text-muted">{r.number}.</strong>{r.text}{!c && <span className="block text-xs text-faint">Checked after the trade</span>}</span>
                  <Tag tone={r.severity === "Critical" ? "loss" : r.severity === "Major" ? "warn" : "muted"}>{r.severity}</Tag>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">Checked from the planned time and today&apos;s trades.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Step({ n, done, icon, title, sub, action, children }: { n: number; done: boolean; icon: ReactNode; title: string; sub?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="surface p-5 sm:p-6" aria-labelledby={`step-${n}`}>
      <div className="mb-4 flex items-start gap-3">
        <span className={clsx("grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 text-sm font-bold", done ? "border-accent bg-accent text-accent-ink" : "border-line text-muted")}>
          {done ? <Check className="h-4 w-4" /> : n}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`step-${n}`} className="flex items-center gap-2 text-[17px] font-semibold"><span className="text-muted [&>svg]:h-4 [&>svg]:w-4">{icon}</span>{title}</h2>
          {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}

function TodayCell({ label, value, sub, tone, icon }: { label: string; value: ReactNode; sub: string; tone: "accent" | "loss" | "warn"; icon?: ReactNode }) {
  return (
    <div className="border-t border-line p-5 sm:border-l sm:border-t-0">
      <div className="label flex items-center gap-1.5 [&>svg]:h-3.5 [&>svg]:w-3.5">{icon}{label}</div>
      <div className={clsx("mt-1 truncate text-xl font-bold tabular-nums", tone === "accent" && "text-ink", tone === "loss" && "text-loss", tone === "warn" && "text-warn")}>{value}</div>
      <div className="mt-0.5 text-xs text-muted">{sub}</div>
    </div>
  );
}

function ComponentRow({ c, on, req, version, onToggle }: { c: Component; on: boolean; req: boolean; version: StrategyVersion; onToggle: () => void }) {
  const users = version.entryModels.filter((m) => m.requiredComponentIds.includes(c.id)).map((m) => m.name);
  return (
    <label className={clsx("flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border px-4 py-2 text-[15px] transition", on ? "border-accent/50 bg-accent/10" : req ? "border-loss/40 bg-panel-2" : "border-line bg-panel-2 hover:border-faint")}>
      <input type="checkbox" className="h-5 w-5 shrink-0 rounded-md accent-[var(--accent)]" checked={on} onChange={onToggle} />
      <span className="min-w-0 flex-1">
        <span className="block">{c.name}</span>
        {users.length > 0 && <span className="block text-[11px] text-faint">{users.join(", ")}</span>}
      </span>
      <span className="shrink-0 text-xs tabular-nums text-muted">w{c.weight}</span>
    </label>
  );
}

function ScoreMeter({ score, max, bonus, need }: { score: number; max: number; bonus: number; need: number }) {
  const pct = max ? Math.round((score / max) * 100) : 0;
  return (
    <div className="rounded-xl border border-line bg-panel-2 px-4 py-3">
      <div className="flex items-center justify-between text-xs text-muted">
        <span>Confluence score <strong className="text-ink tabular-nums">{score}/{max}</strong></span>
        <span>Bonus {bonus}/{need} for A+</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-panel-3">
        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Ring({ value, total, go }: { value: number; total: number; go: boolean }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const pct = total ? value / total : 0;
  return (
    <div className="relative h-20 w-20 shrink-0">
      <svg viewBox="0 0 80 80" className="h-20 w-20 -rotate-90" aria-hidden>
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="7" className="stroke-line" />
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className={clsx("transition-all", go ? "stroke-accent" : "stroke-loss")} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <span className="text-lg font-bold tabular-nums leading-none">{value}<span className="text-xs text-muted">/{total}</span></span>
      </div>
    </div>
  );
}
