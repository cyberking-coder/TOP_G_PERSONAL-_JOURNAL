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
import { dayOfWeek, durationMinutes, formatDuration, utcIsoToIst } from "@/lib/time";
import { BeforeAfterViewer } from "./Screenshots";
import { Button, ComplianceBadge, GradeChip, Pnl, ProgressBar, useBlobUrl } from "./ui";

const EXIT: Record<string, string> = { tp: "TP hit", sl: "SL hit", be: "Breakeven", manual: "Manual close", partial: "Partial then SL/TP" };
const ENTRY: Record<string, string> = { executed: "Executed", missed: "Missed setup", "rule-break": "Rule-break" };

function Row({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-line/60 py-1.5 text-sm last:border-0">
      <span className="text-muted">{k}</span>
      <span className="text-right">{v ?? "—"}</span>
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-panel p-4 print:break-inside-avoid">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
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
  const { account, refresh } = useApp();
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

  return (
    <div className="flex flex-col gap-3 p-4 sm:p-5">
      <header className="flex flex-wrap items-start gap-3">
        <div className="mr-auto">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold">{tradeCode(t.seq)}</h2>
            <span className={clsx("rounded px-1.5 text-xs font-semibold uppercase", t.direction === "long" ? "bg-profit/15 text-profit" : "bg-loss/15 text-loss")}>{t.direction}</span>
            <span className="text-xs text-muted">{ENTRY[t.entryType]}{!missed && ` · ${t.status}`}</span>
          </div>
          <p className="text-sm text-muted">
            {dayOfWeek(t.date)} {t.date} · {entry.time} IST · {t.session}{t.sessionOverridden && " (overridden)"} · {t.instrument} · {v.strategyName} v{v.version}
          </p>
        </div>
        {!printMode && (
          <div className="no-print flex gap-1.5">
            <Link href={`/trades/edit?id=${t.id}`}><Button size="sm" variant="primary">Edit</Button></Link>
            <Link href={`/trades/print?id=${t.id}`} target="_blank"><Button size="sm">PDF</Button></Link>
            <Button size="sm" variant="danger" onClick={async () => {
              if (!confirm(`Delete ${tradeCode(t.seq)} and its screenshots? This can't be undone.`)) return;
              await repo.deleteTrade(t.id);
              await refresh();
              onDeleted?.();
            }}>Delete</Button>
            {onClose && <Button size="sm" variant="ghost" onClick={onClose} aria-label="Close">✕</Button>}
          </div>
        )}
      </header>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-line bg-panel p-3">
          <div className="text-[11px] text-muted">{missed ? "Hypothetical" : "P&L"}</div>
          {missed ? <div className="text-lg font-bold">{fmtR(t.hypotheticalR)}</div> : <Pnl value={t.pnl} currency={account?.currency} className="text-lg" />}
          {!missed && <div className="text-[11px] text-muted">{fmtR(t.rRealized)}{t.points ? ` · ${t.points} pts` : ""}</div>}
        </div>
        <div className="rounded-xl border border-line bg-panel p-3">
          <div className="text-[11px] text-muted">Compliance</div>
          <div className="mt-1"><ComplianceBadge badge={t.badge} pct={t.compliancePct} /></div>
        </div>
        <div className="rounded-xl border border-line bg-panel p-3">
          <div className="text-[11px] text-muted">Setup grade</div>
          <div className="mt-1 flex items-center gap-2"><GradeChip grade={t.setupGrade} />{t.gradeOverridden && <span className="text-[10px] text-warn">override</span>}</div>
        </div>
        <div className="rounded-xl border border-line bg-panel p-3">
          <div className="text-[11px] text-muted">Journal {t.completenessPct}% complete</div>
          <div className="mt-2"><ProgressBar pct={t.completenessPct} label="Completeness" /></div>
        </div>
      </div>

      <Block title="Before and after">
        <BeforeAfterViewer before={before} after={after} />
        {extras.length > 0 && <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{extras.map((s) => <Extra key={s.id} s={s} />)}</div>}
      </Block>

      <div className="grid gap-3 sm:grid-cols-2">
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

      <Block title="Review and psychology">
        {t.preAnalysis && <><h4 className="text-xs font-semibold text-muted">Pre-trade analysis</h4><p className="mb-2 whitespace-pre-line text-sm">{t.preAnalysis}</p></>}
        {t.postReview && <><h4 className="text-xs font-semibold text-muted">Post-trade review</h4><p className="mb-2 whitespace-pre-line text-sm">{t.postReview}</p></>}
        {t.lessons && <><h4 className="text-xs font-semibold text-muted">Lessons learned</h4><p className="mb-2 whitespace-pre-line text-sm">{t.lessons}</p></>}
        <Row k="Emotions before / during / after" v={[t.emotionsBefore, t.emotionsDuring, t.emotionsAfter].map((e) => e.join(", ") || "—").join(" / ")} />
        <Row k="Mistakes" v={t.mistakes.join(", ") || undefined} />
        <Row k="Execution rating" v={t.rating !== undefined ? `${t.rating}/10` : undefined} />
        <Row k="Would take it again?" v={t.wouldTakeAgain} />
        <Row k="Tags" v={t.tags.join(", ") || undefined} />
      </Block>
    </div>
  );
}
