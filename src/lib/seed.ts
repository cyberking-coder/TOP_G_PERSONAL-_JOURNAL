import type { StrategyVersion } from "./types";
import { applyPlaybook } from "./playbook";

// Draft seed for TOPG v1.0, taken from the PRD's "Draft seed" section.
// Session times, component types and entry models are PLACEHOLDERS until the
// strategy owner confirms them (see the PRD's Open questions). Everything here
// is editable in the Blueprint screen; edits create a new version.

export const SEED_VERSION_ID = "v-1-0";

export function seedBlueprint(today: string): StrategyVersion {
  // The course playbook (lib/playbook.ts) fills in levels, confirmations and rules.
  return applyPlaybook({
    id: SEED_VERSION_ID,
    strategyName: "TOPG",
    version: "1.0",
    description:
      "TOPG is an XAUUSD intraday strategy. Identify the HTF trend with multi-timeframe analysis, wait for SMT divergence during SMT timings, " +
      "confirm a TJL / QML / Double Top-Bottom structure, then enter two positions at the 0.5 Fib with the SL at the 1.5 Fib level.\n\n" +
      "Course playbook: mark structure with 2-candle retracements, wait for a CHOCH and trade its RBS/SBR, A++ (QML) or DB/DT level, " +
      "or TJL 2, always with lower-timeframe confirmation. See the Playbook page for the full notes.\n\n" +
      "Draft v1.0: session windows are placeholders until the strategy is formally specified.",
    instruments: ["XAUUSD"],
    biasTf: "H1",
    entryTf: "M1",
    defaultLot: 0.06,
    defaultPositions: 2,
    maxTradesPerDay: 2,
    maxEntriesPerSession: 1,
    minRR: 2,
    maxRiskPct: 1,
    contractSize: 100,
    slRule: "SL at the 1.5 Fib level. Never move the SL.",
    tpRule: "TP1 at the 1:2 extension; TP2 at the opposing liquidity (placeholder).",
    effectiveFrom: today,
    createdAt: new Date().toISOString(),
    sessions: [
      { id: "s-asia", name: "Asia", startIst: "05:30", endIst: "09:30", allowed: true },
      { id: "s-london", name: "London", startIst: "12:30", endIst: "16:30", allowed: false },
      { id: "s-ny", name: "New York", startIst: "18:30", endIst: "22:30", allowed: true },
    ],
    components: [
      { id: "c-mta", name: "HTF trend (MTA)", description: "Trend identified with multi-timeframe analysis before entry.", type: "required", weight: 5 },
      { id: "c-smt", name: "SMT divergence", description: "SMT divergence against the correlated pair during SMT timings.", type: "required", weight: 5 },
      { id: "c-fib05", name: "0.5 Fib entry zone", description: "Entry placed at the 0.5 retracement of the impulse leg.", type: "required", weight: 4 },
      { id: "c-fib15", name: "1.5 Fib SL level", description: "Stop loss at the 1.5 Fib level.", type: "required", weight: 4 },
      { id: "c-tjl", name: "TJL", description: "TJL structure present.", type: "bonus", weight: 3 },
      { id: "c-qml", name: "QML", description: "Quasimodo level present.", type: "bonus", weight: 3 },
      { id: "c-dtdb", name: "Double Top / Double Bottom", description: "Double top or double bottom at the reaction point.", type: "bonus", weight: 3 },
      { id: "c-2cr", name: "2-candle retracement", description: "Two-candle retracement into the entry zone.", type: "optional", weight: 2 },
    ],
    entryModels: [
      { id: "m-smt-qml", name: "SMT + QML", description: "SMT divergence into a QML, entry at 0.5 Fib.", requiredComponentIds: ["c-smt", "c-qml"] },
      { id: "m-smt-dtdb", name: "SMT + Double Top/Bottom", description: "SMT divergence forming a double top or bottom.", requiredComponentIds: ["c-smt", "c-dtdb"] },
      { id: "m-smt-tjl", name: "SMT + TJL", description: "SMT divergence at a TJL.", requiredComponentIds: ["c-smt", "c-tjl"] },
      { id: "m-2cr", name: "2-candle retracement", description: "Continuation entry after a 2-candle retracement.", requiredComponentIds: ["c-2cr"] },
    ],
    rules: [
      { id: "r1", number: 1, text: "Maximum 2 trades a day; no more trades after the first win", category: "Daily", severity: "Critical", checkMethod: "Auto", autoCheckKey: "max_trades_per_day" },
      { id: "r2", number: 2, text: "Trade only during SMT timings", category: "Session", severity: "Critical", checkMethod: "Auto", autoCheckKey: "in_allowed_window" },
      { id: "r3", number: 3, text: "Trade the Asia and New York sessions only; skip London", category: "Session", severity: "Critical", checkMethod: "Auto", autoCheckKey: "session_not_blocked" },
      { id: "r4", number: 4, text: "Maximum 1 entry per session", category: "Session", severity: "Major", checkMethod: "Auto", autoCheckKey: "max_entries_per_session" },
      { id: "r5", number: 5, text: "Do MTA and identify the trend before trading", category: "Pre-trade", severity: "Critical", checkMethod: "Manual" },
      { id: "r6", number: 6, text: "If the setup doesn't appear, don't trade", category: "Pre-trade", severity: "Critical", checkMethod: "Semi-auto", autoCheckKey: "required_components" },
      { id: "r7", number: 7, text: "Open 2 positions at the 0.5 Fib level", category: "Entry", severity: "Major", checkMethod: "Semi-auto", autoCheckKey: "position_count" },
      { id: "r8", number: 8, text: "Same lot size, 0.06; split the risk when unsure", category: "Risk", severity: "Major", checkMethod: "Auto", autoCheckKey: "lot_size" },
      { id: "r9", number: 9, text: "SL at the 1.5 level; never move the SL", category: "Management", severity: "Critical", checkMethod: "Manual", autoCheckKey: "sl_not_moved" },
      { id: "r10", number: 10, text: "Journal every trade", category: "Process", severity: "Minor", checkMethod: "Auto", autoCheckKey: "journal_complete" },
    ],
    grading: { bonusForAPlus: 2, maxMissingForB: 1 },
  });
}

export const EMOTION_TAGS = ["Calm", "Confident", "FOMO", "Fear", "Hesitant", "Greedy", "Revenge", "Bored", "Over-confident", "Self-doubt", "Impatient"];
export const MISTAKE_TAGS = ["Early entry", "Late entry", "Moved SL", "Overtrading", "Ignored HTF", "Off-session", "Wrong lot", "No confirmation", "Traded retracement", "Bias below 1H", "Chased price", "Greedy TP", "Over-analysis"];
export const EXTRA_LABELS = ["HTF", "MTA", "SMT pair", "Entry TF", "Management", "Other"] as const;
