"use client";

import clsx from "clsx";
import { useMemo, useState, type ReactNode } from "react";
import type { Direction, EntryType, ExitReason, Grade, HtfBias, Rule, RuleResult, StrategyVersion, Trade } from "@/lib/types";
import { useApp } from "@/lib/store";
import { repo } from "@/lib/db";
import { deriveTrade, withRiskPct } from "@/lib/derive";
import { componentsForModels, gradeSetup, modelLabel, relevantComponentIds, requiredComponentIds } from "@/lib/grading";
import { ModelPicker } from "./ModelPicker";
import { dayOfWeek, deriveSession, durationMinutes, exitIsoFrom, formatDuration, istToUtcIso, utcIsoToIst, OFF_SESSION } from "@/lib/time";
import { fmtMoney, fmtR } from "@/lib/calc";
import { EMOTION_TAGS, MISTAKE_TAGS } from "@/lib/seed";
import { FIXED_COMMISSION, tradeCode } from "@/lib/factory";
import { needsTopgUpgrade } from "@/lib/playbook";
import Link from "next/link";
import { Activity, BookOpen, Check, Zap, CircleCheck, ClipboardList, Crosshair, Image as ImageIcon, Smile, Star, Tag as TagIcon, X as XIcon, BookMarked } from "lucide-react";
import { Button, Chips, Coin, ComplianceBadge, DirectionToggle, Field, GradeChip, Modal, Pnl, ProgressBar, SectionLabel, Segmented, Tag } from "./ui";
import { ScreenshotManager, type DraftShot } from "./Screenshots";
import { ReferencePanel } from "./ReferencePanel";
import { Stepper } from "./Stepper";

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

const SECTION_ICONS: Record<string, ReactNode> = {
  A: <ClipboardList />, B: <Crosshair />, C: <Activity />, D: <CircleCheck />, E: <ImageIcon />, F: <BookOpen />,
};

function Section({ id, letter, title, children, aside, n, done, sub }: { id: string; letter: string; title: string; children: ReactNode; aside?: ReactNode; n?: number; done?: boolean; sub?: string }) {
  if (n === undefined)
    return (
      <section id={id} className="surface scroll-mt-40 p-5 sm:p-6">
        <SectionLabel icon={SECTION_ICONS[letter]} action={aside}>{title}</SectionLabel>
        <div className="mt-4">{children}</div>
      </section>
    );
  return (
    <section id={id} className="surface scroll-mt-40 p-5 sm:p-6" aria-labelledby={`${id}-h`}>
      <div className="mb-4 flex items-start gap-3">
        <span className={clsx("grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 text-sm font-bold", done ? "border-accent bg-accent text-accent-ink" : "border-line text-muted")}>
          {done ? <Check className="h-4 w-4" /> : n}
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`${id}-h`} className="flex items-center gap-2 text-[17px] font-semibold"><span className="text-muted [&>svg]:h-4 [&>svg]:w-4">{SECTION_ICONS[letter]}</span>{title}</h2>
          {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/** Sticky panel beside the journal: overall progress, the six sections and what is still missing. */
function JournalRail({ pct, sections, missing, saving, onSave, extra }: { pct: number; sections: { id: string; label: string; done: boolean; optional?: boolean; note?: string }[]; missing: string[]; saving: boolean; onSave: () => void; extra?: ReactNode }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <aside className="hidden xl:block">
      <div className="surface scroll-thin sticky top-[112px] flex max-h-[calc(100vh-8rem)] flex-col gap-4 overflow-y-auto p-5 [&>*]:shrink-0">
        <div className="flex items-center gap-4">
          <div className="relative h-[72px] w-[72px] shrink-0">
            <svg viewBox="0 0 72 72" className="h-[72px] w-[72px] -rotate-90" aria-hidden>
              <circle cx="36" cy="36" r={r} fill="none" strokeWidth="7" className="stroke-line" />
              <circle cx="36" cy="36" r={r} fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} className={clsx("transition-all", pct >= 100 ? "stroke-accent" : "stroke-warn")} />
            </svg>
            <span className="absolute inset-0 grid place-items-center text-base font-bold tabular-nums">{pct}%</span>
          </div>
          <div>
            <div className="font-semibold">Journal progress</div>
            <p className="text-xs text-muted">{sections.filter((x) => x.done && !x.optional).length}/{sections.filter((x) => !x.optional).length} sections done. The review in step 3 adds the rest.</p>
          </div>
        </div>
        <nav aria-label="Journal sections" className="flex flex-col">
          {sections.map((x, i) => (
            <a key={x.id} href={`#${x.id}`} className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-panel-2">
              <span className={clsx("grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[11px] font-bold", x.done ? "border-accent bg-accent text-accent-ink" : "border-line text-muted")}>
                {x.done ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span className={clsx("flex-1", x.done ? "text-ink" : "text-muted")}>{x.label}</span>
              {x.note ? <span className="text-xs text-faint">{x.note}</span> : x.optional && !x.done && <span className="text-[11px] text-faint">optional</span>}
            </a>
          ))}
        </nav>
        {missing.length > 0 && (
          <div className="rounded-xl border border-warn/25 bg-warn/5 p-3">
            <div className="label mb-1.5 !text-warn">Still missing</div>
            <ul className="flex flex-col gap-1 text-xs text-ink/85">
              {missing.map((m) => <li key={m} className="flex gap-1.5"><span className="text-warn">•</span>{m}</li>)}
            </ul>
          </div>
        )}
        <Button type="button" variant="primary" className="w-full" onClick={onSave} disabled={saving}>{saving ? "Saving…" : "Save & review →"}</Button>
        <p className="-mt-2 text-center text-[11px] text-faint">Saves now. You can come back and finish it later.</p>
        {extra}
      </div>
    </aside>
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
  /** "trade" = the quick Add / Edit trade form; "journal" = rules, psychology, screenshots and review. */
  mode: "trade" | "journal";
  onSaved: (id: string) => void;
  onCancel: () => void;
  /** Extra header actions (e.g. a link to the other form). */
  headerExtra?: ReactNode;
  /** Journal mode: extra content at the bottom of the progress panel (e.g. the queue). */
  railExtra?: ReactNode;
}

export function TradeForm({ initial, initialShots, isNew, mode, onSaved, onCancel, headerExtra, railExtra }: TradeFormProps) {
  const { versions, trades, account, settings, refresh } = useApp();
  const version = versions.get(initial.versionId) as StrategyVersion;
  const [t, setT] = useState<Trade>(initial);
  const ist = utcIsoToIst(initial.entryAtUtc);
  const [entryTime, setEntryTime] = useState(ist.time);
  const [exitTime, setExitTime] = useState(initial.exitAtUtc ? utcIsoToIst(initial.exitAtUtc).time : "");
  const [shots, setShots] = useState<DraftShot[]>(initialShots);
  const [showRef, setShowRef] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const journal = mode === "journal";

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
  const modelName = modelLabel(version, t.entryModelId);
  const relevant = relevantComponentIds(version, t.entryModelId);
  // Setup and journal checks belong to the Journal page; Add trade only shows trade-entry warnings.
  // "Journal every trade" is what these steps do, so it never shows as a warning here.
  const hidden = version.rules.filter((r) => r.autoCheckKey === "journal_complete" || (mode === "trade" && r.autoCheckKey === "required_components")).map((r) => `Rule ${r.number}:`);
  const warnings = d.warnings.filter((w) => !hidden.some((p) => w.startsWith(p)));

  const setRule = (ruleId: string, result: RuleResult) =>
    set({ ruleChecks: [...d.trade.ruleChecks.filter((c) => c.ruleId !== ruleId), { ruleId, result, auto: false, reason: checks.get(ruleId)?.auto ? undefined : checks.get(ruleId)?.reason }] });
  const setReason = (ruleId: string, reason: string) =>
    set({ ruleChecks: d.trade.ruleChecks.map((c) => (c.ruleId === ruleId ? { ...c, reason } : c)) });
  const resetRule = (ruleId: string) => set({ ruleChecks: t.ruleChecks.filter((c) => c.ruleId !== ruleId) });
  const markAllFollowed = () => {
    const unmarked = version.rules.filter((r) => !checks.has(r.id));
    set({ ruleChecks: [...d.trade.ruleChecks, ...unmarked.map((r) => ({ ruleId: r.id, result: "followed" as RuleResult, auto: false }))] });
  };

  const save = async () => {
    setError(undefined);
    if (!t.date || !/^\d{2}:\d{2}$/.test(entryTime)) return setError("Date and entry time are required.");
    if (!journal && !t.entryModelId) return setError("Choose the entry model you traded (one or a combination).");
    if (d.trade.ruleChecks.some((c) => c.result === "broken" && !c.auto && !c.reason?.trim()))
      return setError("Add a one-line reason for each rule you marked Broken.");
    setSaving(true);
    try {
      const trade = await repo.saveTrade(t, shots, isNew);
      await refresh();
      onSaved(trade.id);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  const riskPct = withRiskPct(d.trade, account?.startingBalance ?? 0);
  const duration = durationMinutes(t.entryAtUtc, t.exitAtUtc);
  const code = isNew ? tradeCode(settings?.nextSeq ?? 0) : tradeCode(t.seq);
  const pnlNum = Number(d.trade.pnl ?? 0);
  const outcome = missed ? <Tag className="uppercase">Missed</Tag> : t.status === "open" ? <Tag tone="accent" className="uppercase">Open</Tag> : pnlNum > 0 ? <Tag tone="accent" className="uppercase">Winner</Tag> : pnlNum < 0 ? <Tag tone="loss" className="uppercase">Loser</Tag> : <Tag className="uppercase">{isNew ? "New" : "Breakeven"}</Tag>;
  const steps: [string, string][] = journal
    ? [["j-result", "Result"], ["j-setup", "Setup"], ["j-rules", "Rules"], ["j-mind", "Emotions"], ["j-shots", "Screenshots"], ["j-mistakes", "Mistakes"]]
    : [];

  const afterRequired = closed || missed;
  const hasEmotions = t.emotionsBefore.length + t.emotionsDuring.length + t.emotionsAfter.length > 0;
  const shotBefore = shots.some((s) => s.slot === "before");
  const shotAfter = shots.some((s) => s.slot === "after");
  const done = {
    result: missed ? !!t.missedReason?.trim() : !!(t.entryPrice && t.sl && t.tp1 && t.slMoved && (t.status === "open" || (t.exitAtUtc && t.exitPrice && t.exitReason))),
    setup: !!t.htfBias && grade.missingRequired.length === 0,
    rules: d.compliance.unmarked === 0 && !d.trade.ruleChecks.some((c) => c.result === "broken" && !c.auto && !c.reason?.trim()),
    mind: hasEmotions,
    shots: shotBefore && (shotAfter || !afterRequired),
    mistakes: t.mistakes.length > 0 || t.tags.length > 0,
  };
  const railSections = [
    { id: "j-result", label: missed ? "Levels & reason" : "Result", done: done.result },
    { id: "j-setup", label: "Setup checklist", done: done.setup },
    { id: "j-rules", label: "Rules", done: done.rules, note: d.compliance.unmarked ? `${d.compliance.unmarked} left` : undefined },
    { id: "j-mind", label: "Emotions", done: done.mind },
    { id: "j-shots", label: "Screenshots", done: done.shots, note: `${shots.length}` },
    { id: "j-mistakes", label: "Mistakes & tags", done: done.mistakes, optional: true },
  ];
  const STEP3 = new Set(["Post-trade review", "Execution rating"]);
  const missingItems = d.items.filter((i) => !i.done && !STEP3.has(i.label)).map((i) => i.label);

  return (
    <div className={clsx(!journal && "mx-auto w-full max-w-3xl", journal && "grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]")}>
      <div className="flex min-w-0 flex-col gap-5">
        {(journal || isNew) && <Stepper step={journal ? 2 : 1} tradeId={isNew ? undefined : t.id} />}
        {/* Header */}
        <div className="z-10 -mx-3 border-b border-line bg-bg/95 px-3 pb-4 pt-2 backdrop-blur sm:-mx-6 sm:px-6 lg:sticky lg:top-[88px] lg:mx-0 lg:px-0">
          <div className="flex flex-wrap items-center gap-3">
            <Coin size={30} />
            <h1 className="text-2xl font-bold tracking-tight">{journal ? `Journal · ${t.instrument}` : isNew ? (missed ? "Log missed setup" : "Add trade") : `Edit trade · ${t.instrument}`}</h1>
            {outcome}
            {journal && !missed && t.status === "closed" && <Pnl value={d.trade.pnl} currency={account?.currency} className="!text-xl !font-bold" />}
            {journal && <ComplianceBadge badge={d.trade.badge} pct={d.trade.compliancePct} />}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
            <span className={clsx("font-semibold capitalize", t.direction === "long" ? "text-accent" : "text-loss")}>{t.direction}</span>
            <span>•</span><span>{modelName ?? "No entry model"}</span>
            {journal && <><span>•</span><span>Entry <strong className="font-semibold text-ink">{t.entryPrice || "—"}</strong></span></>}
            <span>•</span><span>{t.date} {entryTime} · {t.session}</span>
            <span>•</span><span>{code} · {version.strategyName} v{version.version}</span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" onClick={() => setShowRef(true)}><BookMarked />Reference</Button>
            {headerExtra}
            <Button type="button" size="sm" onClick={onCancel}><XIcon />Cancel</Button>
            <Button type="button" variant="primary" size="sm" className="!px-6" onClick={save} disabled={saving}>
              {saving ? "Saving…" : journal ? "Save & review →" : isNew ? "Save & journal it →" : "Save changes"}
            </Button>
            {journal && (
              <div className="ml-auto flex min-w-[200px] flex-1 items-center gap-2 text-xs text-muted sm:max-w-xs">
                <span className="whitespace-nowrap">Journal {d.trade.completenessPct}%</span>
                <ProgressBar pct={d.trade.completenessPct} label="Journal completeness" />
              </div>
            )}
          </div>
          {steps.length > 0 && (
            <nav className="mt-3 flex gap-1.5 overflow-x-auto xl:hidden" aria-label="Journal sections (jump to)">
              {steps.map(([id, l]) => (
                <a key={id} href={`#${id}`} className="whitespace-nowrap rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-medium text-muted hover:border-accent hover:text-accent">{l}</a>
              ))}
            </nav>
          )}
          {error && <p role="alert" className="mt-2 text-sm text-loss">{error}</p>}
        </div>

        {warnings.length > 0 && (
          <div role="status" className="rounded-2xl border border-warn/30 bg-warn/10 p-4 text-sm text-warn">
            <strong className="mb-1 block text-xs uppercase">Rule warnings</strong>
            <ul className="list-inside list-disc space-y-0.5">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            <p className="mt-1 text-[11px] opacity-80">Warnings don&apos;t block saving: a rule-break trade must still be logged.</p>
          </div>
        )}

        {!journal && (
          <Section id="sec-a" letter="A" title={missed ? "Missed setup" : "Trade"} aside={<span className="text-xs text-muted">{code}</span>}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Date (IST)" required hint={t.date ? dayOfWeek(t.date) : undefined}>
                {(id) => <input id={id} type="date" className="field" value={t.date} onChange={(e) => applyTimes(e.target.value, entryTime, exitTime)} required />}
              </Field>
              <Field label="Entry time (IST)" required>
                {(id) => <input id={id} type="time" className="field" value={entryTime} onChange={(e) => { setEntryTime(e.target.value); applyTimes(t.date, e.target.value, exitTime); }} required />}
              </Field>
              <Field label="Instrument" required>
                {(id) => (
                  <select id={id} className="field" value={t.instrument} onChange={(e) => set({ instrument: e.target.value })}>
                    {version.instruments.map((i) => <option key={i}>{i}</option>)}
                  </select>
                )}
              </Field>
              <Field
                label="Session"
                hint={t.sessionOverridden ? <span className="text-warn">Overridden (auto: {autoSession}) · <button type="button" className="underline" onClick={() => set({ sessionOverridden: false, session: autoSession })}>use auto</button></span> : "Auto from the entry time"}
              >
                {(id) => (
                  <select id={id} className={clsx("field", t.sessionOverridden && "!border-warn")} value={t.session} onChange={(e) => set({ session: e.target.value, sessionOverridden: e.target.value !== autoSession })}>
                    {[...version.sessions.map((s) => s.name), OFF_SESSION].map((s) => <option key={s}>{s}</option>)}
                  </select>
                )}
              </Field>
<div className="sm:col-span-2">
                <ModelPicker version={version} value={t.entryModelId} required invalid={error?.startsWith("Choose the entry model")}
                  onChange={(next) => set({ entryModelId: next, componentIds: componentsForModels(version, t.componentIds, next) })} />
              </div>
              <Field label="Lot size (per position)" required hint={`${t.positions ?? version.defaultPositions} positions · plan ${version.defaultLot} lots`}>
                {(id) => <Num id={id} value={t.lots} onChange={(v) => set({ lots: v })} />}
              </Field>
              <div className="sm:col-span-2">
                <span className="label mb-1.5 block">Long / short <span className="text-loss">*</span></span>
                <DirectionToggle value={t.direction} onChange={(v) => set({ direction: v })} />
              </div>
              {isNew && needsTopgUpgrade(version) && (
                <p role="status" className="rounded-xl border border-warn/30 bg-warn/10 px-3 py-2 text-xs text-warn sm:col-span-2">
                  Your blueprint still has the old entry models. Reload the page to switch to TJL, QML, DT, DB, M15 A+, EXT A+, M15, M5, M5 A+, ISS L4 A+ and H1 A+.
                </p>
              )}
            </div>
          </Section>
        )}

        {journal && (
          <>
            <Section id="j-result" letter="C" n={1} done={done.result} title={missed ? "Levels and why you missed it" : "Result"} sub={missed ? "Where it would have been, and why you didn't take it." : "Prices, how it ended and what it paid."}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Field label="Entry price" required={!missed}>{(id) => <Num id={id} value={t.entryPrice} onChange={(v) => set({ entryPrice: v })} />}</Field>
                <Field label="Stop loss" required={!missed}>{(id) => <Num id={id} value={t.sl} onChange={(v) => set({ sl: v })} />}</Field>
                <Field label="TP1" required={!missed}>{(id) => <Num id={id} value={t.tp1} onChange={(v) => set({ tp1: v })} />}</Field>
                {!missed && <Field label="TP2">{(id) => <Num id={id} value={t.tp2} onChange={(v) => set({ tp2: v })} />}</Field>}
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
                    <span className="label mb-1.5 block">How did it end?</span>
                    <Segmented label="Status" value={t.status} onChange={(v) => set({ status: v })} options={[{ value: "closed", label: "Closed" }, { value: "open", label: "Still open" }]} />
                  </div>
                  <div className="mt-3">
                    <span className="label mb-1.5 block">SL moved? <span className="text-loss">*</span></span>
                    <Segmented label="SL moved" value={t.slMoved} onChange={(v) => set({ slMoved: v })} options={[{ value: "no", label: "No" }, { value: "tighter", label: "Yes, tighter" }, { value: "wider", label: "Yes, wider" }]} />
                  </div>
                  {closed && (
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <Field label="Exit time (IST)" required hint={duration !== undefined ? `Duration ${formatDuration(duration)}` : undefined}>
                        {(id) => <input id={id} type="time" className="field" value={exitTime} onChange={(e) => { setExitTime(e.target.value); applyTimes(t.date, entryTime, e.target.value); }} />}
                      </Field>
                      <Field label="Exit price" required>{(id) => <Num id={id} value={t.exitPrice} onChange={(v) => set({ exitPrice: v })} />}</Field>
                      <Field label="Exit reason" required>
                        {(id) => (
                          <select id={id} className="field" value={t.exitReason ?? ""} onChange={(e) => set({ exitReason: (e.target.value || undefined) as ExitReason })}>
                            <option value="">Choose…</option>
                            {EXIT_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                          </select>
                        )}
                      </Field>
                      <Field label="P&L override ($)" hint={d.calculatedPnl ? `Calculated ${fmtMoney(d.calculatedPnl)}` : "From the broker statement"}>
                        {(id) => <Num id={id} value={t.pnlManual} onChange={(v) => set({ pnlManual: v })} placeholder={d.calculatedPnl} />}
                      </Field>
                      <Field label="Commission" hint={`Fixed at ${FIXED_COMMISSION} per trade`}>{(id) => <input id={id} readOnly className="field cursor-not-allowed opacity-80" value={t.commission ?? "0"} />}</Field>
                      <Field label="Swap">{(id) => <Num id={id} value={t.swap} onChange={(v) => set({ swap: v })} />}</Field>
                    </div>
                  )}
                  {closed && (
                    <details className="group mt-3 rounded-xl border border-line bg-panel-2/40 p-3">
                      <summary className="cursor-pointer text-sm font-medium text-muted group-open:text-ink">More: partial closes, MAE / MFE</summary>
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <Field label="MAE (price)">{(id) => <Num id={id} value={t.mae} onChange={(v) => set({ mae: v })} />}</Field>
                        <Field label="MFE (price)">{(id) => <Num id={id} value={t.mfe} onChange={(v) => set({ mfe: v })} />}</Field>
                      </div>
                      <div className="mt-3">
                        <div className="mb-1 flex items-center justify-between">
                          <span className="label">Partial closes</span>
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
                    </details>
                  )}
                </>
              )}
            </Section>
            <Section id="j-setup" letter="B" n={2} done={done.setup} title="TOPG setup checklist" sub="Bias, timeframes and what was really on the chart." aside={<button type="button" className="text-xs font-medium text-accent" onClick={() => setShowRef(true)}>Reference</button>}>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <span className="label mb-1.5 block">HTF bias</span>
                  <Segmented<HtfBias> label="HTF bias" value={t.htfBias} onChange={(v) => set({ htfBias: v })} options={[{ value: "bullish", label: "Bullish" }, { value: "bearish", label: "Bearish" }, { value: "range", label: "Range" }]} />
                </div>
                <Field label="Bias timeframe" hint="Never below 1H">
                  {(id) => <select id={id} className="field" value={t.biasTf} onChange={(e) => set({ biasTf: e.target.value })}>{TIMEFRAMES.map((x) => <option key={x}>{x}</option>)}</select>}
                </Field>
                <Field label="Confirmation timeframe">
                  {(id) => <select id={id} className="field" value={t.entryTf} onChange={(e) => set({ entryTf: e.target.value })}>{TIMEFRAMES.map((x) => <option key={x}>{x}</option>)}</select>}
                </Field>
              </div>
              {t.biasTf && ["M1", "M3", "M5", "M15", "M30"].includes(t.biasTf) && <p className="mt-2 text-xs text-warn">The playbook never decides bias below 1H: that&apos;s scalping, not directional trading.</p>}
              <fieldset className="mt-4">
                <legend className="label mb-2">What was present? (required items marked ●)</legend>
                {modelName && <p className="-mt-1 mb-2 text-xs text-muted">Showing the items for {modelName}. Other setups&apos; levels don&apos;t count on this trade.</p>}
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {version.components.filter((c) => relevant.has(c.id) || t.componentIds.includes(c.id)).map((c) => {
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
                  {(id) => <textarea id={id} rows={2} className="field" placeholder="Which level, which MTF condition, what confirmed it?" value={t.setupNotes ?? ""} onChange={(e) => set({ setupNotes: e.target.value })} />}
                </Field>
              </div>
            </Section>

            <Section id="j-rules" letter="D" n={3} done={done.rules} title="Did you follow your rules?" sub="Be honest: a broken rule logged is worth more than a clean-looking journal." aside={<ComplianceBadge badge={d.trade.badge} pct={d.trade.compliancePct} />}>
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <p className="mr-auto text-xs text-muted">
                  Auto rules are checked for you. Mark the rest Followed or Broken.
                  {d.compliance.unmarked > 0 && <span className="text-warn"> {d.compliance.unmarked} not marked yet.</span>}
                </p>
                <Button type="button" size="sm" variant="soft" onClick={markAllFollowed}><CircleCheck />Mark the rest followed</Button>
              </div>
              {(() => {
                const isAuto = (r: Rule) => !!r.autoCheckKey && r.checkMethod !== "Manual";
                const autoRules = version.rules.filter(isAuto);
                const manualRules = version.rules.filter((r) => !isAuto(r));
                const autoBroken = autoRules.filter((r) => checks.get(r.id)?.result === "broken").length;
                const row = (r: Rule) => <RuleRow key={r.id} rule={r} check={checks.get(r.id)} onSet={(res) => setRule(r.id, res)} onReason={(s) => setReason(r.id, s)} onReset={r.autoCheckKey ? () => resetRule(r.id) : undefined} />;
                return (
                  <div className="flex flex-col gap-4">
                    <div>
                      <div className="label mb-2">Mark these yourself ({manualRules.filter((r) => checks.has(r.id)).length}/{manualRules.length})</div>
                      <ol className="flex flex-col gap-2">{manualRules.map(row)}</ol>
                    </div>
                    {autoRules.length > 0 && (
                      <details className="group rounded-xl border border-line bg-panel-2/40" open={autoBroken > 0}>
                        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm">
                          <Zap className="h-4 w-4 text-accent" />
                          <span className="font-medium">Checked for you</span>
                          <span className="text-xs text-muted">{autoRules.length} rules · from time, session and today&apos;s trades</span>
                          {autoBroken > 0 ? <Tag tone="loss" className="ml-auto">{autoBroken} broken</Tag> : <Tag tone="accent" className="ml-auto">All followed</Tag>}
                        </summary>
                        <ol className="flex flex-col gap-2 border-t border-line p-3">{autoRules.map(row)}</ol>
                      </details>
                    )}
                  </div>
                );
              })()}
            </Section>

            <Section id="j-mind" letter="F" n={4} done={done.mind} title="Psychology" sub="Tap how you felt before, during and after the trade.">
              <div>
                <div>
                  <div className="grid gap-3 lg:grid-cols-3">
                    {(["Before", "During", "After"] as const).map((when) => {
                      const key = `emotions${when}` as "emotionsBefore" | "emotionsDuring" | "emotionsAfter";
                      return (
                        <div key={when} className="min-w-0 rounded-xl border border-line bg-panel-2 p-4">
                          <span className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><Smile className="h-3.5 w-3.5" />{when}{t[key].length > 0 && <span className="ml-auto font-normal normal-case text-accent">{t[key].length} picked</span>}</span>
                          <Chips label={`Emotions ${when}`} options={EMOTION_TAGS} value={t[key]} onChange={(v) => set({ [key]: v })} allowCustom />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </Section>

            <Section id="j-shots" letter="E" n={5} done={done.shots} title="Screenshots" sub={afterRequired ? "Before (the setup at entry) and After (the outcome) are both needed." : "Before is needed now; add After once the trade is closed."} aside={<Tag tone={done.shots ? "accent" : "warn"}>{shots.length} added</Tag>}>
              <ScreenshotManager shots={shots} onChange={setShots} afterRequired={afterRequired} />
            </Section>

            <Section id="j-mistakes" letter="D" n={6} done={done.mistakes} title="Mistakes and tags" sub="Optional. Tick anything that went wrong; it feeds the Analysis page." aside={<Tag tone={t.mistakes.length ? "loss" : "accent"}>{t.mistakes.length} logged</Tag>}>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {[...new Set([...MISTAKE_TAGS, ...t.mistakes])].map((m) => {
                  const on = t.mistakes.includes(m);
                  return (
                    <label key={m} className={clsx("flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border px-4 text-sm transition", on ? "border-loss/40 bg-loss/10" : "border-line bg-panel-2 hover:border-faint")}>
                      <input type="checkbox" checked={on} onChange={() => set({ mistakes: on ? t.mistakes.filter((x) => x !== m) : [...t.mistakes, m] })} className="h-5 w-5 rounded-md accent-[var(--loss)]" />
                      {m}
                    </label>
                  );
                })}
                <CustomItem onAdd={(m) => !t.mistakes.includes(m) && set({ mistakes: [...t.mistakes, m] })} />
              </div>
              <div className="mt-5">
                <SectionLabel icon={<TagIcon />}>Tags</SectionLabel>
                <Chips label="Free tags" options={[]} value={t.tags} onChange={(v) => set({ tags: v })} allowCustom />
              </div>
            </Section>
          </>
        )}

        <div className="flex justify-end gap-3 pb-4">
          <Button type="button" onClick={onCancel}>Cancel</Button>
          <Button type="button" variant="primary" onClick={save} disabled={saving}>{saving ? "Saving…" : journal ? "Save & review →" : isNew ? "Save & journal it →" : "Save changes"}</Button>
        </div>
      </div>

      {journal && <JournalRail pct={d.trade.completenessPct} sections={railSections} missing={missingItems} saving={saving} onSave={save} extra={railExtra} />}

      <Modal open={showRef} onClose={() => setShowRef(false)} title="TOPG reference">
        <ReferencePanel version={version} entryModelId={t.entryModelId} />
      </Modal>
    </div>
  );
}

function CustomItem({ onAdd }: { onAdd: (s: string) => void }) {
  const [v, setV] = useState("");
  const add = () => {
    if (v.trim()) onAdd(v.trim());
    setV("");
  };
  return (
    <div className="flex min-h-[52px] items-center gap-2 rounded-xl border border-dashed border-line pl-4 pr-2">
      <input aria-label="Add custom mistake" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} placeholder="Add custom item..." className="h-full flex-1 bg-transparent text-sm outline-none placeholder:text-faint" />
      <button type="button" aria-label="Add" onClick={add} className="grid h-9 w-9 place-items-center rounded-lg bg-accent/20 text-xl text-accent hover:bg-accent/30">+</button>
    </div>
  );
}
