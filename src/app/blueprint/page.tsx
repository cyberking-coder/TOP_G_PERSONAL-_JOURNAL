"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useApp } from "@/lib/store";
import type { AutoCheckKey, CheckMethod, ComponentType, RuleCategory, Severity, StrategyVersion } from "@/lib/types";
import { toExampleDataUrl } from "@/lib/images";
import { todayIst } from "@/lib/time";
import { Button, Card, Field } from "@/components/ui";

const CATEGORIES: RuleCategory[] = ["Pre-trade", "Session", "Entry", "Risk", "Management", "Daily", "Process"];
const SEVERITIES: Severity[] = ["Critical", "Major", "Minor"];
const METHODS: CheckMethod[] = ["Auto", "Semi-auto", "Manual"];
const AUTO_KEYS: { value: AutoCheckKey; label: string }[] = [
  { value: "max_trades_per_day", label: "Trades per day / no trade after a win" },
  { value: "in_allowed_window", label: "Entry inside an allowed window" },
  { value: "session_not_blocked", label: "Session not blocked" },
  { value: "max_entries_per_session", label: "Entries per session" },
  { value: "required_components", label: "All Required components present" },
  { value: "position_count", label: "Number of positions" },
  { value: "lot_size", label: "Lot size ≤ default" },
  { value: "sl_not_moved", label: "SL not moved" },
  { value: "journal_complete", label: "Journal 100% complete" },
  { value: "min_rr", label: "Planned R:R ≥ minimum" },
];

const bump = (v: string) => {
  const [maj, min] = v.split(".").map(Number);
  return `${maj}.${(min || 0) + 1}`;
};
const newId = (p: string) => `${p}-${crypto.randomUUID().slice(0, 8)}`;

function ImagePick({ value, onChange, label }: { value?: string; onChange: (v?: string) => void; label: string }) {
  return (
    <div className="flex items-center gap-2">
      {value && <img src={value} alt={label} className="h-10 w-16 rounded border border-line object-cover" />}
      <label className="cursor-pointer text-xs text-accent underline">
        {value ? "Replace" : "Add"} example image
        <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) try { onChange(await toExampleDataUrl(f)); } catch (err) { alert((err as Error).message); }
        }} />
      </label>
      {value && <button type="button" className="text-xs text-muted underline" onClick={() => onChange(undefined)}>remove</button>}
    </div>
  );
}

function Row({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
  return (
    <div className="relative rounded-lg border border-line bg-panel-2 p-3">
      {children}
      <button type="button" aria-label="Remove" onClick={onRemove} className="absolute right-2 top-2 text-muted hover:text-loss">×</button>
    </div>
  );
}

function BlueprintInner() {
  const { current, versions, trades, saveVersion } = useApp();
  const welcome = useSearchParams().get("welcome");
  const [draft, setDraft] = useState<StrategyVersion | undefined>(current);
  const [saved, setSaved] = useState<string>();
  useEffect(() => setDraft(current), [current]);
  if (!draft || !current) return null;

  const dirty = JSON.stringify(draft) !== JSON.stringify(current);
  const set = (p: Partial<StrategyVersion>) => setDraft({ ...draft, ...p });
  const history = [...versions.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const usedBy = (id: string) => trades.filter((t) => t.versionId === id).length;
  const num = (v: string) => (v === "" ? 0 : Number(v));

  const save = async () => {
    if (draft.sessions.some((s) => !/^\d{2}:\d{2}$/.test(s.startIst) || !/^\d{2}:\d{2}$/.test(s.endIst))) return alert("Every session needs a start and end time.");
    const next: StrategyVersion = {
      ...draft,
      id: newId("v"),
      version: bump(history[0]?.version ?? current.version),
      createdAt: new Date().toISOString(),
      effectiveFrom: draft.effectiveFrom || todayIst(),
      rules: draft.rules.map((r, i) => ({ ...r, number: i + 1 })),
    };
    await saveVersion(next);
    setSaved(`Saved as v${next.version}. Trades logged under earlier versions keep their original checklist.`);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-[53px] z-10 -mx-3 flex flex-wrap items-center gap-2 border-b border-line bg-bg/95 px-3 py-2 backdrop-blur sm:-mx-6 sm:px-6 md:top-0">
        <h1 className="mr-auto text-3xl font-bold tracking-tight">TOPG blueprint <span className="text-sm font-normal text-muted">v{current.version} · effective {current.effectiveFrom}</span></h1>
        {dirty && <Button variant="ghost" onClick={() => setDraft(current)}>Discard changes</Button>}
        <Button variant="primary" disabled={!dirty} onClick={save}>Save as v{bump(history[0]?.version ?? current.version)}</Button>
      </div>
      {welcome && <div className="rounded-xl border border-accent/40 bg-accent/10 p-3 text-sm">Your account is ready. This is the preloaded TOPG v1.0 draft: review the components, session windows and rules, then <a href="/" className="text-accent underline">go to the dashboard</a>.</div>}
      {saved && <div role="status" className="rounded-xl border border-profit/40 bg-profit/10 p-3 text-sm text-profit">{saved}</div>}

      <Card title="1. Strategy profile">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name">{(id) => <input id={id} className="field" value={draft.strategyName} onChange={(e) => set({ strategyName: e.target.value })} />}</Field>
          <Field label="Instruments (comma separated)">{(id) => <input id={id} className="field" value={draft.instruments.join(", ")} onChange={(e) => set({ instruments: e.target.value.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean) })} />}</Field>
          <Field label="Bias timeframe">{(id) => <input id={id} className="field" value={draft.biasTf} onChange={(e) => set({ biasTf: e.target.value })} />}</Field>
          <Field label="Entry timeframe">{(id) => <input id={id} className="field" value={draft.entryTf} onChange={(e) => set({ entryTf: e.target.value })} />}</Field>
          <Field label="Effective from">{(id) => <input id={id} type="date" className="field" value={draft.effectiveFrom} onChange={(e) => set({ effectiveFrom: e.target.value })} />}</Field>
          <div className="sm:col-span-2">
            <Field label="Description">{(id) => <textarea id={id} rows={5} className="field" value={draft.description} onChange={(e) => set({ description: e.target.value })} />}</Field>
          </div>
        </div>
      </Card>

      <Card title="2. Sessions and time windows (IST)" action={<Button size="sm" onClick={() => set({ sessions: [...draft.sessions, { id: newId("s"), name: "New session", startIst: "00:00", endIst: "01:00", allowed: true }] })}>+ Window</Button>}>
        <div className="flex flex-col gap-2">
          {draft.sessions.map((s, i) => (
            <Row key={s.id} onRemove={() => set({ sessions: draft.sessions.filter((x) => x.id !== s.id) })}>
              <div className="grid grid-cols-2 gap-2 pr-6 sm:grid-cols-4">
                <input aria-label="Session name" className="field" value={s.name} onChange={(e) => set({ sessions: draft.sessions.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
                <input aria-label="Start (IST)" type="time" className="field" value={s.startIst} onChange={(e) => set({ sessions: draft.sessions.map((x, j) => (j === i ? { ...x, startIst: e.target.value } : x)) })} />
                <input aria-label="End (IST)" type="time" className="field" value={s.endIst} onChange={(e) => set({ sessions: draft.sessions.map((x, j) => (j === i ? { ...x, endIst: e.target.value } : x)) })} />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={s.allowed} onChange={(e) => set({ sessions: draft.sessions.map((x, j) => (j === i ? { ...x, allowed: e.target.checked } : x)) })} />
                  {s.allowed ? "Allowed" : "Blocked"}
                </label>
              </div>
            </Row>
          ))}
          <p className="text-xs text-muted">Placeholder windows until the SMT timings are confirmed. A window may wrap past midnight.</p>
        </div>
      </Card>

      <Card title="3. Components (confluences)" action={<Button size="sm" onClick={() => set({ components: [...draft.components, { id: newId("c"), name: "New component", description: "", type: "optional", weight: 2 }] })}>+ Component</Button>}>
        <div className="grid gap-2 lg:grid-cols-2">
          {draft.components.map((c, i) => {
            const upd = (p: Partial<typeof c>) => set({ components: draft.components.map((x, j) => (j === i ? { ...x, ...p } : x)) });
            return (
              <Row key={c.id} onRemove={() => set({ components: draft.components.filter((x) => x.id !== c.id), entryModels: draft.entryModels.map((m) => ({ ...m, requiredComponentIds: m.requiredComponentIds.filter((id) => id !== c.id) })) })}>
                <div className="flex flex-col gap-2 pr-6">
                  <input aria-label="Component name" className="field font-semibold" value={c.name} onChange={(e) => upd({ name: e.target.value })} />
                  <textarea aria-label="Description" rows={2} className="field" value={c.description} onChange={(e) => upd({ description: e.target.value })} />
                  <div className="flex flex-wrap items-center gap-2">
                    <select aria-label="Type" className="field !w-auto" value={c.type} onChange={(e) => upd({ type: e.target.value as ComponentType })}>
                      <option value="required">Required</option><option value="optional">Optional</option><option value="bonus">Bonus</option>
                    </select>
                    <label className="flex items-center gap-1 text-xs text-muted">Weight
                      <input type="number" min={1} max={5} className="field !w-16" value={c.weight} onChange={(e) => upd({ weight: Math.min(5, Math.max(1, num(e.target.value))) })} />
                    </label>
                  </div>
                  <ImagePick label={c.name} value={c.exampleImage} onChange={(v) => upd({ exampleImage: v })} />
                </div>
              </Row>
            );
          })}
        </div>
      </Card>

      <Card title="4. Entry models" action={<Button size="sm" onClick={() => set({ entryModels: [...draft.entryModels, { id: newId("m"), name: "New model", description: "", requiredComponentIds: [] }] })}>+ Entry model</Button>}>
        <div className="grid gap-2 lg:grid-cols-2">
          {draft.entryModels.map((m, i) => {
            const upd = (p: Partial<typeof m>) => set({ entryModels: draft.entryModels.map((x, j) => (j === i ? { ...x, ...p } : x)) });
            return (
              <Row key={m.id} onRemove={() => set({ entryModels: draft.entryModels.filter((x) => x.id !== m.id) })}>
                <div className="flex flex-col gap-2 pr-6">
                  <input aria-label="Entry model name" className="field font-semibold" value={m.name} onChange={(e) => upd({ name: e.target.value })} />
                  <textarea aria-label="Description" rows={2} className="field" value={m.description} onChange={(e) => upd({ description: e.target.value })} />
                  <div className="flex flex-wrap gap-1">
                    {draft.components.map((c) => {
                      const on = m.requiredComponentIds.includes(c.id);
                      return (
                        <button type="button" key={c.id} aria-pressed={on} onClick={() => upd({ requiredComponentIds: on ? m.requiredComponentIds.filter((x) => x !== c.id) : [...m.requiredComponentIds, c.id] })}
                          className={`rounded-full border px-2 py-0.5 text-[11px] ${on ? "border-accent bg-accent/15 text-accent" : "border-line text-muted"}`}>{c.name}</button>
                      );
                    })}
                  </div>
                  <ImagePick label={m.name} value={m.exampleImage} onChange={(v) => upd({ exampleImage: v })} />
                </div>
              </Row>
            );
          })}
        </div>
      </Card>

      <Card title="5. Risk, SL and TP logic">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Default lot (per position)">{(id) => <input id={id} type="number" step="0.01" className="field" value={draft.defaultLot} onChange={(e) => set({ defaultLot: num(e.target.value) })} />}</Field>
          <Field label="Positions">{(id) => <input id={id} type="number" className="field" value={draft.defaultPositions} onChange={(e) => set({ defaultPositions: num(e.target.value) })} />}</Field>
          <Field label="Min R:R (1:x)">{(id) => <input id={id} type="number" step="0.1" className="field" value={draft.minRR} onChange={(e) => set({ minRR: num(e.target.value) })} />}</Field>
          <Field label="Max risk per trade (%)">{(id) => <input id={id} type="number" step="0.1" className="field" value={draft.maxRiskPct} onChange={(e) => set({ maxRiskPct: num(e.target.value) })} />}</Field>
          <Field label="Max trades per day">{(id) => <input id={id} type="number" className="field" value={draft.maxTradesPerDay} onChange={(e) => set({ maxTradesPerDay: num(e.target.value) })} />}</Field>
          <Field label="Max entries per session">{(id) => <input id={id} type="number" className="field" value={draft.maxEntriesPerSession} onChange={(e) => set({ maxEntriesPerSession: num(e.target.value) })} />}</Field>
          <Field label="Contract size (oz per lot)" hint="Used for P&L and risk; check your broker">{(id) => <input id={id} type="number" className="field" value={draft.contractSize} onChange={(e) => set({ contractSize: num(e.target.value) })} />}</Field>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="SL placement rule">{(id) => <textarea id={id} rows={2} className="field" value={draft.slRule} onChange={(e) => set({ slRule: e.target.value })} />}</Field>
          <Field label="TP placement rule">{(id) => <textarea id={id} rows={2} className="field" value={draft.tpRule} onChange={(e) => set({ tpRule: e.target.value })} />}</Field>
        </div>
      </Card>

      <Card title="6. Rules" action={<Button size="sm" onClick={() => set({ rules: [...draft.rules, { id: newId("r"), number: draft.rules.length + 1, text: "New rule", category: "Process", severity: "Minor", checkMethod: "Manual" }] })}>+ Rule</Button>}>
        <ol className="flex flex-col gap-2">
          {draft.rules.map((r, i) => {
            const upd = (p: Partial<typeof r>) => set({ rules: draft.rules.map((x, j) => (j === i ? { ...x, ...p } : x)) });
            const move = (d: number) => {
              const arr = [...draft.rules];
              const [x] = arr.splice(i, 1);
              arr.splice(Math.max(0, Math.min(arr.length, i + d)), 0, x);
              set({ rules: arr });
            };
            return (
              <li key={r.id}>
                <Row onRemove={() => set({ rules: draft.rules.filter((x) => x.id !== r.id) })}>
                  <div className="flex flex-col gap-2 pr-6">
                    <div className="flex items-center gap-2">
                      <span className="w-6 font-bold text-accent">{i + 1}</span>
                      <input aria-label={`Rule ${i + 1} text`} className="field" value={r.text} onChange={(e) => upd({ text: e.target.value })} />
                      <button type="button" aria-label="Move up" className="text-muted hover:text-ink" onClick={() => move(-1)}>↑</button>
                      <button type="button" aria-label="Move down" className="text-muted hover:text-ink" onClick={() => move(1)}>↓</button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <select aria-label="Category" className="field" value={r.category} onChange={(e) => upd({ category: e.target.value as RuleCategory })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
                      <select aria-label="Severity" className="field" value={r.severity} onChange={(e) => upd({ severity: e.target.value as Severity })}>{SEVERITIES.map((c) => <option key={c}>{c}</option>)}</select>
                      <select aria-label="Check method" className="field" value={r.checkMethod} onChange={(e) => upd({ checkMethod: e.target.value as CheckMethod })}>{METHODS.map((c) => <option key={c}>{c}</option>)}</select>
                      <select aria-label="Auto check" className="field" value={r.autoCheckKey ?? ""} onChange={(e) => upd({ autoCheckKey: (e.target.value || undefined) as AutoCheckKey | undefined })}>
                        <option value="">No auto check</option>
                        {AUTO_KEYS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                      </select>
                    </div>
                  </div>
                </Row>
              </li>
            );
          })}
        </ol>
      </Card>

      <Card title="7. Setup grading">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Bonus components needed for A+" hint="A+ = all Required present and at least this many Bonus">{(id) => <input id={id} type="number" min={0} className="field" value={draft.grading.bonusForAPlus} onChange={(e) => set({ grading: { ...draft.grading, bonusForAPlus: num(e.target.value) } })} />}</Field>
          <Field label="Required components that may be missing for B" hint="More missing than this grades C">{(id) => <input id={id} type="number" min={0} className="field" value={draft.grading.maxMissingForB} onChange={(e) => set({ grading: { ...draft.grading, maxMissingForB: num(e.target.value) } })} />}</Field>
        </div>
      </Card>

      <Card title="Version history">
        <ul className="flex flex-col gap-1 text-sm">
          {history.map((v) => (
            <li key={v.id} className="flex justify-between border-b border-line/60 py-1 last:border-0">
              <span>v{v.version}{v.id === current.id && <span className="ml-2 text-xs text-accent">current</span>}</span>
              <span className="text-xs text-muted">effective {v.effectiveFrom} · {usedBy(v.id)} trades</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

export default function BlueprintPage() {
  return <Suspense><BlueprintInner /></Suspense>;
}
