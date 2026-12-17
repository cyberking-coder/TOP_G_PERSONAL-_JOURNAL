"use client";

import clsx from "clsx";
import Link from "next/link";
import { Fragment, Suspense, useEffect, useMemo, useState } from "react";
import { Award, ChevronRight, Download, EyeOff, Filter, Pencil, Plus, Share2, SlidersHorizontal, TrendingDown, TrendingUp, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/lib/store";
import { repo } from "@/lib/db";
import type { Badge, Grade, Trade } from "@/lib/types";
import { tradeCode } from "@/lib/factory";
import { fmtR, dec } from "@/lib/calc";
import { addDays, todayIst, utcIsoToIst } from "@/lib/time";
import { tradesToCsv, download } from "@/lib/csv";
import { Button, Coin, ComplianceBadge, Drawer, Empty, Pnl, Segmented, Tag, useBlobUrl } from "@/components/ui";
import { TradeDetail } from "@/components/TradeDetail";

type Tab = "all" | "complete" | "pending" | "missed";
type Sort = "newest" | "oldest" | "best" | "worst" | "highR" | "lowComp";

function Thumb({ blob }: { blob?: Blob }) {
  const url = useBlobUrl(blob);
  return url ? <img src={url} alt="Before" className="h-14 w-24 rounded-lg border border-line object-cover" /> : <div className="grid h-14 w-24 place-items-center rounded-lg border border-dashed border-line text-[10px] text-muted">no chart</div>;
}

function JournalInner() {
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
  const close = () => router.replace(q ? `/journal?q=${encodeURIComponent(q)}` : "/journal", { scroll: false });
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

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="mr-auto">
          <h1 className="text-3xl font-bold tracking-tight">Trades</h1>
          <div className="mt-3 flex items-center gap-2 text-[15px] text-muted">
            <i className="h-2 w-2 rounded-full bg-accent" /> {current?.strategyName} v{current?.version} · {account?.name}
          </div>
        </div>
        <Link href="/trades/new?type=missed"><Button variant="soft"><EyeOff />Missed Setup</Button></Link>
        <Link href="/trades/new"><Button variant="primary"><Plus />Add Trade</Button></Link>
      </div>

      <section className="surface p-4 sm:p-7">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <h2 className="mr-auto flex items-baseline gap-3 text-lg font-semibold">Trade History <span className="text-sm font-normal text-muted">{filtered.length} of {trades.length} trades</span></h2>
          <Button size="sm" variant={showFilters || activeFilters ? "soft" : "outline"} className="!h-11 !px-5 !text-[15px]" onClick={() => setShowFilters((x) => !x)} aria-expanded={showFilters}>
            <Filter />Filters{activeFilters > 0 && <i className="ml-1 h-1.5 w-1.5 rounded-full bg-accent" />}
          </Button>
          <label className="relative">
            <span className="sr-only">Sort</span>
            <SlidersHorizontal className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <select aria-label="Sort" className="h-11 appearance-none rounded-xl border border-line bg-panel pl-11 pr-5 text-[15px] outline-none hover:border-faint" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="best">Best P&amp;L</option>
              <option value="worst">Worst P&amp;L</option>
              <option value="highR">Highest R</option>
              <option value="lowComp">Lowest compliance</option>
            </select>
          </label>
          <Button size="sm" className="!h-11 !px-5 !text-[15px]" onClick={() => download(`topg-trades-${todayIst()}.csv`, tradesToCsv(trades, versions))}><Download />Export</Button>
        </div>

        {pending > 0 && (
          <button onClick={() => setTab("pending")} className="mb-5 w-full rounded-xl border border-accent/25 bg-accent/10 px-4 py-3 text-left text-[15px] text-ink/90">
            You have <strong className="font-bold text-ink">{pending} trade{pending === 1 ? "" : "s"} with an incomplete journal</strong>. Finish them to keep your compliance stats accurate.
          </button>
        )}

        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Segmented<Tab> className="!w-auto" tone="neutral" label="Trade status" value={tab} onChange={setTab}
            options={(["all", "complete", "pending", "missed"] as Tab[]).map((x) => ({ value: x, label: <>{x === "missed" ? "Missed" : x[0].toUpperCase() + x.slice(1)} <span className="text-xs opacity-60">{counts[x]}</span></> }))} />
          {q && <Tag tone="accent">Search: {q} <button aria-label="Clear search" onClick={() => setQ("")}>✕</button></Tag>}
        </div>

        {showFilters && (
          <div className="mb-5 grid grid-cols-2 gap-3 rounded-2xl border border-line bg-panel-2/50 p-4 sm:grid-cols-3 lg:grid-cols-6">
            <label className="col-span-2 flex flex-col gap-1.5"><span className="label">Search</span>
              <input placeholder="Notes, tags, TG-0001…" className="field" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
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
          <div className="scroll-thin -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[1060px] text-left">
              <thead>
                <tr className="border-b border-line">
                  <th className="w-8"></th>
                  {["Open / Close", "Symbol", "Type", "Entry", "Exit", "Size", "P&L", "Rules", "Grade", ""].map((h, i) => (
                    <th key={i} className="label px-3 py-4 font-medium tracking-[0.1em]"><span className={clsx(h && "border-r border-line pr-6")}>{h}</span></th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => {
                  const tv = versions.get(t.versionId);
                  const missed = t.entryType === "missed";
                  const isOpen = expanded === t.id;
                  const size = Number(t.lots ?? 0) * Number(t.positions ?? 1);
                  return (
                    <Fragment key={t.id}>
                      <tr onClick={() => router.replace(`/journal?open=${t.id}`, { scroll: false })} className="cursor-pointer border-b border-line transition hover:bg-panel-2/50">
                        <td className="pl-1">
                          <button aria-label={isOpen ? "Collapse" : "Expand"} aria-expanded={isOpen} onClick={(e) => { e.stopPropagation(); setExpanded(isOpen ? null : t.id); }} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:text-ink">
                            <ChevronRight className={clsx("h-4 w-4 transition", isOpen && "rotate-90")} />
                          </button>
                        </td>
                        <td className="px-3 py-4 text-sm">
                          <div className="grid grid-cols-[52px_1fr] gap-y-0.5 whitespace-nowrap">
                            <span className="text-muted">Open:</span><span className="text-ink/90">{fmtTime(t.entryAtUtc)}</span>
                            <span className="text-muted">Close:</span><span className="text-ink/90">{t.exitAtUtc ? fmtTime(t.exitAtUtc) : t.status === "open" ? "Open" : "—"}</span>
                          </div>
                        </td>
                        <td className="px-3">
                          <div className="flex items-center gap-3">
                            <Coin size={24} />
                            <div>
                              <div className="text-[15px] font-bold">{t.instrument}</div>
                              <div className="text-[11px] text-muted">{tradeCode(t.seq)} · {t.session}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3">
                          <div className="flex flex-col items-start gap-1">
                            <Tag tone={t.direction === "long" ? "accent" : "loss"} className="!px-2.5 !py-1 !text-[13px] capitalize">{t.direction === "long" ? <TrendingUp /> : <TrendingDown />}{t.direction}</Tag>
                            {missed && <Tag>Missed</Tag>}
                            {t.entryType === "rule-break" && <Tag tone="loss">Rule-break</Tag>}
                          </div>
                        </td>
                        <td className="px-3 text-[15px] tabular-nums">{t.entryPrice ? Number(t.entryPrice).toLocaleString("en-US", { minimumFractionDigits: 2 }) : "—"}</td>
                        <td className="px-3 text-[15px] tabular-nums">{(missed ? t.hypotheticalExit : t.exitPrice) ? Number(missed ? t.hypotheticalExit : t.exitPrice).toLocaleString("en-US", { minimumFractionDigits: 2 }) : "—"}</td>
                        <td className="px-3 text-[15px] tabular-nums">{size ? Number(size.toFixed(2)) : "—"}</td>
                        <td className="px-3">
                          {missed ? <span className="text-lg font-bold text-muted">{fmtR(t.hypotheticalR)}</span> : <Pnl value={t.pnl} currency={account?.currency} className="!text-xl !font-bold" />}
                          {!missed && t.rRealized !== undefined && <div className="text-[11px] text-muted">{fmtR(t.rRealized)}</div>}
                        </td>
                        <td className="px-3"><ComplianceBadge badge={t.badge} pct={t.compliancePct} /></td>
                        <td className="px-3">{t.setupGrade ? <Tag tone="purple" className="!px-2.5 !py-1 !text-[13px]"><Award />{t.setupGrade}</Tag> : <span className="text-muted">—</span>}</td>
                        <td className="px-3" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-3">
                            <Link href={`/trades/edit?id=${t.id}`} aria-label={`Edit ${tradeCode(t.seq)}`} className="text-accent/80 hover:text-accent"><Pencil className="h-4 w-4" /></Link>
                            <Link href={`/trades/print?id=${t.id}`} target="_blank" aria-label={`Share ${tradeCode(t.seq)} as PDF`} className="text-accent/80 hover:text-accent"><Share2 className="h-4 w-4" /></Link>
                            <button onClick={() => del(t)} aria-label={`Delete ${tradeCode(t.seq)}`} className="text-loss/80 hover:text-loss"><Trash2 className="h-4 w-4" /></button>
                          </div>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="border-b border-line bg-panel-2/40">
                          <td></td>
                          <td colSpan={10} className="px-3 py-4">
                            <div className="flex flex-wrap items-center gap-5 text-sm">
                              <Thumb blob={thumbs.get(t.id)} />
                              <div><div className="label">Entry model</div><div className="mt-0.5">{tv?.entryModels.find((m) => m.id === t.entryModelId)?.name ?? "No model"}</div></div>
                              <div><div className="label">SL / TP1</div><div className="mt-0.5 tabular-nums">{t.sl ?? "—"} / {t.tp1 ?? "—"}</div></div>
                              <div><div className="label">Planned R:R</div><div className="mt-0.5">{t.rPlanned !== undefined ? `1:${t.rPlanned}` : "—"}</div></div>
                              <div className="min-w-40"><div className="label">Journal</div><div className={clsx("mt-0.5", t.completenessPct < 100 && "text-warn")}>{t.completenessPct}% complete</div></div>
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
        )}
      </section>

      <Drawer open={!!opened} onClose={close} label="Trade detail">
        {opened && <TradeDetail trade={opened} version={versions.get(opened.versionId)!} onClose={close} onDeleted={close} />}
      </Drawer>
    </div>
  );
}

export default function JournalPage() {
  return <Suspense><JournalInner /></Suspense>;
}
