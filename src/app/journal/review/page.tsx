"use client";

import { modelLabel } from "@/lib/grading";
import clsx from "clsx";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, BookOpen, CircleCheck, CircleX, ClipboardList, Image as ImageIcon, Lightbulb, PartyPopper, RefreshCw, Star } from "lucide-react";
import { useApp } from "@/lib/store";
import { repo } from "@/lib/db";
import { tradeCode } from "@/lib/factory";
import { analyzeTrade, autoReview } from "@/lib/review";
import type { StrategyVersion } from "@/lib/types";
import { ShotGallery, type DraftShot } from "@/components/Screenshots";
import { Stepper } from "@/components/Stepper";
import { Button, Coin, ComplianceBadge, Empty, GradeChip, Pnl, Segmented, SectionLabel, Tag } from "@/components/ui";

function ScoreRing({ score }: { score: number }) {
  const pct = score / 10;
  const tone = score >= 8 ? "var(--accent)" : score >= 5 ? "var(--warn)" : "var(--loss)";
  return (
    <div className="relative grid h-36 w-36 shrink-0 place-items-center">
      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
        <circle cx="60" cy="60" r="52" fill="none" stroke="var(--line)" strokeWidth="10" />
        <circle cx="60" cy="60" r="52" fill="none" stroke={tone} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${pct * 326.7} 326.7`} />
      </svg>
      <div className="text-center">
        <div className="text-4xl font-bold tabular-nums">{score}</div>
        <div className="text-xs text-muted">out of 10</div>
      </div>
    </div>
  );
}

function ReviewInner() {
  const { trades, versions, account, refresh } = useApp();
  const router = useRouter();
  const id = useSearchParams().get("id") ?? "";
  const trade = trades.find((t) => t.id === id);
  const version = trade ? (versions.get(trade.versionId) as StrategyVersion | undefined) : undefined;
  const analysis = useMemo(() => (trade && version ? analyzeTrade(trade, version) : undefined), [trade, version]);
  const auto = useMemo(() => (trade && version && analysis ? autoReview(trade, version, analysis) : undefined), [trade, version, analysis]);

  const [shots, setShots] = useState<DraftShot[]>();
  const [form, setForm] = useState<{ rating: number; preAnalysis: string; postReview: string; lessons: string; wouldTakeAgain?: "yes" | "no" }>();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!id) return;
    repo.listScreenshots(id).then(setShots);
  }, [id]);

  // Fill the review from the journal. Text you already wrote is kept.
  useEffect(() => {
    if (!trade || !analysis || !auto || form) return;
    setForm({
      rating: trade.rating ?? analysis.score,
      preAnalysis: trade.preAnalysis?.trim() || auto.preAnalysis,
      postReview: trade.postReview?.trim() || auto.postReview,
      lessons: trade.lessons?.trim() || auto.lessons,
      wouldTakeAgain: trade.wouldTakeAgain ?? (analysis.score >= 7 ? "yes" : undefined),
    });
  }, [trade, analysis, auto, form]);

  if (!id) return <Empty>Pick a trade in the <Link href="/journal" className="text-accent underline">Journal</Link> first.</Empty>;
  if (!trade || !version) return trades.length ? <Empty>Trade not found.</Empty> : null;
  if (!analysis || !auto || !form || !shots) return null;

  const pending = trades.filter((t) => t.completenessPct < 100 && t.id !== id).sort((a, b) => b.entryAtUtc.localeCompare(a.entryAtUtc));
  
  const finish = async () => {
    setSaving(true);
    setError(undefined);
    try {
      await repo.saveTrade({ ...trade, ...form }, shots, false);
      await refresh();
      setSaved(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (saved) {
    const latest = trades.find((t) => t.id === id) ?? trade;
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <Stepper step={3} tradeId={id} />
        <div className="surface flex flex-col items-center gap-3 p-8 text-center">
          <PartyPopper className="h-12 w-12 text-accent" strokeWidth={1.4} />
          <h1 className="text-2xl font-bold">{tradeCode(trade.seq)} is fully journaled</h1>
          <p className="text-muted">Score {form.rating}/10 · journal {latest.completenessPct}% complete{latest.completenessPct < 100 ? " (add the missing screenshots any time)" : ""}.</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {pending[0] && <Link href={`/journal?id=${pending[0].id}`}><Button variant="primary">Journal the next trade</Button></Link>}
            <Link href={`/trades?open=${id}`}><Button>View trade</Button></Link>
            <Link href="/"><Button variant="ghost">Dashboard</Button></Link>
          </div>
        </div>
      </div>
    );
  }

  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });
  const regenerate = () => set({ preAnalysis: auto.preAnalysis, postReview: auto.postReview, lessons: auto.lessons, rating: analysis.score });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
      <Stepper step={3} tradeId={id} />

      <div className="flex flex-wrap items-center gap-3">
        <Coin size={30} />
        <h1 className="text-2xl font-bold tracking-tight">Review · {trade.instrument}</h1>
        <Tag tone={trade.direction === "long" ? "accent" : "loss"} className="uppercase">{trade.direction}</Tag>
        {trade.entryType !== "missed" && trade.status === "closed" && <Pnl value={trade.pnl} currency={account?.currency} className="!text-xl !font-bold" />}
        <ComplianceBadge badge={trade.badge} pct={trade.compliancePct} />
        <span className="text-sm text-muted">{tradeCode(trade.seq)} · {modelLabel(version, trade.entryModelId) ?? "No model"} · {trade.date} · {trade.session}</span>
      </div>

      {/* Score */}
      <section className="surface flex flex-col gap-6 p-5 sm:flex-row sm:items-center sm:p-6">
        <ScoreRing score={analysis.score} />
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">Trade score</h2>
            <GradeChip grade={trade.setupGrade} />
          </div>
          <p className="mb-4 text-sm text-muted">Scored on process against your TOPG playbook, not on profit. A losing trade done right still scores high.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {analysis.parts.map((p) => (
              <div key={p.label}>
                <div className="mb-1 flex justify-between text-xs"><span className="text-muted">{p.label}</span><span className="font-semibold tabular-nums">{p.value}/{p.max}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-panel-2"><div className={clsx("h-full rounded-full", p.value / p.max >= 0.75 ? "bg-accent" : p.value / p.max >= 0.4 ? "bg-warn" : "bg-loss")} style={{ width: `${(p.value / p.max) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Screenshots */}
      <section className="surface p-5 sm:p-6">
        <SectionLabel icon={<ImageIcon />} action={<Link href={`/journal?id=${trade.id}#j-shots`} className="text-xs font-medium text-accent">{shots.length ? "Change in Journal" : "Add in Journal"}</Link>}>
          Your screenshots
        </SectionLabel>
        <div className="mt-4"><ShotGallery shots={shots} /></div>
      </section>

      {/* Right / wrong */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="surface p-5 sm:p-6">
          <SectionLabel icon={<CircleCheck />}>What you did right</SectionLabel>
          {analysis.right.length === 0 ? <p className="mt-3 text-sm text-muted">Nothing from the playbook was confirmed. Fill the journal to see it here.</p> : (
            <ul className="mt-3 flex flex-col gap-2">
              {analysis.right.map((r) => (
                <li key={r.text} className="flex gap-2.5 rounded-xl border border-accent/20 bg-accent/5 px-3.5 py-2.5 text-sm">
                  <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{r.text}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="surface p-5 sm:p-6">
          <SectionLabel icon={<CircleX />}>What went wrong</SectionLabel>
          {analysis.wrong.length === 0 ? <p className="mt-3 text-sm text-accent">Nothing. This was a clean TOPG trade.</p> : (
            <ul className="mt-3 flex flex-col gap-2">
              {analysis.wrong.map((w) => (
                <li key={w.text} className="rounded-xl border border-loss/25 bg-loss/5 px-3.5 py-2.5 text-sm">
                  <div className="flex gap-2.5"><CircleX className="mt-0.5 h-4 w-4 shrink-0 text-loss" /><span className="font-medium">{w.text}</span></div>
                  {w.tip && <div className="mt-1 flex gap-2.5 pl-[26px] text-xs text-muted"><Lightbulb className="h-3.5 w-3.5 shrink-0 text-warn" />{w.tip}</div>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Written review */}
      <section className="surface p-5 sm:p-6">
        <SectionLabel icon={<BookOpen />} action={<Button size="sm" variant="ghost" onClick={regenerate}><RefreshCw />Rewrite from journal</Button>}>Review</SectionLabel>
        <p className="-mt-1 mb-4 text-xs text-muted">Written for you from what you journaled. Edit anything you like.</p>
        <div className="grid gap-4 md:grid-cols-3">
          {([
            ["preAnalysis", "Pre-trade analysis", <ClipboardList key="a" />],
            ["postReview", "Post-trade review", <CircleCheck key="b" />],
            ["lessons", "Lessons learned", <BookOpen key="c" />],
          ] as const).map(([k, label, icon]) => (
            <div key={k}>
              <SectionLabel icon={icon}>{label}</SectionLabel>
              <textarea aria-label={label} rows={7} className="field !min-h-[180px] !bg-panel-2" value={form[k]} onChange={(e) => set({ [k]: e.target.value })} />
            </div>
          ))}
        </div>
      </section>

      {/* Rating */}
      <section className="surface grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
        <div>
          <div className="flex items-center justify-between">
            <SectionLabel icon={<Star />}>Your rating</SectionLabel>
            <span className="text-lg font-bold text-accent">{form.rating}/10</span>
          </div>
          <input aria-label="Trade rating" type="range" min={1} max={10} value={form.rating} onChange={(e) => set({ rating: Number(e.target.value) })} className="rating-range mt-2 w-full" />
          <p className="mt-1 text-xs text-muted">Set to the score ({analysis.score}/10). Move it if you see it differently.</p>
        </div>
        <div>
          <span className="label mb-2 block">Would you take this trade again?</span>
          <Segmented label="Would take it again" value={form.wouldTakeAgain} onChange={(v) => set({ wouldTakeAgain: v })} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} />
        </div>
      </section>

      {error && <p role="alert" className="text-sm text-loss">{error}</p>}
      <div className="flex flex-wrap justify-between gap-3 pb-4">
        <Link href={`/journal?id=${id}`}><Button><ArrowLeft />Back to journal</Button></Link>
        <Button variant="primary" onClick={finish} disabled={saving}>{saving ? "Saving…" : "Finish & save"}</Button>
      </div>
    </div>
  );
}

export default function ReviewPage() {
  return <Suspense><ReviewInner /></Suspense>;
}
