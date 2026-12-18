"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Compass, Layers, Scale, Search, ShieldCheck } from "lucide-react";
import { LESSONS, type Lesson } from "@/lib/playbook";
import { PriceDiagram } from "@/components/diagrams";
import { ConfirmationTable, KeyTable, MtfFinder } from "@/components/playbook-tools";
import { Button, SectionLabel, Tag } from "@/components/ui";

function matches(l: Lesson, q: string) {
  if (!q) return l.blocks;
  const s = q.toLowerCase();
  if (l.title.toLowerCase().includes(s)) return l.blocks;
  return l.blocks.filter((b) => [b.title, b.note ?? "", ...(b.points ?? []), ...(b.table?.rows.flat() ?? [])].some((x) => x.toLowerCase().includes(s)));
}

export default function PlaybookPage() {
  const [q, setQ] = useState("");
  const shown = useMemo(() => LESSONS.map((l) => ({ l, blocks: matches(l, q.trim()) })).filter((x) => x.blocks.length), [q]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <h1 className="text-3xl font-bold tracking-tight">Playbook</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[15px] text-muted">
            <i className="h-2 w-2 rounded-full bg-accent" /> TopG Forex course notes · {LESSONS.length} lessons
          </div>
        </div>
        <Link href="/blueprint#components"><Button><Layers />Use in blueprint</Button></Link>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <span className="sr-only">Search the playbook</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input type="search" className="field !pl-10" placeholder="Search: CHOCH, TJL, NFP, confirmation…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      <nav aria-label="Lessons" className="scroll-thin sticky top-[72px] z-10 -mx-3 flex gap-1.5 overflow-x-auto border-b border-line bg-bg/90 px-3 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:top-[88px] lg:mx-0 lg:px-0">
        {shown.map(({ l }) => (
          <a key={l.id} href={`#${l.id}`} className="whitespace-nowrap rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-medium text-muted hover:border-accent hover:text-accent">
            {l.n}. {l.title}
          </a>
        ))}
      </nav>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          {shown.length === 0 && <p className="surface p-6 text-sm text-muted">Nothing in the playbook matches “{q}”.</p>}
          {shown.map(({ l, blocks }) => (
            <section key={l.id} id={l.id} className="surface scroll-mt-44 p-5 sm:p-6">
              <div className="mb-5 flex items-start gap-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-lg font-bold text-accent">{l.n}</span>
                <div>
                  <h2 className="text-xl font-bold tracking-tight">{l.title}</h2>
                  <p className="text-sm text-muted">{l.summary}</p>
                </div>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {blocks.map((b) => (
                  <article key={b.title} className={`rounded-2xl border border-line bg-panel-2/60 p-4 ${b.diagram || b.table ? "lg:col-span-2" : ""}`}>
                    <h3 className="mb-2 font-semibold">{b.title}</h3>
                    <div className="flex flex-col gap-4">
                      <div>
                        {b.points && (
                          <ul className="space-y-1.5 text-sm text-ink/90">
                            {b.points.map((p) => <li key={p} className="flex gap-2"><span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />{p}</li>)}
                          </ul>
                        )}
                        {b.table && <KeyTable {...b.table} className="mt-3" />}
                        {b.note && <p className="mt-3 rounded-xl border border-warn/25 bg-warn/10 px-3 py-2 text-xs text-warn">{b.note}</p>}
                      </div>
                      {b.diagram && (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <figure className="flex flex-col gap-1.5">
                            <PriceDiagram kind={b.diagram} title={`${b.title}: bullish`} />
                            <figcaption><Tag tone="accent" dot>Bullish</Tag></figcaption>
                          </figure>
                          <figure className="flex flex-col gap-1.5">
                            <PriceDiagram kind={b.diagram} bearish title={`${b.title}: bearish`} />
                            <figcaption><Tag tone="loss" dot>Bearish</Tag></figcaption>
                          </figure>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="flex flex-col gap-6">
          <section className="surface p-5">
            <SectionLabel icon={<Compass />}>MTF condition finder</SectionLabel>
            <MtfFinder />
          </section>
          <section className="surface p-5">
            <SectionLabel icon={<ShieldCheck />}>Entry confirmation</SectionLabel>
            <ConfirmationTable />
            <p className="mt-2 text-xs text-muted">Never place a trade without it.</p>
          </section>
          <section className="surface p-5">
            <SectionLabel icon={<Scale />}>The two-trade day</SectionLabel>
            <ol className="space-y-2 text-sm">
              <li><strong>1st trade</strong> <span className="text-muted">A++ only.</span></li>
              <li><Tag tone="profit">Won</Tag> <span className="text-muted">Done for the day (your rule 1). The course would allow a 2nd trade risking 30% of the profit.</span></li>
              <li><Tag tone="loss">Lost</Tag> <span className="text-muted">2nd trade A++, half the lots.</span></li>
              <li className="font-semibold">After the 2nd trade: done for the day.</li>
              <li className="text-xs text-muted">London stays blocked in your blueprint; take both trades in your allowed sessions.</li>
            </ol>
            <p className="mt-3 text-xs text-muted">TP: buys at the last confirmed high, sells at the last confirmed low.</p>
          </section>
          <p className="flex items-start gap-2 px-1 text-xs text-faint"><BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0" />The Smart Money Concepts lecture is left out of these notes.</p>
        </aside>
      </div>
    </div>
  );
}
