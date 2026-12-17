import type { Badge, Rule, RuleCheck, RuleResult, Severity, StrategyVersion, Trade } from "./types";
import { gradeSetup } from "./grading";
import { dec, plannedRR } from "./calc";
import { inWindow, utcIsoToIst, OFF_SESSION } from "./time";

export const SEVERITY_WEIGHT: Record<Severity, number> = { Critical: 3, Major: 2, Minor: 1 };

export interface AutoOutcome {
  result: RuleResult;
  warning?: string;
}

export interface CheckContext {
  trade: Trade;
  version: StrategyVersion;
  /** Every other trade on the same account (the trade itself is filtered out here). */
  others: Trade[];
  completenessPct: number;
}

const counts = (t: Trade) => t.entryType !== "missed";

function earlierSameDay(ctx: CheckContext): Trade[] {
  const { trade } = ctx;
  return ctx.others
    .filter((o) => o.id !== trade.id && counts(o) && o.date === trade.date && o.accountId === trade.accountId)
    .filter((o) => o.entryAtUtc < trade.entryAtUtc || (o.entryAtUtc === trade.entryAtUtc && o.seq < trade.seq));
}

/** Rules that need an executed position; they are N/A for a missed setup. */
const EXECUTION_KEYS = new Set(["max_trades_per_day", "max_entries_per_session", "position_count", "lot_size", "sl_not_moved", "min_rr"]);

export function runAutoCheck(rule: Rule, ctx: CheckContext): AutoOutcome | undefined {
  const { trade: t, version: v } = ctx;
  const key = rule.autoCheckKey;
  if (!key) return undefined;
  const n = `Rule ${rule.number}`;
  if (t.entryType === "missed" && EXECUTION_KEYS.has(key)) return { result: "na" };

  switch (key) {
    case "max_trades_per_day": {
      const earlier = earlierSameDay(ctx);
      if (earlier.length >= v.maxTradesPerDay)
        return { result: "broken", warning: `${n}: this is trade ${earlier.length + 1} today (max ${v.maxTradesPerDay})` };
      const won = earlier.some((o) => (dec(o.pnl)?.gt(0) ?? false));
      if (won) return { result: "broken", warning: `${n}: you already won today` };
      return { result: "followed" };
    }
    case "in_allowed_window": {
      const time = utcIsoToIst(t.entryAtUtc).time;
      const ok = v.sessions.some((w) => w.allowed && inWindow(time, w));
      return ok ? { result: "followed" } : { result: "broken", warning: `${n}: ${time} IST is outside the allowed trading windows` };
    }
    case "session_not_blocked": {
      const w = v.sessions.find((s) => s.name === t.session);
      if (t.session === OFF_SESSION || !w) return { result: "broken", warning: `${n}: entry is outside every defined session` };
      return w.allowed ? { result: "followed" } : { result: "broken", warning: `${n}: ${w.name} session is blocked` };
    }
    case "max_entries_per_session": {
      const same = earlierSameDay(ctx).filter((o) => o.session === t.session);
      return same.length >= v.maxEntriesPerSession
        ? { result: "broken", warning: `${n}: entry ${same.length + 1} in ${t.session} (max ${v.maxEntriesPerSession})` }
        : { result: "followed" };
    }
    case "required_components": {
      const g = gradeSetup(v, t.componentIds, t.entryModelId);
      return g.missingRequired.length === 0
        ? { result: "followed" }
        : { result: "broken", warning: `${n}: ${g.missingRequired.join(", ")} not present` };
    }
    case "position_count": {
      const p = dec(t.positions);
      if (!p) return undefined;
      return p.eq(v.defaultPositions)
        ? { result: "followed" }
        : { result: "broken", warning: `${n}: ${p.toString()} positions vs. ${v.defaultPositions}` };
    }
    case "lot_size": {
      const l = dec(t.lots);
      if (!l) return undefined;
      // Lot is per position. A smaller lot is allowed ("split the risk when unsure").
      return l.lte(v.defaultLot)
        ? { result: "followed" }
        : { result: "broken", warning: `${n}: ${l.toString()} lots vs. ${v.defaultLot}` };
    }
    case "sl_not_moved": {
      if (!t.slMoved) return undefined;
      return t.slMoved === "no" ? { result: "followed" } : { result: "broken", warning: `${n}: SL was moved (${t.slMoved})` };
    }
    case "journal_complete":
      return ctx.completenessPct >= 100 ? { result: "followed" } : { result: "broken", warning: `${n}: journal is ${ctx.completenessPct}% complete` };
    case "min_rr": {
      const rr = plannedRR(t);
      if (rr === undefined) return undefined;
      return rr >= v.minRR ? { result: "followed" } : { result: "broken", warning: `${n}: planned 1:${rr} is below the 1:${v.minRR} minimum` };
    }
  }
}

/** Extra inline warnings that are not tied to a numbered rule. */
export function extraWarnings(t: Trade, v: StrategyVersion): string[] {
  const out: string[] = [];
  const hasMinRrRule = v.rules.some((r) => r.autoCheckKey === "min_rr");
  const rr = plannedRR(t);
  if (!hasMinRrRule && rr !== undefined && rr < v.minRR && t.entryType !== "missed")
    out.push(`Planned 1:${rr} is below the 1:${v.minRR} minimum`);
  return out;
}

/**
 * Merge auto-check outcomes into the trade's rule checks. A check the trader
 * overrode (auto=false) is kept; everything else is recomputed.
 */
export function applyAutoChecks(ctx: CheckContext): { checks: RuleCheck[]; warnings: string[] } {
  const { trade, version } = ctx;
  const existing = new Map(trade.ruleChecks.map((c) => [c.ruleId, c]));
  const checks: RuleCheck[] = [];
  const warnings: string[] = [];
  for (const rule of version.rules) {
    const prev = existing.get(rule.id);
    const outcome = runAutoCheck(rule, ctx);
    if (outcome?.warning) warnings.push(outcome.warning);
    if (prev && !prev.auto) {
      checks.push(prev);
    } else if (outcome) {
      checks.push({ ruleId: rule.id, result: outcome.result, auto: true, reason: outcome.warning?.replace(/^Rule \d+: /, "") });
    } else if (prev) {
      checks.push(prev);
    }
  }
  return { checks, warnings: [...warnings, ...extraWarnings(trade, version)] };
}

export interface ComplianceResult {
  pct: number;
  badge: Badge;
  criticalBreaches: number;
  breaches: number;
  unmarked: number;
}

/** Compliance % = weights of followed rules ÷ weights of applicable rules × 100. */
export function compliance(version: StrategyVersion, checks: RuleCheck[]): ComplianceResult {
  const byId = new Map(checks.map((c) => [c.ruleId, c]));
  let followed = 0, applicable = 0, criticalBreaches = 0, breaches = 0, unmarked = 0;
  for (const rule of version.rules) {
    const c = byId.get(rule.id);
    if (!c) { unmarked++; continue; }
    if (c.result === "na") continue;
    const w = SEVERITY_WEIGHT[rule.severity];
    applicable += w;
    if (c.result === "followed") followed += w;
    else {
      breaches++;
      if (rule.severity === "Critical") criticalBreaches++;
    }
  }
  const pct = applicable === 0 ? 100 : Math.round((followed / applicable) * 1000) / 10;
  const badge: Badge = criticalBreaches > 0 ? "broken" : breaches > 0 ? "minor" : "clean";
  return { pct, badge, criticalBreaches, breaches, unmarked };
}
