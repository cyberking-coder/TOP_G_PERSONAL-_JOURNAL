"use client";

import clsx from "clsx";
import { useMemo, useState, type ReactNode } from "react";
import type { Direction, EntryType, ExitReason, Grade, HtfBias, Rule, RuleResult, StrategyVersion, Trade } from "@/lib/types";
import { useApp } from "@/lib/store";
import * as db from "@/lib/db";
import { deriveTrade, withRiskPct } from "@/lib/derive";
import { gradeSetup, requiredComponentIds } from "@/lib/grading";
import { dayOfWeek, deriveSession, durationMinutes, exitIsoFrom, formatDuration, istToUtcIso, utcIsoToIst, OFF_SESSION } from "@/lib/time";
import { fmtMoney, fmtR } from "@/lib/calc";
import { EMOTION_TAGS, MISTAKE_TAGS } from "@/lib/seed";
import { tradeCode } from "@/lib/factory";
import { Button, Card, Chips, ComplianceBadge, Field, GradeChip, Modal, ProgressBar, Segmented } from "./ui";
import { ScreenshotManager, type DraftShot } from "./Screenshots";
import { ReferencePanel } from "./ReferencePanel";

const TIMEFRAMES = ["M1", "M3", "M5", "M15", "M30", "H1", "H4", "D1"];
const EXIT_REASONS: { value: ExitReason; label: string }[] = [
  { value: "tp", label: "TP hit" },
  { value: "sl", label: "SL hit" },
  { value: "be", label: "Breakeven" },
  { value: "manual", label: "Manual close" },
  { value: "partial", label: "Partial then SL/TP" },
];

function Num({ id, value, onChange, placeholder }: { id: string; value?: string; onChange: (v: string | undefined) => void; placeholder?: string }) {
  return (
    <input
      id={id}
      className="field tabular-nums"
      inputMode="decimal"
      placeholder={placeholder}
      value={value ?? ""}
      onChange={(e) => {
        const v = e.target.value.replace(",", ".");
        if (v === "" || /^-?\d*\.?\d*$/.test(v)) onChange(v === "" ? undefined : v);
      }}
    />
  );
}

function Section({ id, letter, title, children, aside }: { id: string; letter: string; title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <Card className="scroll-mt-28" title={<span id={id}><span className="mr-2 text-accent">{letter}.</span>{title}</span>} action={aside}>
      {children}
    </Card>
  );
}

function RuleRow({ rule, check, onSet, onReason, onReset }: {
  rule: Rule;
  check?: { result: RuleResult; auto: boolean; reason?: string };
  onSet: (r: RuleResult) => void;
  onReason: (s: string) => void;
  onReset?: () => void;
}) {
  const needsReason = check?.result === "broken" && !check.auto && !check.reason?.trim();
  return (
    <li className={clsx("rounded-lg border p-2.5", check?.result === "broken" ? "border-loss/40 bg-loss/5" : "border-line bg-panel-2")}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex-1 text-sm">
          <span className="mr-1.5 font-bold text-accent">{rule.number}</span>
          {rule.text}
          <div className="mt-0.5 flex flex-wrap gap-1.5 text-[10px] uppercase text-muted">
            <span className={rule.severity === "Critical" ? "text-loss" : rule.severity === "Major" ? "text-warn" : ""}>{rule.severity}</span>
            <span>· {rule.category}</span>
            <span>· {rule.checkMethod}</span>
            {check?.auto && <span className="rounded bg-accent/15 px-1 text-accent">auto</span>}
            {check && !check.auto && onReset && (
              <button type="button" className="normal-case underline" onClick={onReset}>
                reset to auto
              </button>
            )}
          </div>
        </div>
        <div className="sm:w-64">
          <Segmented
            label={`Rule ${rule.number}`}
            value={check?.result}
            onChange={onSet}
            options={[
              { value: "followed", label: "Followed" },
              { value: "broken", label: "Broken" },
              { value: "na", label: "N/A" },
            ]}
          />
        </div>
      </div>
      {check?.result === "broken" && (
        check.auto ? (
          <p className="mt-1.5 text-xs text-loss">{check.reason}</p>
        ) : (
          <input
            aria-label={`Reason rule ${rule.number} was broken`}
            className={clsx("field mt-2 !min-h-8 !py-1 text-xs", needsReason && "!border-loss")}
            placeholder="One-line reason (required)"
            value={check.reason ?? ""}
            onChange={(e) => onReason(e.target.value)}
          />
        )
      )}
    </li>
  );
}

export interface TradeFormProps {
  initial: Trade;
  initialShots: DraftShot[];
  isNew: boolean;
  onSaved: (id: string) => void;
  onCancel: () => void;
}

export function TradeForm({ initial, initialShots, isNew, onSaved, onCancel }: TradeFormProps) {
  const { versions, trades, account, settings, updateSettings, refresh } = useApp();
  const version = versions.get(initial.versionId) as StrategyVersion;
  const [t, setT] = useState<Trade>(initial);
  const ist = utcIsoToIst(initial.entryAtUtc);
  const [entryTime, setEntryTime] = useState(ist.time);
  const [exitTime, setExitTime] = useState(initial.exitAtUtc ? utcIsoToIst(initial.exitAtUtc).time : "");
  const [shots, setShots] = useState<DraftShot[]>(initialShots);
  const [showRef, setShowRef] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const set = (patch: Partial<Trade>) => setT((p) => ({ ...p, ...patch }));

  const applyTimes = (date: string, entry: string, exit: string, overridden = t.sessionOverridden) => {
    const patch: Partial<Trade> = { date };
    if (date && /^\d{2}:\d{2}$/.test(entry)) {
      patch.entryAtUtc = istToUtcIso(date, entry);
      if (!overridden) patch.session = deriveSession(entry, version.sessions);
      patch.exitAtUtc = /^\d{2}:\d{2}$/.test(exit) ? exitIsoFrom(date, entry, exit) : undefined;
    }
    set(patch);
  };

  const presence = { before: shots.some((s) => s.slot === "before"), after: shots.some((s) => s.slot === "after") };
  const others = useMemo(() => trades.filter((x) => x.id !== t.id), [trades, t.id]);
  const d = useMemo(() => deriveTrade(t, version, others, presence), [t, version, others, presence.before, presence.after]); // eslint-disable-line
  const grade = gradeSetup(version, t.componentIds, t.entryModelId);
  const required = new Set(requiredComponentIds(version, t.entryModelId));
  const missed = t.entryType === "missed";
  const closed = !missed && t.status === "closed";
  const autoSession = deriveSession(entryTime, version.sessions);
  const checks = new Map(d.trade.ruleChecks.map((c) => [c.ruleId, c]));

  const setRule = (ruleId: string, result: RuleResult) =>
    set({ ruleChecks: [...d.trade.ruleChecks.filter((c) => c.ruleId !== ruleId), { ruleId, result, auto: false, reason: checks.get(ruleId)?.auto ? undefined : checks.get(ruleId)?.reason }] });
  const setReason = (ruleId: string, reason: string) =>
    set({ ruleChecks: d.trade.ruleChecks.map((c) => (c.ruleId === ruleId ? { ...c, reason } : c)) });
  const resetRule = (ruleId: string) => set({ ruleChecks: t.ruleChecks.filter((c) => c.ruleId !== ruleId) });

  const save = async () => {
    setError(undefined);
    if (!t.date || !/^\d{2}:\d{2}$/.test(entryTime)) return setError("Date and entry time are required.");
    if (d.trade.ruleChecks.some((c) => c.result === "broken" && !c.auto && !c.reason?.trim()))
      return setError("Add a one-line reason for each rule you marked Broken.");
    setSaving(true);
    try {
      const fresh = (await db.listTrades()).filter((x) => x.id !== t.id);
      let seq = t.seq;
      if (isNew) {
        seq = settings!.nextSeq;
        await updateSettings({ nextSeq: seq + 1 });
      }
      const { trade } = deriveTrade({ ...t, seq }, version, fresh, presence);
      trade.riskPct = withRiskPct(trade, account?.startingBalance ?? 0);
      trade.updatedAt = new Date().toISOString();
      await db.putTrade(trade);
      await db.replaceScreenshots(trade.id, shots.map((s, i) => ({ ...s, tradeId: trade.id, sort: i })));
      await refresh();
      onSaved(trade.id);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  const riskPct = withRiskPct(d.trade, account?.startingBalance ?? 0);
  const duration = durationMinutes(t.entryAtUtc, t.exitAtUtc);

  return (
    <div className="lg:grid lg:grid-cols-[1fr_320px] lg:gap-4">
      <div className="flex flex-col gap-4">
        {/* Sticky progress header */}
        <div className="sticky top-[53px] z-10 -mx-3 border-b border-line bg-bg/95 px-3 py-2 backdrop-blur md:top-0 sm:-mx-6 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="mr-auto text-lg font-bold">
              {isNew ? "Add trade" : `Edit ${tradeCode(t.seq)}`}
              <span className="ml-2 text-xs font-normal text-muted">{version.strategyName} v{version.version}</span>
            </h1>
            <ComplianceBadge badge={d.trade.badge} pct={d.trade.compliancePct} />
            <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
            <Button type="button" variant="primary" size="sm" onClick={save} disabled={saving}>
              {saving ? "Saving…" : d.trade.completenessPct >= 100 ? "Save trade" : "Save draft"}
            </Button>
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-muted">
            <span className="whitespace-nowrap">Journal {d.trade.completenessPct}% complete</span>
            <ProgressBar pct={d.trade.completenessPct} label="Journal completeness" />
          </div>
          <nav className="mt-1.5 flex gap-3 overflow-x-auto text-xs text-muted" aria-label="Form steps">
            {[["a", "Basics"], ["b", "TOPG"], ["c", missed ? "Setup" : "Execution"], ["d", "Rules"], ["e", "Screenshots"], ["f", "Review"]].map(([id, l]) => (
              <a key={id} href={`#sec-${id}`} className="whitespace-nowrap hover:text-accent">{id.toUpperCase()}. {l}</a>
            ))}
            <button type="button" className="ml-auto whitespace-nowrap text-accent lg:hidden" onClick={() => setShowRef(true)}>TOPG reference</button>
          </nav>
          {error && <p role="alert" className="mt-1.5 text-sm text-loss">{error}</p>}
        </div>

        {d.warnings.length > 0 && (
          <div role="status" className="rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
            <strong className="mb-1 block text-xs uppercase">Rule warnings</strong>
            <ul className="list-inside list-disc space-y-0.5">{d.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            <p className="mt-1 text-[11px] opacity-80">Warnings don&apos;t block saving: a rule-break trade must still be logged.</p>
          </div>
        )}

        <Section id="sec-a" letter="A" title="Basics" aside={<span className="text-xs text-muted">{tradeCode(isNew ? settings?.nextSeq ?? 0 : t.seq)}</span>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <span className="mb-1 block text-xs font-medium text-muted">Entry type <span className="text-loss">*</span></span>
              <Segmented<EntryType>
                label="Entry type"
                value={t.entryType}
                onChange={(v) => set({ entryType: v, status: v === "missed" ? "closed" : t.status })}
                options={[{ value: "executed", label: "Executed" }, { value: "missed", label: "Missed setup" }, { value: "rule-break", label: "Rule-break" }]}
              />
            </div>
            <Field label="Account" required>
              {(id) => (
                <select id={id} className="field" value={t.accountId} onChange={(e) => set({ accountId: e.target.value })}>
                  {account && <option value={account.id}>{account.name}</option>}
                </select>
              )}
            </Field>
            <Field label="Date (IST)" required hint={t.date ? dayOfWeek(t.date) : undefined}>
              {(id) => <input id={id} type="date" className="field" value={t.date} onChange={(e) => applyTimes(e.target.value, entryTime, exitTime)} required />}
            </Field>
            <Field label="Entry time (IST)" required>
              {(id) => <input id={id} type="time" className="field" value={entryTime} onChange={(e) => { setEntryTime(e.target.value); applyTimes(t.date, e.target.value, exitTime); }} required />}
            </Field>
            {!missed && (
              <Field label="Exit time (IST)" required={closed} hint={duration !== undefined ? `Duration ${formatDuration(duration)}` : undefined}>
                {(id) => <input id={id} type="time" className="field" value={exitTime} onChange={(e) => { setExitTime(e.target.value); applyTimes(t.date, entryTime, e.target.value); }} />}
              </Field>
            )}
            <Field
              label="Session"
              hint={t.sessionOverridden ? <span className="text-warn">Overridden (auto: {autoSession}) · <button type="button" className="underline" onClick={() => set({ sessionOverridden: false, session: autoSession })}>use auto</button></span> : "Auto from entry time and blueprint windows"}
            >
              {(id) => (
                <select id={id} className={clsx("field", t.sessionOverridden && "!border-warn")} value={t.session} onChange={(e) => set({ session: e.target.value, sessionOverridden: e.target.value !== autoSession })}>
                  {[...version.sessions.map((s) => s.name), OFF_SESSION].map((s) => <option key={s}>{s}</option>)}
                </select>
              )}
            </Field>
            <Field label="Instrument" required>
              {(id) => (
                <select id={id} className="field" value={t.instrument} onChange={(e) => set({ instrument: e.target.value })}>
                  {version.instruments.map((i) => <option key={i}>{i}</option>)}
                </select>
              )}
            </Field>
            <div>
              <span className="mb-1 block text-xs font-medium text-muted">Direction <span className="text-loss">*</span></span>
              <Segmented<Direction> label="Direction" value={t.direction} onChange={(v) => set({ direction: v })} options={[{ value: "long", label: "Long" }, { value: "short", label: "Short" }]} />
            </div>
            {!missed && (
              <div>
                <span className="mb-1 block text-xs font-medium text-muted">Status <span className="text-loss">*</span></span>
                <Segmented label="Status" value={t.status} onChange={(v) => set({ status: v })} options={[{ value: "open", label: "Open" }, { value: "closed", label: "Closed" }]} />
              </div>
            )}
          </div>
        </Section>

        <Section id="sec-b" letter="B" title="TOPG strategy" aside={<button type="button" className="text-xs text-accent underline" onClick={() => setShowRef(true)}>{version.strategyName} v{version.version} · reference</button>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Entry model" required>
              {(id) => (
                <select id={id} className="field" value={t.entryModelId ?? ""} onChange={(e) => {
                  const m = version.entryModels.find((x) => x.id === e.target.value);
                  set({ entryModelId: e.target.value || undefined, componentIds: [...new Set([...t.componentIds, ...(m?.requiredComponentIds ?? [])])] });
                }}>
                  <option value="">Choose…</option>
                  {version.entryModels.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              )}
            </Field>
            <div>
              <span className="mb-1 block text-xs font-medium text-muted">HTF bias <span className="text-loss">*</span></span>
              <Segmented<HtfBias> label="HTF bias" value={t.htfBias} onChange={(v) => set({ htfBias: v })} options={[{ value: "bullish", label: "Bullish" }, { value: "bearish", label: "Bearish" }, { value: "range", label: "Range" }]} />
            </div>
            <Field label="Bias timeframe">
              {(id) => <select id={id} className="field" value={t.biasTf} onChange={(e) => set({ biasTf: e.target.value })}>{TIMEFRAMES.map((x) => <option key={x}>{x}</option>)}</select>}
            </Field>
            <Field label="Entry timeframe">
              {(id) => <select id={id} className="field" value={t.entryTf} onChange={(e) => set({ entryTf: e.target.value })}>{TIMEFRAMES.map((x) => <option key={x}>{x}</option>)}</select>}
            </Field>
          </div>
          <fieldset className="mt-4">
            <legend className="mb-1.5 text-xs font-medium text-muted">Components present <span className="text-loss">*</span> (required items marked ●)</legend>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {version.components.map((c) => {
                const on = t.componentIds.includes(c.id);
                const isReq = required.has(c.id);
                return (
                  <label key={c.id} className={clsx("group relative flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm", on ? "border-accent bg-accent/10" : isReq ? "border-loss/40" : "border-line")}>
                    <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={on} onChange={() => set({ componentIds: on ? t.componentIds.filter((x) => x !== c.id) : [...t.componentIds, c.id] })} />
                    <span className="flex-1">{isReq && <><span className="mr-1 text-loss" aria-hidden>●</span><span className="sr-only">Required: </span></>}{c.name}</span>
                    <span className="text-[10px] uppercase text-muted">{c.type}</span>
                    {(c.exampleImage || c.description) && (
                      <span className="pointer-events-none absolute bottom-full left-0 z-20 mb-1 hidden w-64 rounded-lg border border-line bg-panel p-2 text-xs shadow-xl group-hover:block group-focus-within:block">
                        {c.description}
                        {c.exampleImage && <img src={c.exampleImage} alt="" className="mt-1 rounded" />}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-panel-2 p-3 text-sm">
            <span className="text-muted">Setup grade</span>
            <GradeChip grade={d.trade.setupGrade} />
            <span className="text-xs text-muted">
              Score {grade.score}/{grade.maxScore} · {grade.bonusCount} bonus
              {grade.missingRequired.length > 0 && <span className="text-loss"> · missing {grade.missingRequired.join(", ")}</span>}
            </span>
            <label className="ml-auto flex items-center gap-1.5 text-xs text-muted">
              Override
              <select aria-label="Override setup grade" className="field !min-h-8 !w-auto !py-0.5" value={t.gradeOverridden ? t.setupGrade : ""} onChange={(e) => set(e.target.value ? { gradeOverridden: true, setupGrade: e.target.value as Grade } : { gradeOverridden: false })}>
                <option value="">Auto</option>
                {["A+", "A", "B", "C"].map((g) => <option key={g}>{g}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-3">
            <Field label="Setup notes">
              {(id) => <textarea id={id} rows={2} className="field" placeholder="What made this a TOPG setup?" value={t.setupNotes ?? ""} onChange={(e) => set({ setupNotes: e.target.value })} />}
            </Field>
          </div>
        </Section>

        <Section id="sec-c" letter="C" title={missed ? "Setup levels and missed reason" : "Execution"}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Entry price" required={!missed}>{(id) => <Num id={id} value={t.entryPrice} onChange={(v) => set({ entryPrice: v })} />}</Field>
            <Field label="Stop loss" required={!missed}>{(id) => <Num id={id} value={t.sl} onChange={(v) => set({ sl: v })} />}</Field>
            <Field label="TP1" required={!missed}>{(id) => <Num id={id} value={t.tp1} onChange={(v) => set({ tp1: v })} />}</Field>
            {!missed && <Field label="TP2">{(id) => <Num id={id} value={t.tp2} onChange={(v) => set({ tp2: v })} />}</Field>}
            {!missed && <Field label="Positions" required>{(id) => <Num id={id} value={t.positions} onChange={(v) => set({ positions: v })} />}</Field>}
            {!missed && <Field label="Lot size (per position)" required>{(id) => <Num id={id} value={t.lots} onChange={(v) => set({ lots: v })} />}</Field>}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-panel-2 p-3 text-sm sm:grid-cols-4">
            <div><div className="text-[11px] text-muted">Planned R:R</div><div className="font-semibold">{d.trade.rPlanned !== undefined ? `1:${d.trade.rPlanned}` : "—"}</div></div>
            {!missed && <div><div className="text-[11px] text-muted">Risk</div><div className="font-semibold">{d.trade.riskAmount ? `${fmtMoney(-Number(d.trade.riskAmount))}${riskPct !== undefined ? ` · ${riskPct}%` : ""}` : "—"}</div></div>}
            {!missed && <div><div className="text-[11px] text-muted">Realized</div><div className="font-semibold">{fmtR(d.trade.rRealized)} {d.trade.points ? `· ${d.trade.points} pts` : ""}</div></div>}
            {!missed && <div><div className="text-[11px] text-muted">P&amp;L</div><div className="font-semibold">{fmtMoney(d.trade.pnl)}</div></div>}
            {missed && <div><div className="text-[11px] text-muted">Hypothetical R</div><div className="font-semibold">{fmtR(d.trade.hypotheticalR)}</div></div>}
          </div>
          {riskPct !== undefined && riskPct > version.maxRiskPct && <p className="mt-1.5 text-xs text-warn">Risk {riskPct}% is above the {version.maxRiskPct}% maximum per trade.</p>}

          {missed ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Reason it was missed" required>{(id) => <textarea id={id} rows={2} className="field" value={t.missedReason ?? ""} onChange={(e) => set({ missedReason: e.target.value })} />}</Field>
              <Field label="Hypothetical exit price" hint="Optional: calculates the R that was missed">{(id) => <Num id={id} value={t.hypotheticalExit} onChange={(v) => set({ hypotheticalExit: v })} />}</Field>
            </div>
          ) : (
            <>
              <div className="mt-3">
                <span className="mb-1 block text-xs font-medium text-muted">SL moved? <span className="text-loss">*</span></span>
                <Segmented label="SL moved" value={t.slMoved} onChange={(v) => set({ slMoved: v })} options={[{ value: "no", label: "No" }, { value: "tighter", label: "Yes, tighter" }, { value: "wider", label: "Yes, wider" }]} />
              </div>
              {closed && (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Field label="Exit price" required>{(id) => <Num id={id} value={t.exitPrice} onChange={(v) => set({ exitPrice: v })} />}</Field>
                  <Field label="Exit reason" required>
                    {(id) => (
                      <select id={id} className="field" value={t.exitReason ?? ""} onChange={(e) => set({ exitReason: (e.target.value || undefined) as ExitReason })}>
                        <option value="">Choose…</option>
                        {EXIT_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                      </select>
                    )}
                  </Field>
                  <Field label="P&L override ($)" hint={d.calculatedPnl ? `Calculated ${fmtMoney(d.calculatedPnl)}; broker value takes priority` : "From the broker statement"}>
                    {(id) => <Num id={id} value={t.pnlManual} onChange={(v) => set({ pnlManual: v })} placeholder={d.calculatedPnl} />}
                  </Field>
                  <Field label="Commission">{(id) => <Num id={id} value={t.commission} onChange={(v) => set({ commission: v })} />}</Field>
                  <Field label="Swap">{(id) => <Num id={id} value={t.swap} onChange={(v) => set({ swap: v })} />}</Field>
                  <Field label="MAE (price)">{(id) => <Num id={id} value={t.mae} onChange={(v) => set({ mae: v })} />}</Field>
                  <Field label="MFE (price)">{(id) => <Num id={id} value={t.mfe} onChange={(v) => set({ mfe: v })} />}</Field>
                </div>
              )}
              {closed && (
                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-xs font-medium text-muted">Partial closes</span>
                    <Button type="button" size="sm" onClick={() => set({ partials: [...t.partials, { id: crypto.randomUUID(), time: "", price: "", lots: "" }] })}>+ Add partial</Button>
                  </div>
                  {t.partials.map((p, i) => (
                    <div key={p.id} className="mb-1.5 grid grid-cols-[1fr_1fr_1fr_auto] gap-1.5">
                      <input aria-label={`Partial ${i + 1} time`} type="time" className="field" value={p.time} onChange={(e) => set({ partials: t.partials.map((x) => (x.id === p.id ? { ...x, time: e.target.value } : x)) })} />
                      <Num id={`pp-${p.id}`} placeholder="Price" value={p.price} onChange={(v) => set({ partials: t.partials.map((x) => (x.id === p.id ? { ...x, price: v ?? "" } : x)) })} />
                      <Num id={`pl-${p.id}`} placeholder="Lots" value={p.lots} onChange={(v) => set({ partials: t.partials.map((x) => (x.id === p.id ? { ...x, lots: v ?? "" } : x)) })} />
                      <Button type="button" size="sm" variant="ghost" aria-label="Remove partial" onClick={() => set({ partials: t.partials.filter((x) => x.id !== p.id) })}>×</Button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </Section>

        <Section id="sec-d" letter="D" title="Rules" aside={<ComplianceBadge badge={d.trade.badge} pct={d.trade.compliancePct} />}>
          <p className="mb-2 text-xs text-muted">
            Compliance = weights of followed rules ÷ weights of applicable rules (Critical 3, Major 2, Minor 1; N/A excluded).
            {d.compliance.unmarked > 0 && <span className="text-warn"> {d.compliance.unmarked} rule(s) not marked yet.</span>}
          </p>
          <ol className="flex flex-col gap-2">
            {version.rules.map((r) => (
              <RuleRow
                key={r.id}
                rule={r}
                check={checks.get(r.id)}
                onSet={(res) => setRule(r.id, res)}
                onReason={(s) => setReason(r.id, s)}
                onReset={r.autoCheckKey ? () => resetRule(r.id) : undefined}
              />
            ))}
          </ol>
        </Section>

        <Section id="sec-e" letter="E" title="Screenshots">
          <ScreenshotManager shots={shots} onChange={setShots} afterRequired={closed || missed} />
        </Section>

        <Section id="sec-f" letter="F" title="Review and psychology">
          <div className="grid gap-3">
            <Field label="Pre-trade analysis">{(id) => <textarea id={id} rows={3} className="field" value={t.preAnalysis ?? ""} onChange={(e) => set({ preAnalysis: e.target.value })} />}</Field>
            <Field label="Post-trade review">{(id) => <textarea id={id} rows={3} className="field" placeholder="What happened compared with the plan?" value={t.postReview ?? ""} onChange={(e) => set({ postReview: e.target.value })} />}</Field>
            {(["Before", "During", "After"] as const).map((when) => {
              const key = `emotions${when}` as "emotionsBefore" | "emotionsDuring" | "emotionsAfter";
              return (
                <div key={when}>
                  <span className="mb-1 block text-xs font-medium text-muted">Emotions {when.toLowerCase()}</span>
                  <Chips label={`Emotions ${when}`} options={EMOTION_TAGS} value={t[key]} onChange={(v) => set({ [key]: v })} allowCustom />
                </div>
              );
            })}
            <div>
              <span className="mb-1 block text-xs font-medium text-muted">Mistakes</span>
              <Chips label="Mistakes" options={MISTAKE_TAGS} value={t.mistakes} onChange={(v) => set({ mistakes: v })} allowCustom />
            </div>
            <Field label="Lessons learned">{(id) => <textarea id={id} rows={2} className="field" value={t.lessons ?? ""} onChange={(e) => set({ lessons: e.target.value })} />}</Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={`Execution rating: ${t.rating ?? "not rated"}/10`}>
                {(id) => <input id={id} type="range" min={1} max={10} value={t.rating ?? 5} onChange={(e) => set({ rating: Number(e.target.value) })} className="h-10 accent-[var(--accent)]" />}
              </Field>
              <div>
                <span className="mb-1 block text-xs font-medium text-muted">Would take it again?</span>
                <Segmented label="Would take it again" value={t.wouldTakeAgain} onChange={(v) => set({ wouldTakeAgain: v })} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} />
              </div>
            </div>
            <div>
              <span className="mb-1 block text-xs font-medium text-muted">Free tags</span>
              <Chips label="Free tags" options={[]} value={t.tags} onChange={(v) => set({ tags: v })} allowCustom />
            </div>
          </div>
        </Section>

        <div className="flex justify-end gap-2 pb-4">
          <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button type="button" variant="primary" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        </div>
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-4 max-h-[calc(100vh-2rem)] overflow-y-auto rounded-xl border border-line bg-panel p-4">
          <ReferencePanel version={version} entryModelId={t.entryModelId} />
        </div>
      </aside>
      <Modal open={showRef} onClose={() => setShowRef(false)} title="TOPG reference">
        <ReferencePanel version={version} entryModelId={t.entryModelId} />
      </Modal>
    </div>
  );
}
