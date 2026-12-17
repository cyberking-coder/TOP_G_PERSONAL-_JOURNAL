"use client";

import clsx from "clsx";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/lib/store";
import { blankTrade, PLAN_KEY } from "@/lib/factory";
import { deriveTrade } from "@/lib/derive";
import { gradeSetup, requiredComponentIds } from "@/lib/grading";
import { deriveSession, istToUtcIso, nowIstTime, todayIst } from "@/lib/time";
import { Button, Card, Field, GradeChip, Segmented } from "@/components/ui";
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
  const go = result.fails.length === 0;
  const manualCriticals = current.rules.filter((r) => r.severity === "Critical" && (r.checkMethod === "Manual" || !r.autoCheckKey));

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <h1 className="text-3xl font-bold tracking-tight">Plan a trade</h1>
      <div className={clsx("rounded-xl border-2 p-4 text-center", go ? "border-profit bg-profit/10" : "border-loss bg-loss/10")} role="status">
        <div className={clsx("text-4xl font-black tracking-widest", go ? "text-profit" : "text-loss")}>{go ? "GO" : "NO-GO"}</div>
        {!go && (
          <ul className="mt-2 space-y-0.5 text-left text-sm text-loss">
            {result.fails.map((f) => <li key={f}>• {f}</li>)}
          </ul>
        )}
        {go && <p className="mt-1 text-sm text-muted">Every Critical rule and every Required component is satisfied.</p>}
      </div>

      <Card title="Setup">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Planned entry time (IST)" hint={`Session: ${result.draft.session}`}>
            {(id) => <input id={id} type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />}
          </Field>
          <div>
            <span className="mb-1 block text-xs font-medium text-muted">Direction</span>
            <Segmented<Direction> label="Direction" value={t.direction} onChange={(v) => set({ direction: v })} options={[{ value: "long", label: "Long" }, { value: "short", label: "Short" }]} />
          </div>
          <Field label="Entry model">
            {(id) => (
              <select id={id} className="field" value={t.entryModelId ?? ""} onChange={(e) => set({ entryModelId: e.target.value || undefined })}>
                <option value="">Choose…</option>
                {current.entryModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            )}
          </Field>
          <div>
            <span className="mb-1 block text-xs font-medium text-muted">HTF bias</span>
            <Segmented<HtfBias> label="HTF bias" value={t.htfBias} onChange={(v) => set({ htfBias: v })} options={[{ value: "bullish", label: "Bullish" }, { value: "bearish", label: "Bearish" }, { value: "range", label: "Range" }]} />
          </div>
        </div>
        <fieldset className="mt-4">
          <legend className="mb-1.5 text-xs font-medium text-muted">Components present</legend>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {current.components.map((c) => {
              const on = t.componentIds.includes(c.id);
              return (
                <label key={c.id} className={clsx("flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm", on ? "border-accent bg-accent/10" : required.has(c.id) ? "border-loss/40" : "border-line")}>
                  <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={on} onChange={() => set({ componentIds: on ? t.componentIds.filter((x) => x !== c.id) : [...t.componentIds, c.id] })} />
                  <span className="flex-1">{required.has(c.id) && <span className="mr-1 text-loss">●</span>}{c.name}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="mt-3 flex items-center gap-2 text-sm"><span className="text-muted">Grade</span><GradeChip grade={result.grade.grade} /></div>
      </Card>

      <Card title="Critical rules to confirm">
        <div className="flex flex-col gap-1.5">
          {manualCriticals.map((r) => (
            <label key={r.id} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-line bg-panel-2 px-3 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={confirmed.has(r.id)} onChange={() => {
                const n = new Set(confirmed);
                n.has(r.id) ? n.delete(r.id) : n.add(r.id);
                setConfirmed(n);
              }} />
              <span className="font-bold text-accent">{r.number}</span> {r.text}
            </label>
          ))}
          <p className="text-xs text-muted">Auto rules (trade count, windows, sessions, setup validity) are checked from the planned time and today&apos;s trades.</p>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button
          variant="primary"
          onClick={() => {
            const { draft } = result;
            const plan: Partial<Trade> = {
              direction: draft.direction, entryModelId: draft.entryModelId, htfBias: draft.htfBias, componentIds: draft.componentIds,
              date: draft.date, entryAtUtc: draft.entryAtUtc, session: draft.session,
              ruleChecks: manualCriticals.filter((r) => confirmed.has(r.id) && r.checkMethod === "Manual" && !r.autoCheckKey).map((r) => ({ ruleId: r.id, result: "followed" as const, auto: false })),
              preAnalysis: `Planned via pre-trade check: ${go ? "GO" : "NO-GO"}${go ? "" : ` (${result.fails.join("; ")})`}`,
            };
            sessionStorage.setItem(PLAN_KEY, JSON.stringify(plan));
            router.push("/trades/new?plan=1");
          }}
        >
          Turn plan into trade
        </Button>
      </div>
    </div>
  );
}
