"use client";

import { modelIds, modelLabel } from "@/lib/grading";
import clsx from "clsx";
import Link from "next/link";
import { Fragment, Suspense, useEffect, useMemo, useState } from "react";
import { Award, ChevronRight, CircleCheck, Download, EyeOff, Filter, NotebookPen, Pencil, Plus, Search, Share2, ShieldCheck, SlidersHorizontal, Target, TrendingDown, TrendingUp, Trash2, Trophy, Wallet } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/lib/store";
import { repo } from "@/lib/db";
import type { Badge, Grade, Trade } from "@/lib/types";
import { tradeCode } from "@/lib/factory";
import { fmtR, dec } from "@/lib/calc";
import { addDays, todayIst, utcIsoToIst } from "@/lib/time";
import { tradesToCsv, download } from "@/lib/csv";
import { kpis } from "@/lib/analytics";
import { Button, Coin, ComplianceBadge, Drawer, Empty, Pnl, Segmented, Tag, useBlobUrl } from "@/components/ui";
import { TradeDetail } from "@/components/TradeDetail";

type Tab = "all" | "complete" | "pending" | "missed";
type Sort = "newest" | "oldest" | "best" | "worst" | "highR" | "lowComp";

function Thumb({ blob }: { blob?: Blob }) {
  const url = useBlobUrl(blob);
  return url ? <img src={url} alt="Before" className="h-14 w-24 rounded-lg border border-line object-cover" /> : <div className="grid h-14 w-24 place-items-center rounded-lg border border-dashed border-line text-[10px] text-muted">no chart</div>;
}

function TradesInner() {
  const { trades, versions, current, account, refresh } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const openId = params.get("open");
  const [thumbs, setThumbs] = useState<Map<string, Blob>>(new Map());
  const [tab, setTab] = useState<Tab>("all");
  const [range, setRange] = useState(params.get("range") ?? "all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<Sort>("newest");
  const [q, setQ] = useState(params.get("q") ?? "");
  const [expanded, setExpanded] = useState<string | null>(null);
  const urlQ = params.get("q");
  useEffect(() => {
    if (urlQ !== null) setQ(urlQ);
  }, [urlQ]);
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
      if (tab === "complete" && t.completenessPct < 100) return false;
      if (tab === "pending" && t.completenessPct >= 100) return false;
      if (tab === "missed" && t.entryType !== "missed") return false;
      if (start && t.date < start) return false;
      if (end && t.date > end) return false;
      if (f.session && t.session !== f.session) return false;
      if (f.model && !modelIds(t.entryModelId).includes(f.model)) return false;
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
    complete: trades.filter((t) => t.completenessPct >= 100).length,
    pending: trades.filter((t) => t.completenessPct < 100).length,
    missed: trades.filter((t) => t.entryType === "missed").length,
  };
  const activeFilters = Object.values(f).filter(Boolean).length;
  const opened = trades.find((t) => t.id === openId);
  const close = () => router.replace(q ? `/trades?q=${encodeURIComponent(q)}` : "/trades", { scroll: false });
  const sel = (key: keyof typeof f, label: string, opts: { value: string; label: string }[]) => (
    <label className="flex flex-col gap-1.5">
      <span className="label">{label}</span>
      <select className="field" value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
        <option value="">Any</option>
        {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );

  const pending = counts.pending;
  const fmtTime = (iso?: string) => {
    if (!iso) return "—";
    const d = new Date(iso);
    return d.toLocaleString("en-US", { timeZone: "Asia/Kolkata", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: true }).replace(",", "");
  };
  const del = async (t: Trade) => {
    if (!confirm(`Delete ${tradeCode(t.seq)} and its screenshots? This can't be undone.`)) return;
    await repo.deleteTrade(t.id);
    await refresh();
  };

  const k = kpis(filtered);
  const wins = filtered.filter((t) => Number(t.pnl ?? 0) > 0 && t.entryType !== "missed" && t.status === "closed").length;
  const losses = filtered.filter((t) => Number(t.pnl ?? 0) < 0 && t.entryType !== "missed" && t.status === "closed").length;
  const num = (v?: string) => (v ? Number(v).toLocaleString("en-US", { minimumFractionDigits: 2 }) : "—");
  const modelOf = (t: Trade) => modelLabel(versions.get(t.versionId), t.entryModelId);
  const JournalPill = ({ t }: { t: Trade }) => (
    <Link href={`/journal?id=${t.id}`} onClick={(e) => e.stopPropagation()}
      className={clsx("inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition", t.completenessPct >= 100 ? "border-accent/30 bg-accent/10 text-accent hover:bg-accent/15" : "border-warn/30 bg-warn/10 text-warn hover:bg-warn/15")}>
      {t.completenessPct >= 100 ? <CircleCheck className="h-3.5 w-3.5" /> : <NotebookPen className="h-3.5 w-3.5" />}
      {t.completenessPct >= 100 ? "Journaled" : `Journal ${t.completenessPct}%`}
    </Link>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <h1 className="text-3xl font-bold tracking-tight">Trades</h1>
          <div className="mt-3 flex items-start gap-2 text-[15px] text-muted">
            <i className="mt-[7px] h-2 w-2 shrink-0 rounded-full bg-accent" /><span>{current?.strategyName} v{current?.version} · {account?.name}</span>
          </div>
        </div>
        <Link href="/trades/new?type=missed"><Button variant="soft"><EyeOff />Missed setup</Button></Link>
        <Link href="/trades/new"><Button variant="primary"><Plus />Add trade</Button></Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        {[
          { l: "Net P&L", v: <Pnl value={k.totalPnl} currency={account?.currency} className="!text-2xl !font-bold" />, s: `${filtered.length} shown`, icon: <Wallet /> },
          { l: "Win rate", v: `${k.winRate.toFixed(0)}%`, s: `${wins}W · ${losses}L`, icon: <Trophy /> },
          { l: "Avg R", v: fmtR(k.expectancyR), s: k.avgRR !== undefined ? `planned 1:${k.avgRR.toFixed(1)}` : "planned —", icon: <Target /> },
          { l: "Compliance", v: `${k.compliance}%`, s: `${filtered.filter((t) => t.badge === "clean" && t.entryType !== "missed").length} clean`, icon: <ShieldCheck /> },
        ].map((x) => (
          <div key={x.l} className="surface flex items-center gap-3 p-4 sm:p-5">
            <span className="hidden h-11 w-11 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent sm:grid [&>svg]:h-5 [&>svg]:w-5">{x.icon}</span>
            <div className="min-w-0"><div className="label">{x.l}</div><div className="truncate text-2xl font-bold tabular-nums">{x.v}</div><div className="text-xs text-muted">{x.s}</div></div>
          </div>
        ))}
        <Link href="/journal" className={clsx("surface col-span-2 flex items-center gap-3 p-4 transition hover:!border-warn/50 sm:p-5 lg:col-span-1", pending > 0 && "!border-warn/30")}>
          <span className={clsx("grid h-11 w-11 shrink-0 place-items-center rounded-xl border", pending > 0 ? "border-warn/30 bg-warn/10 text-warn" : "border-accent/20 bg-accent/10 text-accent")}><NotebookPen className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1"><div className="label">To journal</div><div className="text-2xl font-bold tabular-nums">{pending}</div><div className="text-xs text-muted">{pending ? "Open the journal" : "All caught up"}</div></div>
          <ChevronRight className="h-4 w-4 text-muted" />
        </Link>
      </div>

      <section className="surface p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Segmented<Tab> className="!w-auto" tone="neutral" label="Trade status" value={tab} onChange={setTab}
            options={(["all", "complete", "pending", "missed"] as Tab[]).map((x) => ({ value: x, label: <>{x === "complete" ? "Journaled" : x === "pending" ? "To journal" : x === "missed" ? "Missed" : "All"} <span className="text-xs opacity-60">{counts[x]}</span></> }))} />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="relative">
              <span className="sr-only">Search trades</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input type="search" aria-label="Search trades list" placeholder="Search notes, tags, TG-0001…" className="h-10 w-56 rounded-xl border border-line bg-panel pl-10 pr-3 text-sm outline-none focus:border-accent" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <Button size="sm" variant={showFilters || activeFilters ? "soft" : "outline"} className="!h-10" onClick={() => setShowFilters((x) => !x)} aria-expanded={showFilters}>
              <Filter />Filters{activeFilters > 0 && <span className="rounded-md bg-accent px-1.5 text-[11px] text-white">{activeFilters}</span>}
            </Button>
            <label className="relative">
              <span className="sr-only">Sort</span>
              <SlidersHorizontal className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <select aria-label="Sort" className="h-10 appearance-none rounded-xl border border-line bg-panel pl-10 pr-4 text-sm outline-none hover:border-faint" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="best">Best P&amp;L</option>
                <option value="worst">Worst P&amp;L</option>
                <option value="highR">Highest R</option>
                <option value="lowComp">Lowest compliance</option>
              </select>
            </label>
            <Button size="sm" className="!h-10" onClick={() => download(`topg-trades-${todayIst()}.csv`, tradesToCsv(trades, versions))}><Download />CSV</Button>
          </div>
        </div>

        {showFilters && (
          <div className="mb-5 grid grid-cols-2 gap-3 rounded-2xl border border-line bg-panel-2/50 p-4 sm:grid-cols-3 lg:grid-cols-6">
            <label className="flex flex-col gap-1.5"><span className="label">Date range</span>
              <select className="field" value={range} onChange={(e) => setRange(e.target.value)}>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
                <option value="all">All time</option>
                <option value="custom">Custom</option>
              </select>
            </label>
            {range === "custom" && (
              <>
                <label className="flex flex-col gap-1.5"><span className="label">From</span><input type="date" className="field" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
                <label className="flex flex-col gap-1.5"><span className="label">To</span><input type="date" className="field" value={to} onChange={(e) => setTo(e.target.value)} /></label>
              </>
            )}
            {sel("session", "Session", allSessions.map((s) => ({ value: s, label: s })))}
            {sel("model", "Entry model", allModels.map((m) => ({ value: m.id, label: m.name })))}
            {sel("direction", "Direction", [{ value: "long", label: "Long" }, { value: "short", label: "Short" }])}
            {sel("outcome", "Outcome", [{ value: "win", label: "Win" }, { value: "loss", label: "Loss" }, { value: "be", label: "Breakeven" }])}
            {sel("badge", "Compliance", [{ value: "clean", label: "Clean" }, { value: "minor", label: "Minor slips" }, { value: "broken", label: "Rules broken" }])}
            {sel("rule", "Rule broken", allRules.map((r) => ({ value: r.id, label: `#${r.number} ${r.text}` })))}
            {sel("component", "Component", allComponents.map((c) => ({ value: c.id, label: c.name })))}
            {sel("grade", "Setup grade", ["A+", "A", "B", "C"].map((g) => ({ value: g, label: g })))}
            {sel("emotion", "Emotion", allEmotions.map((e) => ({ value: e, label: e })))}
            {sel("version", "Blueprint", allVersions.map((x) => ({ value: x.id, label: `v${x.version}` })))}
            {activeFilters > 0 && <div className="flex items-end"><Button variant="ghost" onClick={() => setF({ session: "", model: "", direction: "", outcome: "", badge: "", rule: "", component: "", grade: "", emotion: "", version: "" })}>Clear filters</Button></div>}
          </div>
        )}

        {filtered.length === 0 ? (
          <Empty>{trades.length === 0 ? <>No trades yet. <Link href="/trades/new" className="text-accent underline">Add your first trade</Link>.</> : "No trades match these filters."}</Empty>
        ) : (
          <>
            {/* Phones: cards */}
            <ul className="flex flex-col gap-3 md:hidden">
              {filtered.map((t) => {
                const missed = t.entryType === "missed";
                return (
                  <li key={t.id}>
                    <div role="button" tabIndex={0} onClick={() => router.replace(`/trades?open=${t.id}`, { scroll: false })} onKeyDown={(e) => e.key === "Enter" && router.replace(`/trades?open=${t.id}`, { scroll: false })}
                      className="flex flex-col gap-3 rounded-2xl border border-line bg-panel-2/60 p-4">
                      <div className="flex items-center gap-2">
                        <Coin size={22} />
                        <span className="font-bold">{t.instrument}</span>
                        <Tag tone={t.direction === "long" ? "accent" : "loss"} className="uppercase">{t.direction}</Tag>
                        {missed && <Tag>Missed</Tag>}
                        <span className="ml-auto">{missed ? <span className="font-bold text-muted">{fmtR(t.hypotheticalR)}</span> : t.status === "open" ? <Tag tone="accent">Open</Tag> : <Pnl value={t.pnl} currency={account?.currency} className="!text-lg !font-bold" />}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                        <span>{tradeCode(t.seq)}</span><span>·</span><span>{fmtTime(t.entryAtUtc)}</span><span>·</span><span>{t.session}</span>
                        {modelOf(t) && <><span>·</span><span>{modelOf(t)}</span></>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <ComplianceBadge badge={t.badge} pct={t.compliancePct} />
                        {t.setupGrade && <Tag tone="purple"><Award />{t.setupGrade}</Tag>}
                        <span className="ml-auto"><JournalPill t={t} /></span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Tablets and up: table */}
            <div className="scroll-thin hidden overflow-x-auto md:block">
              <table className="w-full min-w-[900px] text-left">
                <thead>
                  <tr className="border-b border-line">
                    <th className="w-8"></th>
                    {["Date", "Trade", "Model · grade", "Entry → Exit", "P&L", "Rules", "Journal", ""].map((h, i) => (
                      <th key={i} className="label px-2 py-3.5 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((t) => {
                    const missed = t.entryType === "missed";
                    const isOpen = expanded === t.id;
                    const size = Number(t.lots ?? 0) * Number(t.positions ?? 1);
                    return (
                      <Fragment key={t.id}>
                        <tr onClick={() => router.replace(`/trades?open=${t.id}`, { scroll: false })} className="cursor-pointer border-b border-line transition hover:bg-panel-2/50">
                          <td className="pl-1">
                            <button aria-label={isOpen ? "Collapse" : "Expand"} aria-expanded={isOpen} onClick={(e) => { e.stopPropagation(); setExpanded(isOpen ? null : t.id); }} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:text-ink">
                              <ChevronRight className={clsx("h-4 w-4 transition", isOpen && "rotate-90")} />
                            </button>
                          </td>
                          <td className="whitespace-nowrap px-2 py-3.5 text-sm">
                            <div className="font-medium">{fmtTime(t.entryAtUtc)}</div>
                            <div className="text-xs text-muted">{t.session}{t.exitAtUtc ? ` · closed ${fmtTime(t.exitAtUtc).split(" ").slice(-2).join(" ")}` : t.status === "open" && !missed ? " · open" : ""}</div>
                          </td>
                          <td className="px-2">
                            <div className="flex items-center gap-2.5">
                              <Coin size={22} />
                              <div>
                                <div className="flex items-center gap-1.5 font-bold">{t.instrument}
                                  <span className={clsx("inline-flex items-center text-xs font-semibold capitalize", t.direction === "long" ? "text-accent" : "text-loss")}>{t.direction === "long" ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}{t.direction}</span>
                                </div>
                                <div className="text-[11px] text-muted">{tradeCode(t.seq)}{missed ? " · missed" : t.entryType === "rule-break" ? " · rule-break" : ""}</div>
                              </div>
                            </div>
                          </td>
                          <td className="max-w-[180px] px-2 text-sm">
                            <div className="truncate" title={modelOf(t)}>{modelOf(t) ?? <span className="text-muted">—</span>}</div>
                            {t.setupGrade && <div className="mt-1"><Tag tone="purple"><Award />Grade {t.setupGrade}</Tag></div>}
                          </td>
                          <td className="whitespace-nowrap px-2 text-sm tabular-nums">
                            <div>{num(t.entryPrice)} <span className="text-muted">→</span> {num(missed ? t.hypotheticalExit : t.exitPrice)}</div>
                            <div className="text-[11px] text-muted">{size ? `${Number(size.toFixed(2))} lots` : "—"}</div>
                          </td>
                          <td className="px-2">
                            {missed ? <span className="font-bold text-muted">{fmtR(t.hypotheticalR)}</span> : t.status === "open" ? <Tag tone="accent">Open</Tag> : <Pnl value={t.pnl} currency={account?.currency} className="!text-base !font-bold" />}
                            {!missed && t.rRealized !== undefined && <div className="text-[11px] text-muted">{fmtR(t.rRealized)}</div>}
                          </td>
                          <td className="px-2"><ComplianceBadge badge={t.badge} pct={t.compliancePct} /></td>
                          <td className="px-2"><JournalPill t={t} /></td>
                          <td className="px-2" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-1">
                              <Link href={`/trades/edit?id=${t.id}`} aria-label={`Edit ${tradeCode(t.seq)}`} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-accent"><Pencil className="h-4 w-4" /></Link>
                              <Link href={`/trades/print?id=${t.id}`} target="_blank" aria-label={`Share ${tradeCode(t.seq)} as PDF`} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-panel-2 hover:text-accent"><Share2 className="h-4 w-4" /></Link>
                              <button onClick={() => del(t)} aria-label={`Delete ${tradeCode(t.seq)}`} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-loss/10 hover:text-loss"><Trash2 className="h-4 w-4" /></button>
                            </div>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="border-b border-line bg-panel-2/40">
                            <td></td>
                            <td colSpan={8} className="px-2 py-4">
                              <div className="flex flex-wrap items-center gap-5 text-sm">
                                <Thumb blob={thumbs.get(t.id)} />
                                <div><div className="label">SL / TP1</div><div className="mt-0.5 tabular-nums">{t.sl ?? "—"} / {t.tp1 ?? "—"}</div></div>
                                <div><div className="label">Planned R:R</div><div className="mt-0.5">{t.rPlanned !== undefined ? `1:${t.rPlanned}` : "—"}</div></div>
                                <div><div className="label">Rating</div><div className="mt-0.5">{t.rating !== undefined ? `${t.rating}/10` : "—"}</div></div>
                                <div><div className="label">Emotions</div><div className="mt-0.5">{[...new Set([...t.emotionsBefore, ...t.emotionsDuring, ...t.emotionsAfter])].join(", ") || "—"}</div></div>
                                {t.mistakes.length > 0 && <div className="flex flex-wrap gap-1">{t.mistakes.map((x) => <Tag key={x} tone="loss">{x}</Tag>)}</div>}
                                {t.tags.length > 0 && <div className="flex flex-wrap gap-1">{t.tags.map((x) => <Tag key={x}>{x}</Tag>)}</div>}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <Drawer open={!!opened} onClose={close} label="Trade detail">
        {opened && <TradeDetail trade={opened} version={versions.get(opened.versionId)!} onClose={close} onDeleted={close} />}
      </Drawer>
    </div>
  );
}

export default function TradesPage() {
  return <Suspense><TradesInner /></Suspense>;
}
