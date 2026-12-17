import type { StrategyVersion, Trade } from "./types";
import { calcPnl, finalPnl, hypotheticalR, plannedRR, points, realizedR, riskAmount, dec } from "./calc";
import { gradeSetup } from "./grading";
import { applyAutoChecks, compliance } from "./rules";

export interface ShotPresence {
  before: boolean;
  after: boolean;
}

export interface CompletenessItem {
  label: string;
  done: boolean;
}

/** The checklist behind "Journal X% complete" (steps A–F plus both screenshots). */
export function completenessItems(t: Trade, v: StrategyVersion, shots: ShotPresence): CompletenessItem[] {
  const executed = t.entryType !== "missed";
  const items: CompletenessItem[] = [
    { label: "Basics", done: !!(t.date && t.entryAtUtc && t.direction && t.instrument) },
    { label: "Entry model", done: !!t.entryModelId },
    { label: "HTF bias", done: !!t.htfBias },
    { label: "Components", done: t.componentIds.length > 0 },
  ];
  if (executed) {
    items.push(
      { label: "Entry, SL, TP1", done: !!(dec(t.entryPrice) && dec(t.sl) && dec(t.tp1)) },
      { label: "Lots and positions", done: !!(dec(t.lots) && dec(t.positions)) },
      { label: "SL moved?", done: !!t.slMoved },
      { label: "Trade closed", done: t.status === "closed" },
      { label: "Exit time, price and reason", done: !!(t.exitAtUtc && dec(t.exitPrice) && t.exitReason) },
    );
  } else {
    items.push({ label: "Reason missed", done: !!t.missedReason?.trim() });
  }
  const manualRules = v.rules.filter((r) => r.autoCheckKey !== "journal_complete");
  const marked = new Set(t.ruleChecks.map((c) => c.ruleId));
  const brokenNeedReason = t.ruleChecks.some((c) => c.result === "broken" && !c.auto && !c.reason?.trim());
  items.push(
    { label: "All rules marked", done: manualRules.every((r) => marked.has(r.id)) && !brokenNeedReason },
    { label: "Before screenshot", done: shots.before },
    { label: "After screenshot", done: shots.after },
    { label: "Post-trade review", done: !!t.postReview?.trim() },
    { label: "Emotions", done: t.emotionsBefore.length + t.emotionsDuring.length + t.emotionsAfter.length > 0 },
    { label: "Execution rating", done: t.rating !== undefined },
  );
  return items;
}

export function completenessPct(items: CompletenessItem[]): number {
  return Math.round((items.filter((i) => i.done).length / items.length) * 100);
}

/**
 * Recalculate every derived field. Runs on every save (and live in the form) so
 * calculated values can never be set by hand. In the Supabase version this runs
 * server-side in an Edge Function / trigger.
 */
export function deriveTrade(input: Trade, v: StrategyVersion, others: Trade[], shots: ShotPresence) {
  const t: Trade = { ...input };

  if (!t.gradeOverridden) t.setupGrade = gradeSetup(v, t.componentIds, t.entryModelId).grade;

  const risk = t.entryType === "missed" ? undefined : riskAmount(t, v);
  const pnl = finalPnl(t, v);
  t.rPlanned = plannedRR(t);
  t.riskAmount = risk?.toString();
  t.pnl = pnl?.toString();
  t.points = t.status === "closed" && t.entryType !== "missed" ? points(t)?.toString() : undefined;
  t.rRealized = realizedR(pnl, risk);
  t.hypotheticalR = t.entryType === "missed" ? hypotheticalR(t) : undefined;

  // Completeness first (rule 10 depends on it), then the rule checks.
  const items = completenessItems(t, v, shots);
  t.completenessPct = completenessPct(items);
  const { checks, warnings } = applyAutoChecks({ trade: t, version: v, others, completenessPct: t.completenessPct });
  t.ruleChecks = checks;
  const c = compliance(v, checks);
  t.compliancePct = c.pct;
  t.badge = c.badge;

  return { trade: t, items, warnings, compliance: c, calculatedPnl: t.entryType === "missed" ? undefined : calcPnl(t, v)?.toString() };
}

export function withRiskPct(t: Trade, balance: number): number | undefined {
  const r = dec(t.riskAmount);
  if (!r || balance <= 0) return undefined;
  return r.div(balance).mul(100).toDecimalPlaces(2).toNumber();
}

/**
 * The save-time step shared by local mode and the server route: assign the
 * sequence number, recalculate every derived field and stamp the update time.
 */
export function finalizeTrade(input: Trade, v: StrategyVersion, others: Trade[], shots: ShotPresence, balance: number, seq: number): Trade {
  const { trade } = deriveTrade({ ...input, seq, versionId: v.id }, v, others, shots);
  trade.riskPct = withRiskPct(trade, balance);
  trade.updatedAt = new Date().toISOString();
  return trade;
}
