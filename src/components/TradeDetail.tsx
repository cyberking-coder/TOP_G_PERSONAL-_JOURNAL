"use client";

import clsx from "clsx";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { Screenshot, StrategyVersion, Trade } from "@/lib/types";
import { repo } from "@/lib/db";
import { useApp } from "@/lib/store";
import { tradeCode } from "@/lib/factory";
import { fmtMoney, fmtR } from "@/lib/calc";
import { gradeSetup } from "@/lib/grading";
import { durationMinutes, formatDuration, utcIsoToIst } from "@/lib/time";
import { BeforeAfterViewer } from "./Screenshots";
import { NotebookPen, Award, BarChart3, BookOpen, FileDown, Pencil, PencilLine, Scale, Target, Trash2, TrendingDown, TrendingUp, X } from "lucide-react";
import { Button, Coin, ComplianceBadge, Tag, useBlobUrl } from "./ui";

const EXIT: Record<string, string> = { tp: "TP hit", sl: "SL hit", be: "Breakeven", manual: "Manual close", partial: "Partial then SL/TP" };
const ENTRY: Record<string, string> = { executed: "Executed", missed: "Missed setup", "rule-break": "Rule-break" };

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-line py-2 text-sm last:border-0">
      <span className="text-muted">{k}</span>
      <span className="text-right">{v ?? "—"}</span>
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="surface p-5 print:break-inside-avoid">
      <h3 className="label mb-3 !text-ink/85">{title}</h3>
      {children}
    </section>
  );
}

function Extra({ s }: { s: Screenshot }) {
  const url = useBlobUrl(s.image);
  return (
    <figure>
      {url && <img src={url} alt={s.label ?? "Extra"} className="rounded-lg border border-line" />}
      <figcaption className="mt-0.5 text-[11px] text-muted">{s.label}{s.caption ? ` · ${s.caption}` : ""}</figcaption>
    </figure>
  );
}

export function TradeDetail({ trade: t, version: v, onClose, onDeleted, printMode }: { trade: Trade; version: StrategyVersion; onClose?: () => void; onDeleted?: () => void; printMode?: boolean }) {
  const { account, refresh, trades } = useApp();
  const [shots, setShots] = useState<Screenshot[]>([]);
  useEffect(() => {
    repo.listScreenshots(t.id).then(setShots);
  }, [t.id, t.updatedAt]);

  const entry = utcIsoToIst(t.entryAtUtc);
  const exit = t.exitAtUtc ? utcIsoToIst(t.exitAtUtc) : undefined;
  const model = v.entryModels.find((m) => m.id === t.entryModelId);
  const grade = gradeSetup(v, t.componentIds, t.entryModelId);
  const missed = t.entryType === "missed";
  const before = shots.find((s) => s.slot === "before");
  const after = shots.find((s) => s.slot === "after");
  const extras = shots.filter((s) => s.slot === "extra");
  const checks = new Map(t.ruleChecks.map((c) => [c.ruleId, c]));

  const pnl = Number(t.pnl ?? 0);
  const held = durationMinutes(t.entryAtUtc, t.exitAtUtc);
  const move = t.entryPrice && t.exitPrice ? ((Number(t.exitPrice) - Number(t.entryPrice)) / Number(t.entryPrice)) * 100 * (t.direction === "long" ? 1 : -1) : undefined;
  const qty = t.lots ? Number((Number(t.lots) * Number(t.positions ?? 1)).toFixed(2)) : undefined;
  const fmtP = (x?: string) => (x ? Number(x).toLocaleString("en-US", { minimumFractionDigits: 2 }) : "—");
  const when = new Date(t.entryAtUtc).toLocaleString("en-US", { timeZone: "Asia/Kolkata", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: true });
  const journaled = [t.preAnalysis, t.postReview, t.lessons].filter((x) => x?.trim()).length;

  // Quality score out of 100: rules 40, setup grade 30, journal 20, rating 10.
  const gradePts = { "A+": 30, A: 24, B: 15, C: 5 }[t.setupGrade ?? "C"] ?? 0;
  const parts = [
    { k: "Rules", v: Math.round(t.compliancePct * 0.4), max: 40 },
    { k: "Setup", v: t.setupGrade ? gradePts : 0, max: 30 },
    { k: "Journal", v: Math.round(t.completenessPct * 0.2), max: 20 },
    { k: "Rating", v: t.rating ?? 0, max: 10 },
  ];
  const score = parts.reduce((x, p) => x + p.v, 0);
  const scoreTone = score >= 80 ? "accent" : score >= 60 ? "accent" : score >= 40 ? "warn" : "loss";

  const peers = trades.filter((x) => x.id !== t.id && x.entryType !== "missed" && x.status === "closed" && x.pnl !== undefined && (pnl >= 0 ? Number(x.pnl) > 0 : Number(x.pnl) < 0));
  const peerAvg = peers.length ? peers.reduce((a, x) => a + Number(x.pnl), 0) / peers.length : undefined;
  const holds = trades.map((x) => durationMinutes(x.entryAtUtc, x.exitAtUtc)).filter((x): x is number => x !== undefined);
  const avgHold = holds.length ? holds.reduce((a, b) => a + b, 0) / holds.length : undefined;
  const pctVs = (a?: number, b?: number) => (a === undefined || b === undefined || b === 0 ? undefined : ((a - b) / Math.abs(b)) * 100);
  const vsPnl = pctVs(pnl, peerAvg), vsHold = pctVs(held, avgHold);

  return (
    <div className="flex flex-col gap-4 p-3 sm:p-5">
      {/* Header */}
      <header className="surface flex flex-wrap items-center gap-4 p-5">
        <span className="grid h-16 w-16 place-items-center rounded-2xl border border-line bg-panel-2"><Coin size={38} /></span>
        <div className="mr-auto min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight">{t.instrument}</h2>
            {missed ? <Tag>Missed</Tag> : t.status === "open" ? <Tag tone="accent">Open</Tag> : pnl > 0 ? <Tag tone="accent">Winner</Tag> : pnl < 0 ? <Tag tone="loss">Loser</Tag> : <Tag>Breakeven</Tag>}
            <Tag tone={scoreTone}><Award />Score {score}</Tag>
            <ComplianceBadge badge={t.badge} pct={t.compliancePct} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted">
            <span className={clsx("inline-flex items-center gap-1 font-semibold capitalize", t.direction === "long" ? "text-accent" : "text-loss")}>{t.direction === "long" ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}{t.direction}</span>
            <span>•</span><span>{when}</span>
            {held !== undefined && <><span>•</span><span>Held {formatDuration(held)}</span></>}
            <span>•</span><span>{tradeCode(t.seq)} · {t.session}{t.sessionOverridden && " (overridden)"}</span>
          </div>
        </div>
        <div className={clsx("rounded-2xl border px-6 py-3 text-right", missed ? "border-line bg-panel-2" : pnl < 0 ? "border-loss/40 bg-loss/10" : "border-accent/40 bg-accent/10")}>
          <div className="label !text-[10px]">{missed ? "Hypothetical" : "Net P&L"}</div>
          <div className={clsx("text-3xl font-bold tabular-nums", missed ? "text-ink" : pnl < 0 ? "text-loss" : pnl > 0 ? "text-profit" : "text-ink")}>{missed ? fmtR(t.hypotheticalR) : fmtMoney(t.pnl, account?.currency)}</div>
          {!missed && t.rRealized !== undefined && <div className="text-xs text-muted">{fmtR(t.rRealized)}{t.points ? ` · ${t.points} pts` : ""}</div>}
        </div>
      </header>

      <div className="surface grid grid-cols-2 divide-x divide-y divide-line overflow-hidden sm:grid-cols-5 sm:divide-y-0">
        {[
          ["Entry price", fmtP(t.entryPrice)],
          ["Exit price", fmtP(missed ? t.hypotheticalExit : t.exitPrice)],
          ["Quantity", qty ?? "—"],
          ["Price move", move !== undefined ? <span className={move < 0 ? "text-loss" : "text-profit"}>{move >= 0 ? "+" : ""}{move.toFixed(2)}%</span> : "—"],
          ["Duration", formatDuration(held)],
        ].map(([k, v]) => (
          <div key={k as string} className="p-4 sm:p-5">
            <div className="label !text-[10px]">{k}</div>
            <div className="mt-1 text-xl font-bold tabular-nums">{v}</div>
          </div>
        ))}
      </div>

      {!printMode && (
        <div className="no-print flex flex-wrap justify-end gap-2">
          <Link href={`/journal?id=${t.id}`}><Button size="sm" variant="primary"><NotebookPen />Journal</Button></Link>
          <Link href={`/trades/edit?id=${t.id}`}><Button size="sm"><Pencil />Edit trade</Button></Link>
          <Link href={`/trades/print?id=${t.id}`} target="_blank"><Button size="sm"><FileDown />PDF</Button></Link>
          <Button size="sm" variant="danger" onClick={async () => {
            if (!confirm(`Delete ${tradeCode(t.seq)} and its screenshots? This can't be undone.`)) return;
            await repo.deleteTrade(t.id);
            await refresh();
            onDeleted?.();
          }}><Trash2 />Delete</Button>
          {onClose && <Button size="sm" onClick={onClose} aria-label="Close"><X />Close</Button>}
        </div>
      )}

      <section className="surface overflow-hidden print:break-inside-avoid">
        <div className="flex items-center gap-2 border-b border-line px-5 py-4">
          <BarChart3 className="h-4 w-4 text-accent" /><span className="font-semibold">Chart Review</span><span className="text-sm text-muted">Before &amp; after screenshots</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
          <div className="flex items-center gap-2.5"><Coin size={26} /><span className="text-lg font-bold">{t.instrument}</span><Tag tone={t.direction === "long" ? "accent" : "loss"} dot className="rounded-full uppercase">{t.direction}</Tag></div>
          <div><div className="label !text-[10px]">Entry</div><div className="font-semibold tabular-nums">{fmtP(t.entryPrice)}</div></div>
          <div><div className="label !text-[10px]">Exit</div><div className="font-semibold tabular-nums">{fmtP(missed ? t.hypotheticalExit : t.exitPrice)}</div></div>
          <div><div className="label !text-[10px]">P&amp;L</div><div className={clsx("font-semibold tabular-nums", pnl < 0 ? "text-loss" : pnl > 0 ? "text-profit" : "")}>{missed ? fmtR(t.hypotheticalR) : fmtMoney(t.pnl)}</div></div>
        </div>
        <div className="border-t border-dashed border-line p-4 sm:p-5">
          <BeforeAfterViewer before={before} after={after} />
          {extras.length > 0 && <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{extras.map((s) => <Extra key={s.id} s={s} />)}</div>}
        </div>
        <div className="px-5 pb-4"><span className="inline-flex items-center gap-1.5 rounded-lg bg-panel-2 px-2.5 py-1 text-xs text-muted"><PencilLine className="h-3.5 w-3.5" />{ENTRY[t.entryType]} · {v.strategyName} v{v.version}</span></div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <span className="flex items-center gap-2 font-semibold"><BookOpen className="h-4 w-4 text-accent" />Journal Entry</span>
            <Tag tone={journaled === 3 ? "accent" : journaled ? "warn" : "warn"} className="rounded-full">{journaled === 3 ? "Journaled" : journaled ? `${journaled}/3 written` : "Not Journaled"}</Tag>
          </div>
          <div className="p-5">
            {journaled === 0 ? (
              <div className="py-4 text-center">
                <p className="mb-4 text-sm text-muted">No journal entry for this trade</p>
                {!printMode && <Link href={`/journal?id=${t.id}`}><Button variant="primary" className="w-full">Add Journal Entry</Button></Link>}
              </div>
            ) : (
              <div className="flex flex-col gap-3 text-sm">
                {t.preAnalysis && <div><div className="label mb-1">Pre-trade analysis</div><p className="whitespace-pre-line">{t.preAnalysis}</p></div>}
                {t.postReview && <div><div className="label mb-1">Post-trade review</div><p className="whitespace-pre-line">{t.postReview}</p></div>}
                {t.lessons && <div><div className="label mb-1">Lessons learned</div><p className="whitespace-pre-line">{t.lessons}</p></div>}
              </div>
            )}
          </div>
        </section>

        <section className="surface overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line px-5 py-4 font-semibold"><Target className="h-4 w-4 text-accent" />Trade Quality</div>
          <div className="p-5">
            <div className="flex items-center gap-6">
              <div className={clsx("grid h-24 w-24 shrink-0 place-items-center rounded-full border-[3px] text-3xl font-bold", score >= 60 ? "border-accent" : score >= 40 ? "border-warn" : "border-loss")}>{score}</div>
              <div className="flex flex-1 flex-col gap-2.5">
                {parts.map((p) => (
                  <div key={p.k} className="grid grid-cols-[64px_1fr_44px] items-center gap-3 text-sm">
                    <span className="text-muted">{p.k}</span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-panel-3"><i className="block h-full rounded-full bg-accent" style={{ width: `${(p.v / p.max) * 100}%` }} /></span>
                    <span className="text-right tabular-nums">{p.v}/{p.max}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-5 border-t border-line pt-4 text-xs">
              <div className="mb-2 font-semibold text-muted">How is this calculated?</div>
              <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                <strong>Rules (40)</strong><span className="text-right text-muted">Rule compliance % × 0.4</span>
                <strong>Setup (30)</strong><span className="text-right text-muted">A+ 30 | A 24 | B 15 | C 5</span>
                <strong>Journal (20)</strong><span className="text-right text-muted">Journal completeness % × 0.2</span>
                <strong>Rating (10)</strong><span className="text-right text-muted">Your self-rating (1–10)</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Tag tone="accent">80+ Excellent</Tag><Tag tone="accent">60+ Good</Tag><Tag tone="warn">40+ Average</Tag><Tag tone="loss">&lt;40 Needs Work</Tag>
              </div>
            </div>
          </div>
        </section>
      </div>

      {!missed && t.status === "closed" && (
        <section className="surface overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line px-5 py-4 font-semibold"><Scale className="h-4 w-4 text-accent" />vs Your Average</div>
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-panel-2 p-4">
              <div className="label !text-[10px]">vs avg {pnl >= 0 ? "winner" : "loser"}</div>
              <div className="mt-1 text-xl font-bold tabular-nums">{peerAvg !== undefined ? fmtMoney(peerAvg) : "—"}</div>
              <div className={clsx("text-sm font-semibold", vsPnl === undefined ? "text-muted" : vsPnl >= 0 ? "text-profit" : "text-loss")}>{vsPnl === undefined ? "Not enough trades" : `${vsPnl >= 0 ? "+" : ""}${vsPnl.toFixed(0)}%`}</div>
            </div>
            <div className="rounded-2xl bg-panel-2 p-4">
              <div className="label !text-[10px]">Hold duration</div>
              <div className="mt-1 text-xl font-bold tabular-nums">{formatDuration(held)}</div>
              <div className={clsx("text-sm font-semibold", vsHold === undefined ? "text-muted" : vsHold >= 0 ? "text-profit" : "text-loss")}>{vsHold === undefined ? "—" : `${vsHold >= 0 ? "+" : ""}${vsHold.toFixed(0)}% vs avg ${formatDuration(avgHold)}`}</div>
            </div>
          </div>
        </section>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Block title="TOPG setup">
          <Row k="Entry model" v={model?.name} />
          <Row k="HTF bias" v={<span className="capitalize">{t.htfBias}</span>} />
          <Row k="Timeframes" v={`${t.biasTf ?? "—"} / ${t.entryTf ?? "—"}`} />
          <div className="mt-2 flex flex-wrap gap-1">
            {v.components.map((c) => {
              const on = t.componentIds.includes(c.id);
              return (
                <span key={c.id} className={clsx("rounded-full border px-2 py-0.5 text-[11px]", on ? "border-accent/50 text-accent" : "border-line text-muted line-through opacity-60")}>
                  {c.name}
                </span>
              );
            })}
          </div>
          {grade.missingRequired.length > 0 && <p className="mt-2 text-xs text-loss">Missing required: {grade.missingRequired.join(", ")}</p>}
          {t.setupNotes && <p className="mt-2 whitespace-pre-line text-sm">{t.setupNotes}</p>}
        </Block>

        <Block title={missed ? "Setup levels" : "Execution"}>
          <Row k="Entry" v={t.entryPrice} />
          <Row k="SL / TP1 / TP2" v={`${t.sl ?? "—"} / ${t.tp1 ?? "—"} / ${t.tp2 ?? "—"}`} />
          <Row k="Planned R:R" v={t.rPlanned !== undefined ? `1:${t.rPlanned}` : undefined} />
          {missed ? (
            <>
              <Row k="Hypothetical exit" v={t.hypotheticalExit} />
              <Row k="Reason missed" v={t.missedReason} />
            </>
          ) : (
            <>
              <Row k="Positions × lots" v={`${t.positions ?? "—"} × ${t.lots ?? "—"}`} />
              <Row k="Risk" v={t.riskAmount ? `${fmtMoney(-Number(t.riskAmount))}${t.riskPct !== undefined ? ` (${t.riskPct}%)` : ""}` : undefined} />
              <Row k="SL moved?" v={t.slMoved ? (t.slMoved === "no" ? "No" : `Yes, ${t.slMoved}`) : undefined} />
              <Row k="Exit" v={t.exitPrice ? `${t.exitPrice} at ${exit?.time ?? "—"} IST` : undefined} />
              <Row k="Exit reason" v={t.exitReason ? EXIT[t.exitReason] : undefined} />
              <Row k="Duration" v={formatDuration(durationMinutes(t.entryAtUtc, t.exitAtUtc))} />
              {t.partials.length > 0 && <Row k="Partials" v={t.partials.map((p) => `${p.lots} @ ${p.price}${p.time ? ` (${p.time})` : ""}`).join(", ")} />}
              <Row k="Commission / swap" v={`${t.commission ?? "0"} / ${t.swap ?? "0"}`} />
              <Row k="MAE / MFE" v={`${t.mae ?? "—"} / ${t.mfe ?? "—"}`} />
              {t.pnlManual && <Row k="P&L source" v="Broker statement (manual)" />}
            </>
          )}
        </Block>
      </div>

      <Block title="Rules">
        <ol className="flex flex-col gap-1">
          {v.rules.map((r) => {
            const c = checks.get(r.id);
            return (
              <li key={r.id} className="flex items-start gap-2 text-sm">
                <span className={clsx("mt-0.5 w-16 shrink-0 rounded text-center text-[10px] font-semibold uppercase",
                  c?.result === "followed" ? "bg-profit/15 text-profit" : c?.result === "broken" ? "bg-loss/15 text-loss" : "bg-panel-2 text-muted")}>
                  {c ? (c.result === "na" ? "N/A" : c.result) : "unmarked"}
                </span>
                <span className="flex-1">
                  <strong className="mr-1">{r.number}.</strong>{r.text}
                  {c?.reason && c.result === "broken" && <span className="block text-xs text-loss">{c.reason}</span>}
                </span>
                <span className="text-[10px] uppercase text-muted">{r.severity}{c?.auto ? " · auto" : ""}</span>
              </li>
            );
          })}
        </ol>
      </Block>

      <Block title="Psychology">
        <Row k="Emotions before / during / after" v={[t.emotionsBefore, t.emotionsDuring, t.emotionsAfter].map((e) => e.join(", ") || "—").join(" / ")} />
        <Row k="Mistakes" v={t.mistakes.join(", ") || undefined} />
        <Row k="Execution rating" v={t.rating !== undefined ? `${t.rating}/10` : undefined} />
        <Row k="Would take it again?" v={t.wouldTakeAgain} />
        <Row k="Tags" v={t.tags.join(", ") || undefined} />
      </Block>
    </div>
  );
}
