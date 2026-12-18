"use client";

import clsx from "clsx";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ConfirmationTable, MtfFinder } from "@/components/playbook-tools";
import { useApp } from "@/lib/store";
import { blankTrade, PLAN_KEY } from "@/lib/factory";
import { deriveTrade } from "@/lib/derive";
import { gradeSetup, relevantComponentIds, requiredComponentIds } from "@/lib/grading";
import { deriveSession, istToUtcIso, nowIstTime, todayIst } from "@/lib/time";
import { ArrowRight, Award, CalendarCheck, CircleCheck, CircleDashed, CircleX, Clock, Compass, Crosshair, Puzzle, ShieldCheck, Zap } from "lucide-react";
import { Button, DirectionToggle, Field, SectionLabel, Segmented, Stat, Tag } from "@/components/ui";
import type { Direction, HtfBias, Trade } from "@/lib/types";

/** Pre-trade check: steps B and D before entry, giving GO or NO-GO. */
export default function PlanPage() {
  const { current, account, settings, trades } = useApp();
  const router = useRouter();
  const [time, setTime] = useState(nowIstTime());
  const [t, setT] = useState<Trade | undefined>(() => (current && account && settings ? { ...blankTrade(current, account.id, settings.nextSeq), slMoved: "no" } : undefined));
  const [confirmed, setConfirmed] = useState<Set<string>>(new Set());

  const result = useMemo(() => {
    if (!t || !current) return undefined;
    const date = todayIst();
    const draft = { ...t, date, entryAtUtc: istToUtcIso(date, time), session: deriveSession(time, current.sessions) };
    const d = deriveTrade(draft, current, trades, { before: false, after: false });
    const grade = gradeSetup(current, draft.componentIds, draft.entryModelId);
    const fails: string[] = [];
    if (!draft.entryModelId) fails.push("Choose an entry model");
    grade.missingRequired.forEach((n) => fails.push(`Required component missing: ${n}`));
    for (const r of current.rules.filter((r) => r.severity === "Critical")) {
      const c = d.trade.ruleChecks.find((x) => x.ruleId === r.id);
      const autoDecided = c?.auto && r.checkMethod !== "Manual";
      if (autoDecided && c?.result === "broken") fails.push(`Rule ${r.number}: ${c.reason ?? r.text}`);
      if (!autoDecided && !confirmed.has(r.id)) fails.push(`Rule ${r.number}: confirm “${r.text}”`);
    }
    return { draft, d, grade, fails };
  }, [t, current, time, trades, confirmed]);

  if (!t || !current || !result) return null;
  const set = (p: Partial<Trade>) => setT({ ...t, ...p });
  const required = new Set(requiredComponentIds(current, t.entryModelId));
  const relevant = relevantComponentIds(current, t.entryModelId);
  const go = result.fails.length === 0;
  const manualCriticals = current.rules.filter((r) => r.severity === "Critical" && (r.checkMethod === "Manual" || !r.autoCheckKey));
  const today = todayIst();
  const todays = trades.filter((x) => x.date === today && x.entryType !== "missed");
  const session = current.sessions.find((x) => x.name === result.draft.session);
  const model = current.entryModels.find((m) => m.id === t.entryModelId);
  const autoChecks = current.rules
    .filter((r) => r.autoCheckKey && r.checkMethod !== "Manual")
    .map((r) => ({ r, c: r.autoCheckKey === "journal_complete" ? undefined : result.d.trade.ruleChecks.find((x) => x.ruleId === r.id) }));
  const turnIntoTrade = () => {
    const { draft } = result;
    const plan: Partial<Trade> = {
      direction: draft.direction, entryModelId: draft.entryModelId, htfBias: draft.htfBias, componentIds: draft.componentIds,
      date: draft.date, entryAtUtc: draft.entryAtUtc, session: draft.session,
      ruleChecks: manualCriticals.filter((r) => confirmed.has(r.id) && r.checkMethod === "Manual" && !r.autoCheckKey).map((r) => ({ ruleId: r.id, result: "followed" as const, auto: false })),
      preAnalysis: `Planned via pre-trade check: ${go ? "GO" : "NO-GO"}${go ? "" : ` (${result.fails.join("; ")})`}`,
    };
    sessionStorage.setItem(PLAN_KEY, JSON.stringify(plan));
    router.push("/trades/new?plan=1");
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <h1 className="text-3xl font-bold tracking-tight">Daily Plan</h1>
          <div className="mt-3 flex items-center gap-2 text-[15px] text-muted">
            <i className="h-2 w-2 rounded-full bg-accent" /> Pre-trade check against {current.strategyName} v{current.version}
          </div>
        </div>
        <Button variant="primary" onClick={turnIntoTrade}><ArrowRight />Turn plan into trade</Button>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="Session" value={result.draft.session} icon={<Clock />} iconTone={session ? (session.allowed ? "accent" : "loss") : "gold"}
          sub={session ? `${session.startIst} – ${session.endIst} IST · ${session.allowed ? "allowed" : "blocked"}` : "outside every window"} />
        <Stat label="Trades today" value={`${todays.length}/${current.maxTradesPerDay}`} icon={<CalendarCheck />} iconTone={todays.length >= current.maxTradesPerDay ? "loss" : "accent"} sub={todays.length >= current.maxTradesPerDay ? "daily limit reached" : `${current.maxTradesPerDay - todays.length} left`} />
        <Stat label="Setup grade" value={result.grade.grade ?? "—"} icon={<Award />} iconTone="accent" sub={`${t.componentIds.length}/${current.components.length} components`} />
        <Stat label="Rules confirmed" value={`${confirmed.size}/${manualCriticals.length}`} icon={<ShieldCheck />} iconTone={confirmed.size === manualCriticals.length ? "accent" : "gold"} sub="critical, manual" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className="surface p-5 sm:p-6">
            <SectionLabel icon={<Compass />} action={<Link href="/playbook#mtf" className="text-xs font-medium text-accent">Playbook</Link>}>Multi-timeframe check</SectionLabel>
            <div className="mt-4 grid gap-6 md:grid-cols-2">
              <MtfFinder />
              <div>
                <span className="label mb-2 block">Entry confirmation</span>
                <ConfirmationTable />
              </div>
            </div>
          </section>

          <section className="surface p-5 sm:p-6">
            <SectionLabel icon={<Crosshair />}>Setup</SectionLabel>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Planned entry time (IST)">
                {(id) => <input id={id} type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />}
              </Field>
              <div>
                <span className="label mb-1.5 block">Direction</span>
                <DirectionToggle value={t.direction} onChange={(v: Direction) => set({ direction: v })} />
              </div>
              <Field label="Entry model">
                {(id) => (
                  <select id={id} className="field" value={t.entryModelId ?? ""} onChange={(e) => {
                    const keep = relevantComponentIds(current, e.target.value || undefined);
                    set({ entryModelId: e.target.value || undefined, componentIds: t.componentIds.filter((id) => keep.has(id)) });
                  }}>
                    <option value="">Choose…</option>
                    {current.entryModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                )}
              </Field>
              <div>
                <span className="label mb-1.5 block">HTF bias</span>
                <Segmented<HtfBias> label="HTF bias" value={t.htfBias} onChange={(v) => set({ htfBias: v })} options={[{ value: "bullish", label: "Bullish" }, { value: "bearish", label: "Bearish" }, { value: "range", label: "Range" }]} />
              </div>
            </div>
            {model && <p className="mt-4 rounded-xl bg-panel-2 px-4 py-3 text-sm text-ink/85"><strong className="text-accent">{model.name}:</strong> {model.description}</p>}
          </section>

          <section className="surface p-5 sm:p-6">
            <SectionLabel icon={<Puzzle />} action={<Tag tone={result.grade.missingRequired.length ? "loss" : "accent"}>{t.componentIds.length} present</Tag>}>Components present</SectionLabel>
            <p className="-mt-1 mb-4 text-xs text-muted"><span className="text-loss">●</span> Required for this setup</p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {current.components.filter((c) => relevant.has(c.id) || t.componentIds.includes(c.id)).map((c) => {
                const on = t.componentIds.includes(c.id);
                const req = required.has(c.id);
                return (
                  <label key={c.id} className={clsx("flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border px-4 text-[15px] transition", on ? "border-accent/50 bg-accent/10" : req ? "border-loss/40 bg-panel-2" : "border-line bg-panel-2 hover:border-faint")}>
                    <input type="checkbox" className="h-5 w-5 rounded-md accent-[var(--accent)]" checked={on} onChange={() => set({ componentIds: on ? t.componentIds.filter((x) => x !== c.id) : [...t.componentIds, c.id] })} />
                    <span className="flex-1">{req && <span className="mr-1.5 text-loss">●</span>}{c.name}</span>
                    <Tag tone={c.type === "required" ? "accent" : c.type === "bonus" ? "purple" : "teal"} className="uppercase">{c.type}</Tag>
                  </label>
                );
              })}
            </div>
          </section>

          <section className="surface p-5 sm:p-6">
            <SectionLabel icon={<ShieldCheck />} action={<Tag tone={confirmed.size === manualCriticals.length ? "accent" : "warn"}>{confirmed.size}/{manualCriticals.length}</Tag>}>Critical rules to confirm</SectionLabel>
            <div className="mt-4 flex flex-col gap-2.5">
              {manualCriticals.map((r) => {
                const on = confirmed.has(r.id);
                return (
                  <label key={r.id} className={clsx("flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border px-4 text-[15px] transition", on ? "border-accent/50 bg-accent/10" : "border-line bg-panel-2 hover:border-faint")}>
                    <input type="checkbox" className="h-5 w-5 rounded-md accent-[var(--accent)]" checked={on} onChange={() => {
                      const n = new Set(confirmed);
                      if (n.has(r.id)) n.delete(r.id); else n.add(r.id);
                      setConfirmed(n);
                    }} />
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent/15 text-xs font-bold text-accent">{r.number}</span>
                    <span className="flex-1">{r.text}</span>
                  </label>
                );
              })}
              {manualCriticals.length === 0 && <p className="text-sm text-muted">No critical rules need a manual check.</p>}
            </div>
          </section>
        </div>

        <aside className="flex flex-col gap-6 xl:sticky xl:top-[112px] xl:self-start">
          <section role="status" className={clsx("surface overflow-hidden", go ? "!border-accent/40" : "!border-loss/40")}>
            <div className={clsx("flex flex-col items-center gap-3 px-6 py-8 text-center", go ? "bg-accent/10" : "bg-loss/10")}>
              <span className={clsx("grid h-24 w-24 place-items-center rounded-full border-[3px]", go ? "border-accent text-accent" : "border-loss text-loss")}>
                {go ? <CircleCheck className="h-11 w-11" /> : <CircleX className="h-11 w-11" />}
              </span>
              <div className={clsx("text-4xl font-black tracking-[0.2em]", go ? "text-accent" : "text-loss")}>{go ? "GO" : "NO-GO"}</div>
              <p className="text-sm text-muted">{go ? "Every Critical rule and every Required component is satisfied." : `${result.fails.length} thing${result.fails.length === 1 ? "" : "s"} to fix before you enter`}</p>
            </div>
            {!go && (
              <ul className="flex flex-col gap-2 p-5">
                {result.fails.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm"><CircleX className="mt-0.5 h-4 w-4 shrink-0 text-loss" /><span>{f}</span></li>
                ))}
              </ul>
            )}
            <div className="border-t border-line p-5">
              <Button variant="primary" className="w-full" onClick={turnIntoTrade}><ArrowRight />Turn plan into trade</Button>
            </div>
          </section>

          <section className="surface p-5">
            <SectionLabel icon={<Zap />}>Auto checks</SectionLabel>
            <div className="mt-3 flex flex-col">
              {autoChecks.map(({ r, c }) => (
                <div key={r.id} className="flex items-start gap-2.5 border-b border-line py-2.5 text-sm last:border-0">
                  {c?.result === "broken" ? <CircleX className="mt-0.5 h-4 w-4 shrink-0 text-loss" /> : c?.result === "followed" ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> : <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-faint" />}
                  <span className="flex-1"><strong className="mr-1 text-muted">{r.number}.</strong>{r.text}{!c && <span className="block text-xs text-faint">Checked after the trade</span>}</span>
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
