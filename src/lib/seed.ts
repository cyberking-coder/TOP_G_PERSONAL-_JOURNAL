import type { EntryModel, Rule, SessionWindow, StrategyComponent, StrategyVersion } from "./types";

// The TOPG blueprint, built from the TopG Forex course playbook (lib/playbook.ts)
// plus the trader's own daily and session rules. Everything here is editable in
// the Blueprint screen; edits create a new version.

export const SEED_VERSION_ID = "v-1-0";

export const TOPG_DESCRIPTION =
  "TOPG: mark structure with 2-candle retracements, do MTA Daily → 4H → 1H (never decide bias below 1H) and name the MTF condition. " +
  "Wait for a CHOCH (2 candles closing beyond the last support / resistance), then trade its levels: A++ (QML, best setup, smallest SL), " +
  "RBS / SBR or DB / DT; or TJL 2 (A+), supply & demand, or the ISS 3–4 levels. Mark every level from the wick plus 1% of the body. " +
  "Never trade the retracement and never enter without lower-timeframe confirmation. TP at the last confirmed high (buys) or low (sells).";

export const TOPG_SL_RULE = "SL beyond the wick of the level you trade (A++ gives the smallest SL). Never move the SL.";
export const TOPG_TP_RULE = "Buys: TP at the last confirmed high. Sells: TP at the last confirmed low.";

export const TOPG_SESSIONS: SessionWindow[] = [
  { id: "s-asia", name: "Asia", startIst: "05:30", endIst: "09:30", allowed: true },
  { id: "s-london", name: "London", startIst: "12:30", endIst: "16:30", allowed: false },
  { id: "s-ny", name: "New York", startIst: "18:30", endIst: "22:30", allowed: true },
];

export const TOPG_COMPONENTS: StrategyComponent[] = [
  { id: "c-mta", name: "MTA: Daily → 4H → 1H", description: "Structure and levels marked on Daily, then 4H, then 1H. Major trend from 4H and Daily only; bias never decided below 1H. MTF condition named (1 aligned, 2 1H against, 3 1H + 4H against Daily).", type: "required", weight: 5 },
  { id: "c-structure", name: "Structure confirmed (2CR)", description: "Confirmed high / low marked with a 2-candle retracement: 2 consecutive opposite candles, the 2nd body closing beyond the 1st candle's wick. Trading with the impulse, not the retracement.", type: "required", weight: 4 },
  { id: "pb-ltfconf", name: "LTF confirmation", description: "Confirmation on the lower timeframe before entry. 1H level → 5m candle, 15m level → 1m candle. Big zone: 1D → 1H CHOCH, 4H → 5m CHOCH, 1H → 1m CHOCH.", type: "required", weight: 4 },
  { id: "pb-choch", name: "CHOCH confirmed", description: "2 candles close beyond the last resistance (bullish) or last support (bearish). The 1st candle must be in the new direction; the 2nd can be either colour.", type: "bonus", weight: 3 },
  { id: "c-qml", name: "A++ level (QML)", description: "QML is the A++ level drawn after a CHOCH: the best setup, offering the smallest stop loss. Mark wick + 1% of body.", type: "bonus", weight: 3 },
  { id: "c-tjl", name: "TJL 2 (A+)", description: "Trend joining level: in a 1-2-3 move, level 1 is TJL 1 and level 2 (last support / resistance) is TJL 2, the A+ setup. Active only after a new high / low is confirmed.", type: "bonus", weight: 3 },
  { id: "c-dtdb", name: "DB / DT level", description: "DB level (after a bullish CHOCH) or DT level (after a bearish CHOCH): the 3rd level, at the extreme point 3.", type: "bonus", weight: 2 },
  { id: "pb-rbs", name: "RBS / SBR level", description: "Resistance becomes support (buys) or support becomes resistance (sells) at the CHOCH level. Mark wick + 1% of body.", type: "optional", weight: 2 },
  { id: "pb-sd", name: "Supply / demand zone", description: "Opposite candle before the impulse. Supply: green candle, open → high. Demand: red candle, open → low. Usually near TJL 2.", type: "bonus", weight: 2 },
  { id: "pb-iss", name: "Internal structure shift", description: "5-wave CHOCH with 2-candle retracements inside the last impulse; trade from the level 3–4 wick. 1H preferred; 15m on gold.", type: "bonus", weight: 3 },
  { id: "pb-engulf", name: "Engulfing retracement", description: "Big candle engulfs 1 big or 2+ small candles. 4H and Daily only; 20–30% probability.", type: "optional", weight: 1 },
  { id: "pb-dchoch", name: "Double CHOCH level", description: "After a double CHOCH, wait and mark one more level; trade from every level in the new direction. 20–30% probability.", type: "optional", weight: 1 },
  { id: "c-news", name: "USD news checked", description: "Checked the USD calendar: NFP (1st week), CPI (2nd week), FOMC (~11:30 PM IST), unemployment claims, GDP.", type: "optional", weight: 1 },
];

export const TOPG_MODELS: EntryModel[] = [
  { id: "pb-m-app", name: "CHOCH → A++ (QML)", description: "After a confirmed CHOCH, enter at the A++ / QML level (smallest SL, best setup) on LTF confirmation.", requiredComponentIds: ["pb-choch", "c-qml"] },
  { id: "pb-m-rbs", name: "CHOCH → RBS / SBR", description: "After a confirmed CHOCH, enter at the RBS (buys) or SBR (sells) level on LTF confirmation.", requiredComponentIds: ["pb-choch", "pb-rbs"] },
  { id: "pb-m-dtdb", name: "CHOCH → DB / DT", description: "After a confirmed CHOCH, enter at the double bottom (buys) or double top (sells) level on LTF confirmation.", requiredComponentIds: ["pb-choch", "c-dtdb"] },
  { id: "pb-m-tjl2", name: "TJL 2 (A+)", description: "Once a new high or low is confirmed, enter at TJL 2 (the last support / resistance) on LTF confirmation.", requiredComponentIds: ["c-tjl"] },
  { id: "pb-m-sd", name: "Supply / demand", description: "Enter at a pending supply or demand zone on the confirmation from the table.", requiredComponentIds: ["pb-sd"] },
  { id: "pb-m-iss", name: "ISS levels 3–4", description: "After a 5-wave CHOCH inside the last impulse, enter from the level 3–4 wick.", requiredComponentIds: ["pb-iss"] },
  { id: "pb-m-dchoch", name: "Double CHOCH level", description: "After a double CHOCH, mark one more level and trade every level in the new direction. Low probability (20–30%).", requiredComponentIds: ["pb-dchoch"] },
  { id: "pb-m-engulf", name: "Engulfing retracement (4H / D)", description: "Continuation after a big engulfing retracement candle. 4H and Daily only; low probability (20–30%).", requiredComponentIds: ["pb-engulf"] },
];

export const TOPG_RULES: Rule[] = [
  { id: "r1", number: 1, text: "Maximum 2 trades a day; no more trades after the first win", category: "Daily", severity: "Critical", checkMethod: "Auto", autoCheckKey: "max_trades_per_day" },
  { id: "r2", number: 2, text: "Trade only inside the allowed session windows", category: "Session", severity: "Critical", checkMethod: "Auto", autoCheckKey: "in_allowed_window" },
  { id: "r3", number: 3, text: "Trade the Asia and New York sessions only; skip London", category: "Session", severity: "Critical", checkMethod: "Auto", autoCheckKey: "session_not_blocked" },
  { id: "r4", number: 4, text: "Maximum 1 entry per session", category: "Session", severity: "Major", checkMethod: "Auto", autoCheckKey: "max_entries_per_session" },
  { id: "r5", number: 5, text: "Do MTA Daily → 4H → 1H, name the MTF condition, and never decide bias below 1H", category: "Pre-trade", severity: "Critical", checkMethod: "Manual" },
  { id: "r6", number: 6, text: "If the setup doesn't appear, don't trade", category: "Pre-trade", severity: "Critical", checkMethod: "Semi-auto", autoCheckKey: "required_components" },
  { id: "pb-r-retrace", number: 7, text: "Never trade the retracement; trade with the impulse", category: "Entry", severity: "Critical", checkMethod: "Manual" },
  { id: "pb-r-confirm", number: 8, text: "Never place a trade without LTF confirmation (see the confirmation table)", category: "Entry", severity: "Critical", checkMethod: "Manual" },
  { id: "pb-r-wait", number: 9, text: "Wait for your level; don't chase price", category: "Entry", severity: "Major", checkMethod: "Manual" },
  { id: "pb-r-wick", number: 10, text: "Mark every level from the wick plus 1% of the body", category: "Pre-trade", severity: "Minor", checkMethod: "Manual" },
  { id: "r7", number: 11, text: "Open 2 positions at the level", category: "Entry", severity: "Major", checkMethod: "Semi-auto", autoCheckKey: "position_count" },
  { id: "r8", number: 12, text: "Same lot size, 0.06; split the risk when unsure", category: "Risk", severity: "Major", checkMethod: "Auto", autoCheckKey: "lot_size" },
  { id: "pb-r-half", number: 13, text: "If the 1st trade loses, the 2nd uses half the lots; after the 2nd trade, stop for the day", category: "Risk", severity: "Major", checkMethod: "Manual" },
  { id: "r9", number: 14, text: "SL beyond the level's wick; never move the SL", category: "Management", severity: "Critical", checkMethod: "Manual", autoCheckKey: "sl_not_moved" },
  { id: "pb-r-tp", number: 15, text: "TP buys at the last confirmed high, sells at the last confirmed low", category: "Management", severity: "Major", checkMethod: "Manual" },
  { id: "r10", number: 16, text: "Journal every trade", category: "Process", severity: "Minor", checkMethod: "Auto", autoCheckKey: "journal_complete" },
];

export function seedBlueprint(today: string): StrategyVersion {
  return {
    id: SEED_VERSION_ID,
    strategyName: "TOPG",
    version: "1.0",
    description: TOPG_DESCRIPTION,
    instruments: ["XAUUSD"],
    biasTf: "H1",
    entryTf: "M5",
    defaultLot: 0.06,
    defaultPositions: 2,
    maxTradesPerDay: 2,
    maxEntriesPerSession: 1,
    minRR: 2,
    maxRiskPct: 1,
    contractSize: 100,
    slRule: TOPG_SL_RULE,
    tpRule: TOPG_TP_RULE,
    effectiveFrom: today,
    createdAt: new Date().toISOString(),
    sessions: TOPG_SESSIONS.map((s) => ({ ...s })),
    components: TOPG_COMPONENTS.map((c) => ({ ...c })),
    entryModels: TOPG_MODELS.map((m) => ({ ...m, requiredComponentIds: [...m.requiredComponentIds] })),
    rules: TOPG_RULES.map((r) => ({ ...r })),
    grading: { bonusForAPlus: 2, maxMissingForB: 1 },
  };
}

// From the course's 17 psychological problems.
export const EMOTION_TAGS = ["Calm", "Disciplined", "Confident", "Patient", "Fear", "FOMO", "Greedy", "Revenge", "Over-confident", "Self-doubt", "Impatient", "Hesitant"];
export const MISTAKE_TAGS = [
  "Traded the retracement", "No LTF confirmation", "Didn't wait for level", "Bias below 1H", "Skipped MTA", "Not an A++ / A+ setup",
  "Level not marked wick + 1%", "Moved SL", "Greedy TP", "Closed profits early", "Overtrading", "Revenge trade", "Off-session", "Wrong lot", "Over-analysis",
];
export const EXTRA_LABELS = ["HTF", "MTA", "LTF confirmation", "Entry TF", "Management", "Other"] as const;
