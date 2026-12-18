import type { StrategyVersion, Trade } from "./types";
import { deriveSession, istToUtcIso, todayIst, nowIstTime } from "./time";

/** A blank trade with sensible defaults from the blueprint. */
/** Broker commission per trade, always the same. */
export const FIXED_COMMISSION = "-0.25";

export function blankTrade(v: StrategyVersion, accountId: string, seq: number, now = new Date()): Trade {
  const date = todayIst(now);
  const time = nowIstTime(now);
  const ts = now.toISOString();
  return {
    id: crypto.randomUUID(),
    seq,
    accountId,
    versionId: v.id,
    entryType: "executed",
    status: "open",
    date,
    entryAtUtc: istToUtcIso(date, time),
    session: deriveSession(time, v.sessions),
    sessionOverridden: false,
    instrument: v.instruments[0] ?? "XAUUSD",
    direction: "long",
    biasTf: v.biasTf,
    entryTf: v.entryTf,
    componentIds: [],
    gradeOverridden: false,
    positions: String(v.defaultPositions),
    lots: String(v.defaultLot),
    commission: FIXED_COMMISSION,
    partials: [],
    ruleChecks: [],
    emotionsBefore: [],
    emotionsDuring: [],
    emotionsAfter: [],
    mistakes: [],
    tags: [],
    compliancePct: 100,
    badge: "clean",
    completenessPct: 0,
    createdAt: ts,
    updatedAt: ts,
  };
}

export const tradeCode = (seq: number) => `TG-${String(seq).padStart(4, "0")}`;
export const PLAN_KEY = "topg-plan";
