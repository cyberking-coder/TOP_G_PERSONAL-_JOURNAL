"use client";

import clsx from "clsx";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CircleCheck, NotebookPen, PartyPopper, Pencil } from "lucide-react";
import { useApp } from "@/lib/store";
import { moveTradeToVersion, needsTopgUpgrade } from "@/lib/playbook";
import { repo } from "@/lib/db";
import { tradeCode } from "@/lib/factory";
import { fmtMoney, fmtR } from "@/lib/calc";
import type { Trade } from "@/lib/types";
import type { DraftShot } from "@/components/Screenshots";
import { TradeForm } from "@/components/TradeForm";
import { Button, Coin, Empty, Segmented, Tag } from "@/components/ui";
import { shortDate } from "@/components/charts";

type Queue = "pending" | "done" | "all";

function QueueRow({ t, active, currency }: { t: Trade; active: boolean; currency?: string }) {
  const missed = t.entryType === "missed";
  const pnl = Number(t.pnl ?? 0);
  return (
    <Link href={`/journal?id=${t.id}`} scroll={false} aria-current={active ? "page" : undefined}
      className={clsx("flex flex-col gap-2 rounded-2xl border px-4 py-3 transition", active ? "border-accent bg-accent/10" : "border-line bg-panel-2/60 hover:border-faint")}>
      <div className="flex items-center gap-2">
        <Coin size={18} />
        <span className="font-semibold">{t.instrument}</span>
        <Tag tone={t.direction === "long" ? "accent" : "loss"} className="uppercase">{t.direction}</Tag>
        {missed && <Tag>Missed</Tag>}
        <span className={clsx("ml-auto text-sm font-bold tabular-nums", missed ? "text-muted" : t.status === "open" ? "text-ink" : pnl > 0 ? "text-profit" : pnl < 0 ? "text-loss" : "")}>
          {missed ? fmtR(t.hypotheticalR) : t.status === "open" ? "Open" : fmtMoney(t.pnl, currency)}
        </span>
      </div>
      <div className="flex items-center gap-2 text-xs text-muted">
        <span>{tradeCode(t.seq)} · {shortDate(t.date)} · {t.session}</span>
        <span className={clsx("ml-auto font-semibold", t.completenessPct >= 100 ? "text-accent" : "text-warn")}>{t.completenessPct}%</span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-panel-3"><div className={clsx("h-full rounded-full", t.completenessPct >= 100 ? "bg-accent" : "bg-warn")} style={{ width: `${t.completenessPct}%` }} /></div>
    </Link>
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
      <div className="flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <h1 className="text-3xl font-bold tracking-tight">Journal</h1>
          <div className="mt-3 flex items-start gap-2 text-[15px] text-muted">
            <i className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-warn" />
            <span>{pending.length} trade{pending.length === 1 ? "" : "s"} waiting · {done.length} journaled</span>
          </div>
        </div>
        <Link href="/trades/new"><Button variant="primary"><NotebookPen />Add trade</Button></Link>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className={clsx("surface flex flex-col gap-3 p-4 lg:sticky lg:top-[112px] lg:max-h-[calc(100vh-8rem)]", id && "hidden lg:flex")}>
          <Segmented<Queue> tone="neutral" label="Journal queue" value={queue} onChange={setQueue}
            options={[
              { value: "pending", label: <>To do <span className="text-xs opacity-60">{pending.length}</span></> },
              { value: "done", label: <>Done <span className="text-xs opacity-60">{done.length}</span></> },
              { value: "all", label: "All" },
            ]} />
          <div className="scroll-thin -mr-2 flex flex-col gap-2 overflow-y-auto pr-2">
            {list.length === 0 ? (
              <p className="px-2 py-6 text-center text-sm text-muted">{queue === "pending" ? "Nothing to journal. Nice work." : "No trades here yet."}</p>
            ) : list.map((t) => <QueueRow key={t.id} t={t} active={t.id === id} currency={account?.currency} />)}
          </div>
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          {id && <Link href="/journal?list=1" className="inline-flex items-center gap-1.5 text-sm text-accent lg:hidden"><ArrowLeft className="h-4 w-4" />All trades to journal</Link>}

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
