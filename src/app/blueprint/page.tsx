"use client";

import clsx from "clsx";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, BookOpen, Download, Clock, GitBranch, Image as ImageIcon, Layers, ListChecks, Plus, Puzzle, Save, Shield, Target, Trash2, Undo2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useApp } from "@/lib/store";
import type { AutoCheckKey, CheckMethod, ComponentType, RuleCategory, Severity, StrategyVersion } from "@/lib/types";
import { toExampleDataUrl } from "@/lib/images";
import { needsTopgUpgrade, topgUpgradeSummary, upgradeToTopg } from "@/lib/playbook";
import { modelsUsing } from "@/lib/grading";
import Link from "next/link";
import { todayIst } from "@/lib/time";
import { Button, Field, SectionLabel, Tag } from "@/components/ui";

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

const DRAFT_KEY = (id: string) => `topg-blueprint-draft:${id}`;
const SECTIONS = [
  ["profile", "Profile"], ["sessions", "Sessions"], ["components", "Components"], ["models", "Entry models"],
  ["risk", "Risk"], ["rules", "Rules"], ["grading", "Grading"], ["history", "History"],
] as const;
const SEV_TONE: Record<Severity, "loss" | "warn" | "muted"> = { Critical: "loss", Major: "warn", Minor: "muted" };
const TYPE_TONE: Record<ComponentType, "accent" | "purple" | "teal"> = { required: "accent", bonus: "purple", optional: "teal" };

function ImagePick({ value, onChange, label }: { value?: string; onChange: (v?: string) => void; label: string }) {
  return (
    <div className="flex items-center gap-3">
      {value ? (
        <img src={value} alt={label} className="h-14 w-24 rounded-lg border border-line object-cover" />
      ) : (
        <span className="grid h-14 w-24 place-items-center rounded-lg border border-dashed border-line text-faint"><ImageIcon className="h-5 w-5" /></span>
      )}
      <label className="cursor-pointer text-xs font-medium text-accent hover:brightness-125">
        {value ? "Replace" : "Add"} example image
        <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) try { onChange(await toExampleDataUrl(f)); } catch (err) { alert((err as Error).message); }
        }} />
      </label>
      {value && <button type="button" className="text-xs text-muted hover:text-loss" onClick={() => onChange(undefined)}>Remove</button>}
    </div>
  );
}

function Tile({ children, onRemove, className }: { children: ReactNode; onRemove: () => void; className?: string }) {
  return (
    <div className={clsx("relative rounded-2xl border border-line bg-panel-2/60 p-4", className)}>
      {children}
      <button type="button" aria-label="Remove" onClick={onRemove} className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-loss/10 hover:text-loss"><Trash2 className="h-4 w-4" /></button>
    </div>
  );
}

function Section({ id, icon, title, sub, action, children }: { id: string; icon: ReactNode; title: string; sub?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="surface scroll-mt-44 p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <SectionLabel icon={icon}>{title}</SectionLabel>
          {sub && <p className="-mt-1 text-xs text-muted">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function AddBtn({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return <Button size="sm" variant="soft" onClick={onClick}><Plus />{children}</Button>;
}

function BlueprintInner() {
  const { current, versions, trades, saveVersion } = useApp();
  const welcome = useSearchParams().get("welcome");
  const [draft, setDraft] = useState<StrategyVersion | undefined>(current);
  const [saved, setSaved] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [restored, setRestored] = useState(false);
  const loadedFor = useRef<string | undefined>(undefined);

  // Load the draft once per blueprint version (not on every data reload), and
  // bring back unsaved edits kept in this browser.
  useEffect(() => {
    if (!current || loadedFor.current === current.id) return;
    loadedFor.current = current.id;
    const kept = localStorage.getItem(DRAFT_KEY(current.id));
    if (kept) {
      try {
        setDraft(JSON.parse(kept));
        setRestored(true);
        return;
      } catch { /* ignore a corrupt draft */ }
    }
    setDraft(current);
    setRestored(false);
  }, [current]);

  const dirty = !!draft && !!current && JSON.stringify(draft) !== JSON.stringify(current);

  // Keep unsaved edits in this browser so a reload or a lost tab never loses them.
  useEffect(() => {
    if (!current || !draft || loadedFor.current !== current.id) return;
    if (dirty) localStorage.setItem(DRAFT_KEY(current.id), JSON.stringify(draft));
    else localStorage.removeItem(DRAFT_KEY(current.id));
  }, [draft, current, dirty]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  if (!draft || !current) return null;

  const set = (p: Partial<StrategyVersion>) => { setSaved(undefined); setDraft({ ...draft, ...p }); };
  const history = [...versions.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const usedBy = (id: string) => trades.filter((t) => t.versionId === id).length;
  const num = (v: string) => (v === "" ? 0 : Number(v));
  const nextVersion = bump(history[0]?.version ?? current.version);

  const discard = () => {
    localStorage.removeItem(DRAFT_KEY(current.id));
    setDraft(current);
    setRestored(false);
  };

  const save = async () => {
    if (draft.sessions.some((s) => !/^\d{2}:\d{2}$/.test(s.startIst) || !/^\d{2}:\d{2}$/.test(s.endIst))) return alert("Every session needs a start and end time.");
    if (draft.rules.some((r) => !r.text.trim())) return alert("Every rule needs some text.");
    const next: StrategyVersion = {
      ...draft,
      id: newId("v"),
      version: nextVersion,
      createdAt: new Date().toISOString(),
      effectiveFrom: draft.effectiveFrom || todayIst(),
      rules: draft.rules.map((r, i) => ({ ...r, number: i + 1 })),
    };
    setSaving(true);
    try {
      await saveVersion(next);
      localStorage.removeItem(DRAFT_KEY(current.id));
      setRestored(false);
      setSaved(`Saved as v${next.version}. Trades logged under earlier versions keep their original checklist.`);
    } catch (e) {
      alert(`Couldn't save the blueprint: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const pbCount = needsTopgUpgrade(draft) ? 1 : 0;
  const up = topgUpgradeSummary(draft);
  const pbSummary = `adds ${up.added} playbook item${up.added === 1 ? "" : "s"} and removes ${up.removed} that aren't in your TOPG list (SMT divergence, Fib levels, old entry models)`;
  const loadPlaybook = () => {
    set(upgradeToTopg(draft));
    setSaved(`Rebuilt around the TOPG playbook: ${pbSummary}. Your daily, session and risk rules are unchanged. Review, then save as v${nextVersion}.`);
  };

  const required = draft.components.filter((c) => c.type === "required").length;
  const critical = draft.rules.filter((r) => r.severity === "Critical").length;

  return (
    <div className={clsx("flex flex-col gap-6", dirty && "pb-24")}>
      <div className="flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <h1 className="text-3xl font-bold tracking-tight">Blueprint</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[15px] text-muted">
            <i className="h-2 w-2 rounded-full bg-accent" /> {current.strategyName} v{current.version} · effective {current.effectiveFrom}
            {dirty && <Tag tone="warn">Unsaved changes</Tag>}
          </div>
        </div>
        {pbCount > 0 && <Button variant="soft" onClick={loadPlaybook}><Download />Rebuild as TOPG</Button>}
        {dirty && <Button onClick={discard}><Undo2 />Discard</Button>}
        <Button variant="primary" disabled={!dirty || saving} onClick={save}><Save />{saving ? "Saving…" : `Save as v${nextVersion}`}</Button>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          ["Sessions", draft.sessions.length, `${draft.sessions.filter((x) => x.allowed).length} allowed`, <Clock key="c" />],
          ["Components", draft.components.length, `${required} required`, <Puzzle key="p" />],
          ["Entry models", draft.entryModels.length, "setups you trade", <Target key="t" />],
          ["Rules", draft.rules.length, `${critical} critical`, <ListChecks key="l" />],
        ].map(([l, v, sub, icon]) => (
          <div key={l as string} className="surface flex items-center gap-4 p-4 sm:p-5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent [&>svg]:h-5 [&>svg]:w-5">{icon}</span>
            <div><div className="label">{l}</div><div className="text-2xl font-bold">{v}</div><div className="text-xs text-muted">{sub}</div></div>
          </div>
        ))}
      </div>

      <nav aria-label="Blueprint sections" className="scroll-thin sticky top-[72px] z-10 -mx-3 flex gap-1.5 overflow-x-auto border-b border-line bg-bg/90 px-3 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:top-[88px] lg:mx-0 lg:px-0">
        {SECTIONS.map(([id, l]) => (
          <a key={id} href={`#${id}`} className="whitespace-nowrap rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-medium text-muted hover:border-accent hover:text-accent">{l}</a>
        ))}
      </nav>

      {pbCount > 0 && !dirty && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-accent/30 bg-accent/10 p-4 text-sm">
          <BookOpen className="h-5 w-5 shrink-0 text-accent" />
          <p className="mr-auto">Rebuild this blueprint around the TOPG <Link href="/playbook" className="font-semibold text-accent">playbook</Link>: it {pbSummary}. Your daily, session and risk rules stay as they are.</p>
          <Button size="sm" variant="primary" onClick={loadPlaybook}><Download />Rebuild as TOPG</Button>
        </div>
      )}
      {welcome && <div className="rounded-2xl border border-accent/30 bg-accent/10 p-4 text-sm">Your account is ready. This is the preloaded TOPG v1.0 draft: review the components, session windows and rules, then <a href="/" className="font-semibold text-accent">go to the dashboard</a>.</div>}
      {restored && dirty && <div role="status" className="rounded-2xl border border-warn/30 bg-warn/10 p-4 text-sm text-warn">We restored edits you hadn&apos;t saved yet. Save them as v{nextVersion}, or discard them.</div>}
      {saved && <div role="status" className="rounded-2xl border border-accent/30 bg-accent/10 p-4 text-sm text-accent">{saved}</div>}

      <Section id="profile" icon={<BookOpen />} title="Strategy profile">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Name">{(id) => <input id={id} className="field" value={draft.strategyName} onChange={(e) => set({ strategyName: e.target.value })} />}</Field>
          <Field label="Instruments (comma separated)">{(id) => <input id={id} className="field" value={draft.instruments.join(", ")} onChange={(e) => set({ instruments: e.target.value.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean) })} />}</Field>
          <Field label="Effective from">{(id) => <input id={id} type="date" className="field" value={draft.effectiveFrom} onChange={(e) => set({ effectiveFrom: e.target.value })} />}</Field>
          <Field label="Bias timeframe">{(id) => <input id={id} className="field" value={draft.biasTf} onChange={(e) => set({ biasTf: e.target.value })} />}</Field>
          <Field label="Entry timeframe">{(id) => <input id={id} className="field" value={draft.entryTf} onChange={(e) => set({ entryTf: e.target.value })} />}</Field>
          <div className="sm:col-span-2 lg:col-span-3">
            <Field label="Description">{(id) => <textarea id={id} rows={5} className="field" value={draft.description} onChange={(e) => set({ description: e.target.value })} />}</Field>
          </div>
        </div>
      </Section>

      <Section id="sessions" icon={<Clock />} title="Sessions and time windows" sub="IST. A window may wrap past midnight."
        action={<AddBtn onClick={() => set({ sessions: [...draft.sessions, { id: newId("s"), name: "New session", startIst: "00:00", endIst: "01:00", allowed: true }] })}>Window</AddBtn>}>
        <div className="grid gap-3 lg:grid-cols-3">
          {draft.sessions.map((s, i) => {
            const upd = (p: Partial<typeof s>) => set({ sessions: draft.sessions.map((x, j) => (j === i ? { ...x, ...p } : x)) });
            return (
              <Tile key={s.id} onRemove={() => set({ sessions: draft.sessions.filter((x) => x.id !== s.id) })} className={s.allowed ? "" : "border-loss/30"}>
                <div className="flex flex-col gap-3 pr-9">
                  <input aria-label="Session name" className="field font-semibold" value={s.name} onChange={(e) => upd({ name: e.target.value })} />
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1.5"><span className="label">Start</span><input aria-label="Start (IST)" type="time" className="field" value={s.startIst} onChange={(e) => upd({ startIst: e.target.value })} /></label>
                    <label className="flex flex-col gap-1.5"><span className="label">End</span><input aria-label="End (IST)" type="time" className="field" value={s.endIst} onChange={(e) => upd({ endIst: e.target.value })} /></label>
                  </div>
                  <div role="radiogroup" aria-label={`${s.name} allowed`} className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-panel p-1">
                    {[true, false].map((v) => (
                      <button key={String(v)} type="button" role="radio" aria-checked={s.allowed === v} onClick={() => upd({ allowed: v })}
                        className={clsx("h-9 rounded-lg text-sm font-semibold", s.allowed === v ? (v ? "bg-accent/20 text-accent" : "bg-loss/20 text-loss") : "text-muted hover:text-ink")}>
                        {v ? "Allowed" : "Blocked"}
                      </button>
                    ))}
                  </div>
                </div>
              </Tile>
            );
          })}
        </div>
      </Section>

      <Section id="components" icon={<Puzzle />} title="Components (confluences)" sub="Required items must all be present for a valid setup; Bonus items lift the grade. A setup's own level (QML, TJL, DB / DT…) and its weight only count on trades of the entry model that uses it."
        action={<AddBtn onClick={() => set({ components: [...draft.components, { id: newId("c"), name: "New component", description: "", type: "optional", weight: 2 }] })}>Component</AddBtn>}>
        <div className="grid gap-3 lg:grid-cols-2">
          {draft.components.map((c, i) => {
            const upd = (p: Partial<typeof c>) => set({ components: draft.components.map((x, j) => (j === i ? { ...x, ...p } : x)) });
            return (
              <Tile key={c.id} onRemove={() => set({ components: draft.components.filter((x) => x.id !== c.id), entryModels: draft.entryModels.map((m) => ({ ...m, requiredComponentIds: m.requiredComponentIds.filter((id) => id !== c.id) })) })}>
                <div className="flex flex-col gap-3 pr-9">
                  <div className="flex items-center gap-2">
                    <Tag tone={TYPE_TONE[c.type]} className="uppercase">{c.type}</Tag>
                    <span className="text-xs text-muted">Weight {c.weight}</span>
                    {(() => {
                      const used = modelsUsing(draft, c.id);
                      return c.type !== "required" && (
                        <span className="ml-auto truncate text-xs text-muted" title={used.join(", ")}>{used.length ? `Counts only on: ${used.join(", ")}` : "Counts on every setup"}</span>
                      );
                    })()}
                  </div>
                  <input aria-label="Component name" className="field font-semibold" value={c.name} onChange={(e) => upd({ name: e.target.value })} />
                  <textarea aria-label="Description" rows={2} className="field" value={c.description} onChange={(e) => upd({ description: e.target.value })} />
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1.5"><span className="label">Type</span>
                      <select aria-label="Type" className="field" value={c.type} onChange={(e) => upd({ type: e.target.value as ComponentType })}>
                        <option value="required">Required</option><option value="optional">Optional</option><option value="bonus">Bonus</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1.5"><span className="label">Weight (1–5)</span>
                      <input type="number" min={1} max={5} className="field" value={c.weight} onChange={(e) => upd({ weight: Math.min(5, Math.max(1, num(e.target.value))) })} />
                    </label>
                  </div>
                  <ImagePick label={c.name} value={c.exampleImage} onChange={(v) => upd({ exampleImage: v })} />
                </div>
              </Tile>
            );
          })}
        </div>
      </Section>

      <Section id="models" icon={<Target />} title="Entry models" sub="Tap the components each model needs. They count as Required when you pick the model."
        action={<AddBtn onClick={() => set({ entryModels: [...draft.entryModels, { id: newId("m"), name: "New model", description: "", requiredComponentIds: [] }] })}>Entry model</AddBtn>}>
        <div className="grid gap-3 lg:grid-cols-2">
          {draft.entryModels.map((m, i) => {
            const upd = (p: Partial<typeof m>) => set({ entryModels: draft.entryModels.map((x, j) => (j === i ? { ...x, ...p } : x)) });
            return (
              <Tile key={m.id} onRemove={() => set({ entryModels: draft.entryModels.filter((x) => x.id !== m.id) })}>
                <div className="flex flex-col gap-3 pr-9">
                  <input aria-label="Entry model name" className="field font-semibold" value={m.name} onChange={(e) => upd({ name: e.target.value })} />
                  <textarea aria-label="Description" rows={2} className="field" value={m.description} onChange={(e) => upd({ description: e.target.value })} />
                  <div>
                    <span className="label mb-2 block">Needs</span>
                    <div className="flex flex-wrap gap-1.5">
                      {draft.components.map((c) => {
                        const on = m.requiredComponentIds.includes(c.id);
                        return (
                          <button type="button" key={c.id} aria-pressed={on} onClick={() => upd({ requiredComponentIds: on ? m.requiredComponentIds.filter((x) => x !== c.id) : [...m.requiredComponentIds, c.id] })}
                            className={clsx("min-h-8 rounded-lg border px-2.5 text-xs font-medium transition", on ? "border-accent/50 bg-accent/15 text-accent" : "border-line bg-panel text-muted hover:text-ink")}>{c.name}</button>
                        );
                      })}
                    </div>
                  </div>
                  <ImagePick label={m.name} value={m.exampleImage} onChange={(v) => upd({ exampleImage: v })} />
                </div>
              </Tile>
            );
          })}
        </div>
      </Section>

      <Section id="risk" icon={<Shield />} title="Risk, SL and TP logic">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Default lot (per position)">{(id) => <input id={id} type="number" step="0.01" className="field" value={draft.defaultLot} onChange={(e) => set({ defaultLot: num(e.target.value) })} />}</Field>
          <Field label="Positions">{(id) => <input id={id} type="number" className="field" value={draft.defaultPositions} onChange={(e) => set({ defaultPositions: num(e.target.value) })} />}</Field>
          <Field label="Min R:R (1:x)">{(id) => <input id={id} type="number" step="0.1" className="field" value={draft.minRR} onChange={(e) => set({ minRR: num(e.target.value) })} />}</Field>
          <Field label="Max risk per trade (%)">{(id) => <input id={id} type="number" step="0.1" className="field" value={draft.maxRiskPct} onChange={(e) => set({ maxRiskPct: num(e.target.value) })} />}</Field>
          <Field label="Max trades per day">{(id) => <input id={id} type="number" className="field" value={draft.maxTradesPerDay} onChange={(e) => set({ maxTradesPerDay: num(e.target.value) })} />}</Field>
          <Field label="Max entries per session">{(id) => <input id={id} type="number" className="field" value={draft.maxEntriesPerSession} onChange={(e) => set({ maxEntriesPerSession: num(e.target.value) })} />}</Field>
          <Field label="Contract size (oz per lot)" hint="Used for P&L and risk; check your broker">{(id) => <input id={id} type="number" className="field" value={draft.contractSize} onChange={(e) => set({ contractSize: num(e.target.value) })} />}</Field>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="SL placement rule">{(id) => <textarea id={id} rows={3} className="field" value={draft.slRule} onChange={(e) => set({ slRule: e.target.value })} />}</Field>
          <Field label="TP placement rule">{(id) => <textarea id={id} rows={3} className="field" value={draft.tpRule} onChange={(e) => set({ tpRule: e.target.value })} />}</Field>
        </div>
      </Section>

      <Section id="rules" icon={<ListChecks />} title="Rules" sub="Shown every trading day before you can add a trade, and checked on every trade."
        action={<AddBtn onClick={() => set({ rules: [...draft.rules, { id: newId("r"), number: draft.rules.length + 1, text: "", category: "Process", severity: "Minor", checkMethod: "Manual" }] })}>Rule</AddBtn>}>
        <ol className="flex flex-col gap-3">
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
                <Tile onRemove={() => set({ rules: draft.rules.filter((x) => x.id !== r.id) })} className={r.severity === "Critical" ? "border-l-4 border-l-loss" : r.severity === "Major" ? "border-l-4 border-l-warn" : "border-l-4 border-l-faint"}>
                  <div className="flex flex-col gap-3 pr-9">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent/15 text-sm font-bold text-accent">{i + 1}</span>
                      <input aria-label={`Rule ${i + 1} text`} placeholder="Write the rule…" className="field" value={r.text} onChange={(e) => upd({ text: e.target.value })} />
                      <div className="flex flex-col">
                        <button type="button" aria-label="Move up" disabled={i === 0} className="text-muted hover:text-ink disabled:opacity-30" onClick={() => move(-1)}><ArrowUp className="h-4 w-4" /></button>
                        <button type="button" aria-label="Move down" disabled={i === draft.rules.length - 1} className="text-muted hover:text-ink disabled:opacity-30" onClick={() => move(1)}><ArrowDown className="h-4 w-4" /></button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <label className="flex flex-col gap-1.5"><span className="label">Category</span><select aria-label="Category" className="field" value={r.category} onChange={(e) => upd({ category: e.target.value as RuleCategory })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
                      <label className="flex flex-col gap-1.5"><span className="label">Severity</span><select aria-label="Severity" className={clsx("field font-semibold", r.severity === "Critical" ? "text-loss" : r.severity === "Major" ? "text-warn" : "")} value={r.severity} onChange={(e) => upd({ severity: e.target.value as Severity })}>{SEVERITIES.map((c) => <option key={c}>{c}</option>)}</select></label>
                      <label className="flex flex-col gap-1.5"><span className="label">Check method</span><select aria-label="Check method" className="field" value={r.checkMethod} onChange={(e) => upd({ checkMethod: e.target.value as CheckMethod })}>{METHODS.map((c) => <option key={c}>{c}</option>)}</select></label>
                      <label className="flex flex-col gap-1.5"><span className="label">Auto check</span>
                        <select aria-label="Auto check" className="field" value={r.autoCheckKey ?? ""} onChange={(e) => upd({ autoCheckKey: (e.target.value || undefined) as AutoCheckKey | undefined })}>
                          <option value="">No auto check</option>
                          {AUTO_KEYS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                        </select>
                      </label>
                    </div>
                    <div className="flex gap-1.5"><Tag tone={SEV_TONE[r.severity]} className="uppercase">{r.severity}</Tag><Tag>{r.category}</Tag>{r.autoCheckKey && <Tag tone="accent">Auto</Tag>}</div>
                  </div>
                </Tile>
              </li>
            );
          })}
        </ol>
      </Section>

      <Section id="grading" icon={<Layers />} title="Setup grading">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Bonus components needed for A+" hint="A+ = all Required present and at least this many Bonus">{(id) => <input id={id} type="number" min={0} className="field" value={draft.grading.bonusForAPlus} onChange={(e) => set({ grading: { ...draft.grading, bonusForAPlus: num(e.target.value) } })} />}</Field>
          <Field label="Required components that may be missing for B" hint="More missing than this grades C">{(id) => <input id={id} type="number" min={0} className="field" value={draft.grading.maxMissingForB} onChange={(e) => set({ grading: { ...draft.grading, maxMissingForB: num(e.target.value) } })} />}</Field>
        </div>
      </Section>

      <Section id="history" icon={<GitBranch />} title="Version history" sub="Each save creates a new version. Old trades keep the version they were logged under.">
        <div className="overflow-hidden rounded-2xl border border-line">
          {history.map((v) => (
            <div key={v.id} className="flex items-center gap-3 border-b border-line px-4 py-3 text-sm last:border-0">
              <span className="font-bold">v{v.version}</span>
              {v.id === current.id && <Tag tone="accent">Current</Tag>}
              <span className="ml-auto text-xs text-muted">effective {v.effectiveFrom}</span>
              <span className="w-20 text-right text-xs text-muted">{usedBy(v.id)} trade{usedBy(v.id) === 1 ? "" : "s"}</span>
            </div>
          ))}
        </div>
      </Section>

      {dirty && (
        <div className="no-print fixed inset-x-3 bottom-[84px] z-30 lg:bottom-6 lg:left-[324px] lg:right-12">
          <div className="mx-auto flex max-w-3xl items-center gap-3 rounded-2xl border border-warn/30 bg-panel/95 p-3 pl-5 shadow-2xl backdrop-blur">
            <span className="mr-auto text-sm"><strong className="whitespace-nowrap text-warn">Unsaved changes.</strong> <span className="hidden text-muted sm:inline">Kept in this browser until you save.</span></span>
            <Button size="sm" className="whitespace-nowrap" onClick={discard}><Undo2 />Discard</Button>
            <Button size="sm" variant="primary" className="whitespace-nowrap" disabled={saving} onClick={save}><Save />{saving ? "Saving…" : <><span className="sm:hidden">Save</span><span className="hidden sm:inline">Save as v{nextVersion}</span></>}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BlueprintPage() {
  return <Suspense><BlueprintInner /></Suspense>;
}
