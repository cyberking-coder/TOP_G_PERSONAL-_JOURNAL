import type { StrategyVersion, Trade } from "../types";

// Converts Postgres rows (snake_case, normalized child tables) to the app's
// domain objects and back. Used by both the browser repo and the server routes.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const str = (v: unknown): string | undefined => (v === null || v === undefined ? undefined : String(v));
const num = (v: unknown): number | undefined => (v === null || v === undefined ? undefined : Number(v));
const iso = (v: unknown): string | undefined => (v ? new Date(v as string).toISOString() : undefined);
const hhmm = (v: unknown) => String(v ?? "").slice(0, 5);
const bySort = (a: Row, b: Row) => (a.sort ?? 0) - (b.sort ?? 0);

export const VERSION_SELECT = "*, session_windows(*), components(*), entry_models(*), rules(*)";

export function rowToVersion(r: Row): StrategyVersion {
  return {
    id: r.id,
    strategyName: r.strategy_name,
    version: r.version,
    description: r.description ?? "",
    instruments: r.instruments ?? ["XAUUSD"],
    biasTf: r.bias_tf,
    entryTf: r.entry_tf,
    defaultLot: Number(r.default_lot),
    defaultPositions: Number(r.default_positions),
    maxTradesPerDay: Number(r.max_trades_per_day),
    maxEntriesPerSession: Number(r.max_entries_per_session),
    minRR: Number(r.min_rr),
    maxRiskPct: Number(r.max_risk_pct),
    contractSize: Number(r.contract_size),
    slRule: r.sl_rule ?? "",
    tpRule: r.tp_rule ?? "",
    effectiveFrom: r.effective_from,
    createdAt: iso(r.created_at)!,
    grading: r.grading ?? { bonusForAPlus: 2, maxMissingForB: 1 },
    sessions: [...(r.session_windows ?? [])].sort(bySort).map((s: Row) => ({
      id: s.key, name: s.name, startIst: hhmm(s.start_ist), endIst: hhmm(s.end_ist), allowed: s.allowed,
    })),
    components: [...(r.components ?? [])].sort(bySort).map((c: Row) => ({
      id: c.key, name: c.name, description: c.description ?? "", exampleImage: c.example_image ?? undefined, type: c.type, weight: c.weight,
    })),
    entryModels: [...(r.entry_models ?? [])].sort(bySort).map((m: Row) => ({
      id: m.key, name: m.name, description: m.description ?? "", exampleImage: m.example_image ?? undefined,
      requiredComponentIds: m.required_component_keys ?? [],
    })),
    rules: [...(r.rules ?? [])].sort(bySort).map((x: Row, i: number) => ({
      id: x.key, number: i + 1, text: x.text, category: x.category, severity: x.severity, checkMethod: x.check_method,
      autoCheckKey: x.auto_check_key ?? undefined,
    })),
  };
}

export const TRADE_SELECT =
  "*, trade_components(component_key), trade_rule_checks(rule_key, result, auto, reason), trade_partials(id, closed_at_ist, price, lots, sort), trade_tags(phase, tags(kind, name))";

export function rowToTrade(r: Row): Trade {
  const tags: { phase: string; tags: { kind: string; name: string } }[] = r.trade_tags ?? [];
  const tagNames = (kind: string, phase: string) => tags.filter((t) => t.tags?.kind === kind && t.phase === phase).map((t) => t.tags.name);
  return {
    id: r.id,
    seq: r.seq,
    accountId: r.account_id,
    versionId: r.version_id,
    entryType: r.entry_type,
    status: r.status,
    date: r.date,
    entryAtUtc: iso(r.entry_at_utc)!,
    exitAtUtc: iso(r.exit_at_utc),
    session: r.session,
    sessionOverridden: r.session_overridden,
    instrument: r.instrument,
    direction: r.direction,
    entryModelId: r.entry_model_key ?? undefined,
    htfBias: r.htf_bias ?? undefined,
    biasTf: r.bias_tf ?? undefined,
    entryTf: r.entry_tf ?? undefined,
    componentIds: (r.trade_components ?? []).map((c: Row) => c.component_key),
    setupGrade: r.setup_grade ?? undefined,
    gradeOverridden: r.grade_overridden,
    setupNotes: r.setup_notes ?? undefined,
    entryPrice: str(r.entry_price),
    positions: str(r.positions),
    lots: str(r.lots),
    sl: str(r.sl),
    tp1: str(r.tp1),
    tp2: str(r.tp2),
    slMoved: r.sl_moved ?? undefined,
    exitPrice: str(r.exit_price),
    exitReason: r.exit_reason ?? undefined,
    partials: [...(r.trade_partials ?? [])].sort(bySort).map((p: Row) => ({
      id: p.id, time: p.closed_at_ist ?? "", price: str(p.price) ?? "", lots: str(p.lots) ?? "",
    })),
    pnlManual: str(r.pnl_manual),
    commission: str(r.commission),
    swap: str(r.swap),
    mae: str(r.mae),
    mfe: str(r.mfe),
    missedReason: r.missed_reason ?? undefined,
    hypotheticalExit: str(r.hypothetical_exit),
    ruleChecks: (r.trade_rule_checks ?? []).map((c: Row) => ({ ruleId: c.rule_key, result: c.result, auto: c.auto, reason: c.reason ?? undefined })),
    preAnalysis: r.pre_analysis ?? undefined,
    postReview: r.post_review ?? undefined,
    emotionsBefore: tagNames("emotion", "before"),
    emotionsDuring: tagNames("emotion", "during"),
    emotionsAfter: tagNames("emotion", "after"),
    mistakes: tagNames("mistake", "none"),
    lessons: r.lessons ?? undefined,
    rating: num(r.rating),
    wouldTakeAgain: r.would_take_again === null || r.would_take_again === undefined ? undefined : r.would_take_again ? "yes" : "no",
    tags: tagNames("free", "none"),
    pnl: str(r.pnl),
    rPlanned: num(r.r_planned),
    rRealized: num(r.r_realized),
    points: str(r.points),
    riskAmount: str(r.risk_amount),
    riskPct: num(r.risk_pct),
    hypotheticalR: num(r.hypothetical_r),
    compliancePct: Number(r.compliance_pct),
    badge: r.badge,
    completenessPct: r.completeness_pct,
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
  };
}

/** Screenshot metadata sent to the save route (the image bytes are already in Storage). */
export interface ShotRef {
  id: string;
  slot: "before" | "after" | "extra";
  label?: string;
  caption?: string;
  sort: number;
  storagePath: string;
  thumbPath: string;
}

export const shotPaths = (userId: string, tradeId: string, shotId: string) => ({
  storagePath: `${userId}/${tradeId}/${shotId}.webp`,
  thumbPath: `${userId}/${tradeId}/${shotId}_thumb.webp`,
});
