"use client";

import clsx from "clsx";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, CircleCheck, NotebookPen, PartyPopper, Pencil } from "lucide-react";
import { useApp } from "@/lib/store";
import { moveTradeToVersion, needsTopgUpgrade } from "@/lib/playbook";
import { repo } from "@/lib/db";
import { tradeCode } from "@/lib/factory";
import { modelLabel } from "@/lib/grading";
import { todayIst } from "@/lib/time";
import { fmtMoney, fmtR } from "@/lib/calc";
import type { Trade } from "@/lib/types";
import type { DraftShot } from "@/components/Screenshots";
import { TradeForm } from "@/components/TradeForm";
import { Button, Coin, Empty, Segmented, Tag } from "@/components/ui";
import { shortDate } from "@/components/charts";

type Queue = "pending" | "done" | "all";

function MiniRing({ pct }: { pct: number }) {
  const r = 13;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative grid h-9 w-9 shrink-0 place-items-center" title={`Journal ${pct}% complete`}>
      <svg viewBox="0 0 32 32" className="absolute inset-0 h-9 w-9 -rotate-90" aria-hidden>
        <circle cx="16" cy="16" r={r} fill="none" strokeWidth="3" className="stroke-line" />
        <circle cx="16" cy="16" r={r} fill="none" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} className={pct >= 100 ? "stroke-accent" : "stroke-warn"} />
      </svg>
      {pct >= 100 ? <Check className="h-3.5 w-3.5 text-accent" /> : <span className="text-[10px] font-bold tabular-nums">{pct}</span>}
    </span>
  );
}

function QueueRow({ t, active, currency, model }: { t: Trade; active: boolean; currency?: string; model?: string }) {
  const missed = t.entryType === "missed";
  const pnl = Number(t.pnl ?? 0);
  return (
    <Link href={`/journal?id=${t.id}`} scroll={false} aria-current={active ? "page" : undefined}
      className={clsx("flex items-center gap-3 rounded-xl border px-3 py-2.5 transition", active ? "border-accent bg-accent/10" : "border-transparent hover:border-line hover:bg-panel-2/60")}>
      <MiniRing pct={t.completenessPct} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="font-semibold">{t.instrument}</span>
          <span className={clsx("text-[11px] font-semibold uppercase", t.direction === "long" ? "text-accent" : "text-loss")}>{t.direction}</span>
          {missed && <Tag>Missed</Tag>}
          <span className={clsx("ml-auto text-sm font-bold tabular-nums", missed ? "text-muted" : t.status === "open" ? "text-ink" : pnl > 0 ? "text-profit" : pnl < 0 ? "text-loss" : "")}>
            {missed ? fmtR(t.hypotheticalR) : t.status === "open" ? "Open" : fmtMoney(t.pnl, currency)}
          </span>
        </div>
        <div className="mt-0.5 truncate text-xs text-muted">{model ?? "No model"} · {t.session} · {tradeCode(t.seq)}</div>
      </div>
    </Link>
  );
}

function dayLabel(date: string, today: string) {
  if (date === today) return "Today";
  const y = new Date(`${today}T00:00:00Z`);
  y.setUTCDate(y.getUTCDate() - 1);
  if (date === y.toISOString().slice(0, 10)) return "Yesterday";
  return shortDate(date);
}

function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub: string; tone?: "warn" | "accent" }) {
  return (
    <div className="min-w-0 bg-panel p-4 sm:p-5">
      <div className="label">{label}</div>
      <div className={clsx("mt-1 truncate text-2xl font-bold tabular-nums", tone === "warn" && "text-warn", tone === "accent" && "text-accent")}>{value}</div>
      <div className="mt-0.5 truncate text-xs text-muted">{sub}</div>
    </div>
  );
}

function JournalInner() {
  const { trades, account, versions, current } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get("id");
  const isNewTrade = params.get("new") === "1";
  const [queue, setQueue] = useState<Queue>("pending");
  const [shots, setShots] = useState<{ id: string; list: DraftShot[] }>();
  const rev = 0;
  const listOnly = params.get("list") === "1";

  const sorted = useMemo(() => [...trades].sort((a, b) => b.entryAtUtc.localeCompare(a.entryAtUtc)), [trades]);
  const pending = sorted.filter((t) => t.completenessPct < 100);
  const done = sorted.filter((t) => t.completenessPct >= 100);
  const list = queue === "pending" ? pending : queue === "done" ? done : sorted;
  const selected = trades.find((t) => t.id === id);
  const today = todayIst();
  const groups = useMemo(() => {
    const m = new Map<string, Trade[]>();
    for (const t of list) m.set(t.date, [...(m.get(t.date) ?? []), t]);
    return [...m.entries()];
  }, [list]);
  const upNext = pending.filter((t) => t.id !== id).slice(0, 4);
  const oldest = pending[pending.length - 1];
  const oldestDays = oldest ? Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${oldest.date}T00:00:00Z`)) / 86400000)) : 0;
  const weekAgo = new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86400000).toISOString().slice(0, 10);
  const thisWeek = done.filter((t) => t.date >= weekAgo).length;
  const avgPending = pending.length ? Math.round(pending.reduce((a, t) => a + t.completenessPct, 0) / pending.length) : 100;

  // With no trade picked, open the newest one still waiting for its journal.
  useEffect(() => {
    if (!id && !listOnly && pending[0]) router.replace(`/journal?id=${pending[0].id}`, { scroll: false });
  }, [id, listOnly, pending, router]);

  useEffect(() => {
    if (!id) return;
    let live = true;
    repo.listScreenshots(id).then((list) => live && setShots({ id, list }));
    return () => { live = false; };
  }, [id]);

  const ready = selected && shots?.id === selected.id;
  // A trade logged under the old SMT / Fib blueprint is journaled on the current TOPG one.
  const tradeVersion = selected ? versions.get(selected.versionId) : undefined;
  const moved = !!(selected && tradeVersion && current && tradeVersion.id !== current.id && needsTopgUpgrade(tradeVersion) && !needsTopgUpgrade(current));
  const initial = selected && moved ? moveTradeToVersion(selected, tradeVersion!, current!) : selected;

  return (
    <div className="flex flex-col gap-6">
      <div className={clsx("flex flex-wrap items-end gap-4", id && "hidden")}>
        <div className="mr-auto min-w-0">
          <div className="label">Step 2 of 3 · after every trade</div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Journal</h1>
          <p className="mt-2 text-sm text-muted">Result, rules, emotions and screenshots. Honest notes are what make the Analysis page useful.</p>
        </div>
        <Link href="/trades/new"><Button variant="primary"><NotebookPen />Add trade</Button></Link>
      </div>

      <section className={clsx("grid grid-cols-2 gap-px overflow-hidden rounded-[1.25rem] border border-line bg-line lg:grid-cols-4", id && "hidden")}>
        <Kpi label="To journal" value={pending.length} sub={pending.length ? "waiting in your queue" : "all caught up"} tone={pending.length ? "warn" : "accent"} />
        <Kpi label="Journaled" value={done.length} sub={`${thisWeek} in the last 7 days`} />
        <Kpi label="Queue progress" value={`${avgPending}%`} sub={pending.length ? "average of waiting trades" : "nothing waiting"} />
        <Kpi label="Oldest waiting" value={oldest ? (oldestDays === 0 ? "Today" : `${oldestDays}d`) : "—"} sub={oldest ? `${tradeCode(oldest.seq)} · ${shortDate(oldest.date)}` : "no backlog"} tone={oldestDays >= 3 ? "warn" : undefined} />
      </section>

      <div className={clsx("grid items-start gap-6", !id && "lg:grid-cols-[300px_minmax(0,1fr)]")}>
        <aside className={clsx("surface flex flex-col gap-3 p-3 lg:sticky lg:top-[112px] lg:max-h-[calc(100vh-8rem)]", id && "hidden")}>
          <Segmented<Queue> tone="neutral" label="Journal queue" value={queue} onChange={setQueue}
            options={[
              { value: "pending", label: <>To do <span className="text-xs opacity-60">{pending.length}</span></> },
              { value: "done", label: <>Done <span className="text-xs opacity-60">{done.length}</span></> },
              { value: "all", label: "All" },
            ]} />
          <div className="scroll-thin -mr-1 flex flex-col gap-3 overflow-y-auto pr-1">
            {list.length === 0 ? (
              <p className="px-2 py-6 text-center text-sm text-muted">{queue === "pending" ? "Nothing to journal. Nice work." : "No trades here yet."}</p>
            ) : groups.map(([date, ts]) => (
              <div key={date}>
                <div className="label sticky top-0 z-[1] bg-panel px-2 pb-1 pt-1">{dayLabel(date, today)}</div>
                <div className="flex flex-col gap-1">
                  {ts.map((t) => <QueueRow key={t.id} t={t} active={t.id === id} currency={account?.currency} model={modelLabel(versions.get(t.versionId), t.entryModelId)} />)}
                </div>
              </div>
            ))}
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          {id && <Link href="/journal?list=1" className="inline-flex items-center gap-1.5 self-start text-sm text-accent"><ArrowLeft className="h-4 w-4" />Journal queue{pending.length ? ` · ${pending.length} waiting` : ""}</Link>}

          {isNewTrade && selected && (
            <div role="status" className="flex flex-wrap items-center gap-3 rounded-2xl border border-accent/30 bg-accent/10 p-4 text-sm">
              <CircleCheck className="h-5 w-5 shrink-0 text-accent" />
              <p className="mr-auto"><strong>Step 1 saved: {tradeCode(selected.seq)}.</strong> Now the journal: result, rules, emotions and screenshots. Or do it later: it waits here in your queue.</p>
              <Link href="/trades"><Button size="sm">Later</Button></Link>
            </div>
          )}
          {moved && (
            <div role="status" className="flex items-center gap-3 rounded-2xl border border-accent/30 bg-accent/10 p-4 text-sm">
              <CircleCheck className="h-5 w-5 shrink-0 text-accent" />
              <p>This trade was logged on the old SMT blueprint. It&apos;s shown with your TOPG checklist and entry models; saving moves it over.</p>
            </div>
          )}
          {!id && listOnly && pending.length > 0 && <div className="hidden lg:block"><Empty>Pick a trade from the list to journal it.</Empty></div>}
          {!id && trades.length > 0 && pending.length === 0 && (
            <Empty>
              <PartyPopper className="mx-auto mb-3 h-10 w-10 text-accent" strokeWidth={1.4} />
              <p className="mb-1 text-lg font-semibold text-ink">Every trade is journaled</p>
              <p className="mb-5">Pick any trade from the list to review it again.</p>
              <Link href="/trades/new"><Button variant="primary">Add a trade</Button></Link>
            </Empty>
          )}
          {trades.length === 0 && (
            <Empty>
              <p className="mb-2 text-lg font-semibold text-ink">No trades to journal yet</p>
              <p className="mb-5">Add a trade first. It takes under a minute; the journal comes after.</p>
              <Link href="/trades/new"><Button variant="primary">Add your first trade</Button></Link>
            </Empty>
          )}
          {id && !selected && trades.length > 0 && <Empty>Trade not found.</Empty>}

          {ready && (
            <TradeForm
              key={`${selected.id}:${rev}:${initial!.versionId}`}
              initial={initial!}
              initialShots={shots.list}
              isNew={false}
              mode="journal"
              headerExtra={<Link href={`/trades/edit?id=${selected.id}`}><Button type="button" size="sm"><Pencil />Edit trade</Button></Link>}
              onCancel={() => router.push("/trades")}
              onSaved={(tid) => router.push(`/journal/review?id=${tid}`)}
              railExtra={upNext.length > 0 && (
                <div className="border-t border-line pt-4">
                  <div className="label mb-2 flex items-center justify-between">Up next <Link href="/journal?list=1" className="normal-case tracking-normal text-accent">See all</Link></div>
                  <div className="flex flex-col gap-1">
                    {upNext.map((t) => <QueueRow key={t.id} t={t} active={false} currency={account?.currency} model={modelLabel(versions.get(t.versionId), t.entryModelId)} />)}
                  </div>
                </div>
              )}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default function JournalPage() {
  return <Suspense><JournalInner /></Suspense>;
}
