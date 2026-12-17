"use client";

import clsx from "clsx";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/lib/store";
import { repo } from "@/lib/db";
import type { Badge, Grade, Trade } from "@/lib/types";
import { tradeCode } from "@/lib/factory";
import { fmtR, dec } from "@/lib/calc";
import { addDays, todayIst, utcIsoToIst } from "@/lib/time";
import { tradesToCsv, download } from "@/lib/csv";
import { Button, ComplianceBadge, Drawer, Empty, GradeChip, Pnl, useBlobUrl } from "@/components/ui";
import { TradeDetail } from "@/components/TradeDetail";

type Tab = "all" | "complete" | "pending" | "missed";
type Sort = "newest" | "oldest" | "best" | "worst" | "highR" | "lowComp";

function Thumb({ blob }: { blob?: Blob }) {
  const url = useBlobUrl(blob);
  return url ? <img src={url} alt="Before" className="h-12 w-20 rounded border border-line object-cover" /> : <div className="grid h-12 w-20 place-items-center rounded border border-dashed border-line text-[10px] text-muted">no chart</div>;
}

function JournalInner() {
  const { trades, versions, current, account } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const openId = params.get("open");
  const [thumbs, setThumbs] = useState<Map<string, Blob>>(new Map());
  const [tab, setTab] = useState<Tab>("all");
  const [range, setRange] = useState(params.get("range") ?? "all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<Sort>("newest");
  const [q, setQ] = useState("");
  const [f, setF] = useState({ session: "", model: "", direction: "", outcome: "", badge: "", rule: "", component: "", grade: "", emotion: "", version: "" });
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    repo.listBeforeThumbs().then(setThumbs);
  }, [trades]);

  const v = current!;
  const allSessions = [...new Set([...v.sessions.map((s) => s.name), ...trades.map((t) => t.session)])];
  const allEmotions = [...new Set(trades.flatMap((t) => [...t.emotionsBefore, ...t.emotionsDuring, ...t.emotionsAfter]))];
  const allVersions = [...versions.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const allRules = allVersions.flatMap((x) => x.rules).filter((r, i, a) => a.findIndex((y) => y.id === r.id) === i);
  const allComponents = allVersions.flatMap((x) => x.components).filter((c, i, a) => a.findIndex((y) => y.id === c.id) === i);
  const allModels = allVersions.flatMap((x) => x.entryModels).filter((c, i, a) => a.findIndex((y) => y.id === c.id) === i);

  const filtered = useMemo(() => {
    const today = todayIst();
    const start = range === "7" ? addDays(today, -6) : range === "30" ? addDays(today, -29) : range === "90" ? addDays(today, -89) : range === "custom" ? from : "";
    const end = range === "custom" ? to : "";
    const needle = q.trim().toLowerCase();
    const outcome = (t: Trade) => {
      const p = dec(t.pnl);
      if (!p) return "";
      return p.gt(0) ? "win" : p.lt(0) ? "loss" : "be";
    };
    let out = trades.filter((t) => {
      if (tab === "complete" && !(t.completenessPct >= 100 && t.entryType !== "missed")) return false;
      if (tab === "pending" && !(t.completenessPct < 100 && t.entryType !== "missed")) return false;
      if (tab === "missed" && t.entryType !== "missed") return false;
      if (start && t.date < start) return false;
      if (end && t.date > end) return false;
      if (f.session && t.session !== f.session) return false;
      if (f.model && t.entryModelId !== f.model) return false;
      if (f.direction && t.direction !== f.direction) return false;
      if (f.outcome && outcome(t) !== f.outcome) return false;
      if (f.badge && t.badge !== (f.badge as Badge)) return false;
      if (f.rule && !t.ruleChecks.some((c) => c.ruleId === f.rule && c.result === "broken")) return false;
      if (f.component && !t.componentIds.includes(f.component)) return false;
      if (f.grade && t.setupGrade !== (f.grade as Grade)) return false;
      if (f.emotion && ![...t.emotionsBefore, ...t.emotionsDuring, ...t.emotionsAfter].includes(f.emotion)) return false;
      if (f.version && t.versionId !== f.version) return false;
      if (needle) {
        const hay = [t.setupNotes, t.preAnalysis, t.postReview, t.lessons, t.missedReason, ...t.tags, ...t.mistakes, ...t.emotionsBefore, ...t.emotionsDuring, ...t.emotionsAfter, ...t.ruleChecks.map((c) => c.reason), tradeCode(t.seq)].join(" ").toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
    const pnl = (t: Trade) => Number(t.pnl ?? (sort === "best" ? -Infinity : Infinity));
    out = out.sort((a, b) => {
      switch (sort) {
        case "oldest": return a.entryAtUtc.localeCompare(b.entryAtUtc);
        case "best": return pnl(b) - pnl(a);
        case "worst": return pnl(a) - pnl(b);
        case "highR": return (b.rRealized ?? b.hypotheticalR ?? -99) - (a.rRealized ?? a.hypotheticalR ?? -99);
        case "lowComp": return a.compliancePct - b.compliancePct;
        default: return b.entryAtUtc.localeCompare(a.entryAtUtc);
      }
    });
    return out;
  }, [trades, tab, range, from, to, f, q, sort]);

  const counts = {
    all: trades.length,
    complete: trades.filter((t) => t.completenessPct >= 100 && t.entryType !== "missed").length,
    pending: trades.filter((t) => t.completenessPct < 100 && t.entryType !== "missed").length,
    missed: trades.filter((t) => t.entryType === "missed").length,
  };
  const activeFilters = Object.values(f).filter(Boolean).length;
  const opened = trades.find((t) => t.id === openId);
  const close = () => router.replace("/journal", { scroll: false });
  const sel = (key: keyof typeof f, label: string, opts: { value: string; label: string }[]) => (
    <label className="flex flex-col gap-1 text-xs text-muted">
      {label}
      <select className="field" value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
        <option value="">Any</option>
        {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-bold">Journal</h1>
        <Button size="sm" onClick={() => download(`topg-trades-${todayIst()}.csv`, tradesToCsv(trades, versions))}>Export CSV</Button>
        <Link href="/trades/new?type=missed"><Button size="sm">+ Missed setup</Button></Link>
        <Link href="/trades/new"><Button size="sm" variant="primary">+ Add trade</Button></Link>
      </div>

      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-line">
        {(["all", "complete", "pending", "missed"] as Tab[]).map((x) => (
          <button key={x} role="tab" aria-selected={tab === x} onClick={() => setTab(x)}
            className={clsx("whitespace-nowrap border-b-2 px-3 py-2 text-sm capitalize", tab === x ? "border-accent font-semibold text-accent" : "border-transparent text-muted hover:text-ink")}>
            {x === "missed" ? "Missed setups" : x} <span className="text-xs opacity-70">{counts[x]}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <input aria-label="Search notes and tags" placeholder="Search notes and tags…" className="field !w-full sm:!w-64" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Date range" className="field !w-auto" value={range} onChange={(e) => setRange(e.target.value)}>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
          <option value="all">All time</option>
          <option value="custom">Custom</option>
        </select>
        {range === "custom" && (
          <>
            <input aria-label="From date" type="date" className="field !w-auto" value={from} onChange={(e) => setFrom(e.target.value)} />
            <input aria-label="To date" type="date" className="field !w-auto" value={to} onChange={(e) => setTo(e.target.value)} />
          </>
        )}
        <select aria-label="Sort" className="field !w-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="best">Best P&amp;L</option>
          <option value="worst">Worst P&amp;L</option>
          <option value="highR">Highest R</option>
          <option value="lowComp">Lowest compliance</option>
        </select>
        <Button size="md" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>Filters{activeFilters ? ` (${activeFilters})` : ""}</Button>
        {activeFilters > 0 && <Button variant="ghost" onClick={() => setF({ session: "", model: "", direction: "", outcome: "", badge: "", rule: "", component: "", grade: "", emotion: "", version: "" })}>Clear</Button>}
      </div>

      {showFilters && (
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-panel p-3 sm:grid-cols-3 lg:grid-cols-5">
          {sel("session", "Session", allSessions.map((s) => ({ value: s, label: s })))}
          {sel("model", "Entry model", allModels.map((m) => ({ value: m.id, label: m.name })))}
          {sel("direction", "Direction", [{ value: "long", label: "Long" }, { value: "short", label: "Short" }])}
          {sel("outcome", "Outcome", [{ value: "win", label: "Win" }, { value: "loss", label: "Loss" }, { value: "be", label: "Breakeven" }])}
          {sel("badge", "Compliance", [{ value: "clean", label: "Clean" }, { value: "minor", label: "Minor slips" }, { value: "broken", label: "Rules broken" }])}
          {sel("rule", "Rule broken", allRules.map((r) => ({ value: r.id, label: `#${r.number} ${r.text}` })))}
          {sel("component", "Component present", allComponents.map((c) => ({ value: c.id, label: c.name })))}
          {sel("grade", "Setup grade", ["A+", "A", "B", "C"].map((g) => ({ value: g, label: g })))}
          {sel("emotion", "Emotion tag", allEmotions.map((e) => ({ value: e, label: e })))}
          {sel("version", "Blueprint version", allVersions.map((x) => ({ value: x.id, label: `v${x.version}` })))}
        </div>
      )}

      {filtered.length === 0 ? (
        <Empty>{trades.length === 0 ? <>No trades yet. <Link href="/trades/new" className="text-accent underline">Add your first trade</Link>.</> : "No trades match these filters."}</Empty>
      ) : (
        <ul className="flex flex-col gap-2">
          {filtered.map((t) => {
            const tv = versions.get(t.versionId);
            const missed = t.entryType === "missed";
            return (
              <li key={t.id}>
                <button onClick={() => router.replace(`/journal?open=${t.id}`, { scroll: false })} className="flex w-full items-center gap-3 rounded-xl border border-line bg-panel p-2.5 text-left transition hover:border-accent">
                  <Thumb blob={thumbs.get(t.id)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                      <span className="font-semibold">{tradeCode(t.seq)}</span>
                      <span className={clsx("text-[11px] font-semibold uppercase", t.direction === "long" ? "text-profit" : "text-loss")}>{t.direction}</span>
                      <span className="text-xs text-muted">{t.date} {utcIsoToIst(t.entryAtUtc).time} · {t.session}</span>
                      {missed && <span className="rounded bg-panel-2 px-1.5 text-[10px] uppercase text-muted">missed</span>}
                      {t.entryType === "rule-break" && <span className="rounded bg-loss/15 px-1.5 text-[10px] uppercase text-loss">rule-break</span>}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span>{tv?.entryModels.find((m) => m.id === t.entryModelId)?.name ?? "No model"}</span>
                      <GradeChip grade={t.setupGrade} />
                      <ComplianceBadge badge={t.badge} pct={t.compliancePct} />
                      <span className={clsx(t.completenessPct < 100 && "text-warn")}>{t.completenessPct}% journaled</span>
                    </div>
                  </div>
                  <div className="text-right">
                    {missed ? <div className="text-sm font-semibold text-muted">{fmtR(t.hypotheticalR)}</div> : <Pnl value={t.pnl} currency={account?.currency} className="text-sm" />}
                    {!missed && <div className="text-xs text-muted">{t.status === "open" ? "open" : fmtR(t.rRealized)}</div>}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <Drawer open={!!opened} onClose={close} label="Trade detail">
        {opened && <TradeDetail trade={opened} version={versions.get(opened.versionId)!} onClose={close} onDeleted={close} />}
      </Drawer>
    </div>
  );
}

export default function JournalPage() {
  return <Suspense><JournalInner /></Suspense>;
}
