import { modelLabel } from "./grading";
import type { StrategyVersion, Trade } from "./types";
import { tradeCode } from "./factory";
import { utcIsoToIst, dayOfWeek } from "./time";

const esc = (v: unknown) => {
  if (v === undefined || v === null) return "";
  const s = Array.isArray(v) ? v.join("; ") : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Every field of every trade, with blueprint names resolved and one column per rule. */
export function tradesToCsv(trades: Trade[], versions: Map<string, StrategyVersion>): string {
  const allRules = new Map<string, string>();
  for (const v of versions.values()) for (const r of v.rules) if (!allRules.has(r.id)) allRules.set(r.id, `rule_${r.number}`);
  const ruleCols = [...allRules.entries()];

  const header = [
    "trade_id", "seq", "blueprint_version", "entry_type", "status", "date_ist", "day", "entry_time_ist", "exit_time_ist",
    "entry_at_utc", "exit_at_utc", "session", "session_overridden", "instrument", "direction", "entry_model", "htf_bias",
    "bias_tf", "entry_tf", "components_present", "setup_grade", "grade_overridden", "setup_notes", "entry_price", "positions",
    "lots", "sl", "tp1", "tp2", "sl_moved", "exit_price", "exit_reason", "partials", "pnl", "pnl_manual", "commission", "swap",
    "points", "r_planned", "r_realized", "risk_amount", "risk_pct", "mae", "mfe", "missed_reason", "hypothetical_exit",
    "hypothetical_r", "compliance_pct", "badge", "completeness_pct",
    ...ruleCols.map(([, c]) => c), ...ruleCols.map(([, c]) => `${c}_reason`),
    "pre_analysis", "post_review", "emotions_before", "emotions_during", "emotions_after", "mistakes", "lessons", "rating",
    "would_take_again", "tags", "created_at", "updated_at",
  ];

  const rows = [...trades].sort((a, b) => a.seq - b.seq).map((t) => {
    const v = versions.get(t.versionId);
    const checks = new Map(t.ruleChecks.map((c) => [c.ruleId, c]));
    return [
      tradeCode(t.seq), t.seq, v?.version, t.entryType, t.status, t.date, dayOfWeek(t.date), utcIsoToIst(t.entryAtUtc).time,
      t.exitAtUtc ? utcIsoToIst(t.exitAtUtc).time : "", t.entryAtUtc, t.exitAtUtc, t.session, t.sessionOverridden, t.instrument,
      t.direction, modelLabel(v, t.entryModelId), t.htfBias, t.biasTf, t.entryTf,
      t.componentIds.map((id) => v?.components.find((c) => c.id === id)?.name ?? id), t.setupGrade, t.gradeOverridden,
      t.setupNotes, t.entryPrice, t.positions, t.lots, t.sl, t.tp1, t.tp2, t.slMoved, t.exitPrice, t.exitReason,
      t.partials.map((p) => `${p.lots}@${p.price} ${p.time}`), t.pnl, t.pnlManual, t.commission, t.swap, t.points, t.rPlanned,
      t.rRealized, t.riskAmount, t.riskPct, t.mae, t.mfe, t.missedReason, t.hypotheticalExit, t.hypotheticalR,
      t.compliancePct, t.badge, t.completenessPct,
      ...ruleCols.map(([id]) => checks.get(id)?.result ?? ""), ...ruleCols.map(([id]) => checks.get(id)?.reason ?? ""),
      t.preAnalysis, t.postReview, t.emotionsBefore, t.emotionsDuring, t.emotionsAfter, t.mistakes, t.lessons, t.rating,
      t.wouldTakeAgain, t.tags, t.createdAt, t.updatedAt,
    ].map(esc).join(",");
  });
  return [header.join(","), ...rows].join("\r\n");
}

export function download(name: string, content: string | Blob, type = "text/csv") {
  const blob = typeof content === "string" ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
