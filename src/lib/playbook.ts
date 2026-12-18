import type { EntryModel, Rule, StrategyComponent, StrategyVersion } from "./types";

// Notes from the "TopG Forex" course PDF (Trader Mindspace, lectures 1–10).
// The Smart Money Concepts lecture (6th: FVG / IPDA, tap & go, order blocks,
// inducement and liquidity, kill zones, reversals) is left out on purpose.

export type DiagramKey = "structure" | "choch" | "engulfing" | "doubleChoch" | "supplyDemand" | "iss" | "tjl";

export interface LessonBlock {
  title: string;
  points?: string[];
  /** Two-column rows, e.g. level timeframe → confirmation. */
  table?: { head: [string, string]; rows: [string, string][] };
  diagram?: DiagramKey;
  note?: string;
}

export interface Lesson {
  id: string;
  n: number;
  title: string;
  summary: string;
  blocks: LessonBlock[];
}

export const CONFIRMATION_TABLE: { head: [string, string]; rows: [string, string][] } = {
  head: ["Level timeframe", "Entry confirmation"],
  rows: [
    ["1H level", "5m confirmation candle"],
    ["15m level", "1m confirmation candle"],
    ["1D level (big zone)", "1H CHOCH"],
    ["4H level (big zone)", "5m CHOCH"],
    ["1H level (big zone)", "1m CHOCH"],
  ],
};

export const LESSONS: Lesson[] = [
  {
    id: "basics",
    n: 1,
    title: "Basics of forex",
    summary: "What to analyse, and how the three big USD numbers move the dollar.",
    blocks: [
      {
        title: "Types of analysis",
        points: ["Technical: needed.", "Fundamentals: needed.", "Sentiment: not needed."],
      },
      {
        title: "Candlesticks",
        points: ["Study candles for two things: confirmations and patterns."],
      },
      {
        title: "Fundamentals in one line each",
        points: [
          "FOMC sets the interest rate (moves of 0.1–0.2%). A rate rise is good for the US dollar; a cut is bad.",
          "NFP is the jobs number (around 250k–300k is the reference). More jobs is good for the dollar; fewer is bad.",
          "CPI is the price of everyday goods. Falling prices are good for the dollar; rising prices are bad.",
        ],
      },
    ],
  },
  {
    id: "structure",
    n: 2,
    title: "Market structure marking",
    summary: "Impulse vs correction, the 2-candle retracement, and when a high or low is confirmed.",
    blocks: [
      {
        title: "Key ideas",
        points: [
          "Impulse = waves in the trend direction. Retracement (correction) = waves against it.",
          "We never trade the retracement.",
          "A single candle closing beyond the last confirmed high or low confirms the opposite point.",
          "Mark the last support and the last resistance in the market.",
        ],
      },
      {
        title: "2-candle retracement (2CR)",
        points: [
          "Two consecutive candles, one after the other.",
          "Both red (in a bullish leg) or both green (in a bearish leg).",
          "Bullish retracement: the 2nd candle's body closes below the 1st candle's low (wick).",
          "Bearish retracement: the 2nd candle's body closes above the 1st candle's high (wick).",
        ],
      },
      {
        title: "Bullish structure",
        diagram: "structure",
        points: [
          "Buying waves are the impulse; selling waves are the retracement.",
          "In a bullish structure the HIGH is confirmed first: by a 2-candle retracement.",
          "The LOW is confirmed when 1 candle closes above the last confirmed high.",
          "Don't look for a new 2-candle retracement before the previous high is broken.",
        ],
      },
      {
        title: "Bearish structure",
        points: [
          "Selling waves are the impulse; buying waves are the retracement.",
          "In a bearish structure the LOW is confirmed first: by a 2-candle retracement (2 green candles, the 2nd closing above the 1st).",
          "The HIGH is confirmed when 1 candle closes below the last confirmed low.",
          "Don't look for a new 2-candle retracement before the previous low is broken.",
        ],
      },
    ],
  },
  {
    id: "choch",
    n: 3,
    title: "CHOCH, SBR / RBS & QML levels",
    summary: "The change of character and the three levels you trade after it.",
    blocks: [
      {
        title: "Bullish CHOCH",
        diagram: "choch",
        points: [
          "2 candles closing above the last resistance in the market confirm the bullish CHOCH.",
          "Both don't have to be green: the 1st must be green, the 2nd can be either colour, but both must close above the last resistance.",
          "Then draw 3 levels to buy from: RBS (resistance becomes support), A++ and DB (double bottom).",
          "A++ works best because it offers the smallest stop loss.",
          "Mark every level from the wick plus 1% of the body.",
        ],
      },
      {
        title: "Bearish CHOCH",
        points: [
          "2 candles closing below the last support in the market confirm the bearish CHOCH.",
          "The 1st must be red; the 2nd can be either colour, but both must close below the last support.",
          "Then draw 3 levels to sell from: SBR (support becomes resistance), A++ and DT (double top).",
          "Mark every level from the wick plus 1% of the body.",
        ],
      },
      {
        title: "Remember",
        points: [
          "The best setup is the A++ level.",
          "A++ is the QML (quasimodo level).",
          "Examples in the course: USDJPY daily, XAUUSD 1H and 1m.",
        ],
      },
    ],
  },
  {
    id: "engulfing",
    n: 4,
    title: "Engulfing retracement & double CHOCH",
    summary: "Two lower-probability patterns (20–30%) and how to handle them.",
    blocks: [
      {
        title: "Engulfing candle retracement",
        diagram: "engulfing",
        points: [
          "Needs an engulfing, big candle.",
          "The big candle engulfs the previous 1 big candle or at least 2 small candles.",
          "If it engulfs 1 candle, both candles must be big for it to count.",
          "Works only on the 4H and Daily timeframes.",
        ],
        note: "Mostly seen in minor pairs. Probability is low (20–30%): most retracements are 2-candle retracements.",
      },
      {
        title: "Double CHOCH",
        diagram: "doubleChoch",
        points: [
          "After a double CHOCH confirmation, do nothing at first.",
          "Mark ONE more level.",
          "Bearish CHOCH then bullish CHOCH: add 1 more level and look for buys from every level.",
          "Bullish CHOCH then bearish CHOCH: add 1 more level and look for sells from every level.",
        ],
        note: "Double CHOCH probability is low (20–30%).",
      },
    ],
  },
  {
    id: "supply-demand",
    n: 5,
    title: "Supply & demand",
    summary: "The opposite candle before an impulse, and how to confirm an entry on it.",
    blocks: [
      {
        title: "Conditions",
        diagram: "supplyDemand",
        points: [
          "Most of the time a supply or demand level sits near TJL 2.",
          "The zone is the opposite candle just before the impulse move.",
          "Supply candle is green: mark from its open to its high.",
          "Demand candle is red: mark from its open to its low.",
        ],
      },
      {
        title: "Entry confirmation on supply & demand",
        table: CONFIRMATION_TABLE,
        note: "Use the candle confirmation for normal zones and the CHOCH confirmation when the zone is big.",
      },
    ],
  },
  {
    id: "internal",
    n: 6,
    title: "Internal structure shift & TJL",
    summary: "The 5-wave CHOCH (ISS) and trend joining levels.",
    blocks: [
      {
        title: "Internal structure shift (5-wave CHOCH)",
        diagram: "iss",
        points: [
          "Look at the last impulse move, in the opposite direction.",
          "Inside the last impulse (between its levels 2 and 3), price must form 5 waves with 2-candle retracements: that is the ISS, or 5-wave CHOCH.",
          "5 waves must form against the last impulse, on the same timeframe, to confirm it.",
          "Levels 3 and 4 then become the trading areas: enter from the 3–4 level wick (sell in a bearish ISS, buy in a bullish ISS).",
          "It usually signals big players getting ready, while a normal CHOCH takes longer, so use it when you see it forming.",
          "Preferred timeframe is 1H; on gold you can also use 15m.",
        ],
      },
      {
        title: "Trend joining levels (TJL)",
        diagram: "tjl",
        points: [
          "TJL is an A+ setup.",
          "In a 1-2-3 move, level 1 is TJL 1 and level 2 (the last support / resistance) is TJL 2.",
          "TJLs are activated only after a new high or low is confirmed.",
          "TJL 2 is the A+ setup.",
        ],
      },
    ],
  },
  {
    id: "news",
    n: 7,
    title: "Fundamentals & news trading",
    summary: "The five USD releases that matter and what they do to the dollar and gold.",
    blocks: [
      {
        title: "CPI: Consumer Price Index",
        points: [
          "Healthy inflation is 3–4%.",
          "Inflation moving lower (e.g. from 0.6% to 0.5%) is good for the US dollar.",
          "It shows the rise in prices of goods and services and predicts overall price moves in the major pairs.",
          "Released in the 2nd week of the month.",
        ],
      },
      {
        title: "FOMC: interest rates",
        points: [
          "Interest rates are decided in this meeting.",
          "Higher rates are better for the country's currency.",
          "US rate at the time of the course: 5.50%.",
          "Rate cuts are good for gold (gold made an all-time high on the cut news).",
          "Very volatile; usually released around 11:30 PM IST.",
        ],
      },
      {
        title: "NFP: non-farm payrolls",
        points: [
          "Change in private-sector employment, excluding farm workers.",
          "Higher than forecast: more people employed, good for the US dollar, bad for XAUUSD.",
          "Lower than forecast: jobs were lost, bad for the US dollar, good for XAUUSD.",
          "Released in the 1st week of the month.",
        ],
      },
      {
        title: "Unemployment claims",
        points: [
          "How many people lost or found jobs, published by the US government.",
          "Lower than forecast: fewer people unemployed (good for the dollar).",
          "Higher than forecast: more people unemployed (bad for the dollar).",
          "Read it as the opposite of NFP in terms of the number.",
        ],
      },
      {
        title: "GDP: gross domestic product",
        points: [
          "The higher the GDP, the stronger the currency.",
          "Hunger index, poverty, safety index and per-capita income all feed into it.",
        ],
      },
    ],
  },
  {
    id: "mtf",
    n: 8,
    title: "Multi-timeframe analysis",
    summary: "Daily → 4H → 1H, and which levels to follow in each of the three conditions.",
    blocks: [
      {
        title: "Process",
        points: [
          "Always start with the daily timeframe.",
          "Mark structure and its levels on the daily.",
          "Then move to 4H and mark its levels.",
          "The major trend is set by the 4H and daily levels only.",
          "Bias is never decided below 1H: anything smaller is scalping, not directional trading.",
        ],
      },
      {
        title: "Condition 1: all aligned",
        points: [
          "Daily, 4H and 1H all point the same way.",
          "Follow the 1H TJL or structure levels (or demand / supply).",
          "Entry confirmation: a 1–5m candle, or a 1m CHOCH.",
        ],
      },
      {
        title: "Condition 2: 1H against 4H and daily",
        points: [
          "1H is opposite to the 4H and daily.",
          "Follow the 4H TJL or structure levels.",
          "Entry confirmation: 5m CHOCH.",
        ],
      },
      {
        title: "Condition 3: 1H and 4H against daily",
        points: [
          "1H and 4H are both opposite to the daily.",
          "Follow the daily TJL or structure levels.",
          "Entry confirmation: 1H CHOCH.",
        ],
      },
    ],
  },
  {
    id: "psychology",
    n: 9,
    title: "Psychology & risk",
    summary: "The 17 problems, the fixes the course gives, and the two-trade day.",
    blocks: [
      {
        title: "The 17 problems",
        points: [
          "Fear · FOMO · Discipline · Consistency · Confidence · Revenge trading · Past losses · Over-confidence · Greed",
          "Patience · Holding profits · Risk management · Emotions · Money management · Self-doubt · Over-analysis · Execution",
        ],
      },
      { title: "Discipline", points: ["Discipline is everything: the whole game turns around it."] },
      {
        title: "Fear (of loss, of entering)",
        points: ["1H is the best timeframe.", "Take only TJL 2, QML or A++ levels.", "Use the confirmation table below."],
        table: CONFIRMATION_TABLE,
      },
      { title: "Consistency", points: ["1 strategy, 1 setup, only A++: trade it for 1 month."] },
      {
        title: "Risk management: 2 trades a day",
        points: [
          "Scenario A: 1st trade in the London session, A++ only. If it wins, the 2nd in New York, A++ only, risking just 30% of the 1st trade's profit.",
          "Scenario B: 1st trade in London, A++ only. If it loses, the 2nd in New York, A++ only, with half the lots of the London trade. Win or lose, you're done for the day.",
        ],
        note: "Welcome to discipline trading. Your blueprint is stricter: no trade after a win, and London stays blocked. Your rules come first.",
      },
      {
        title: "Over-confidence",
        points: ["If your level works 70–80% of the time, always wait for your level.", "Never place a trade without confirmation."],
      },
      { title: "Greed", points: ["Buy TP: the last confirmed high.", "Sell TP: the last confirmed low."] },
    ],
  },
];

// ── Multi-timeframe condition finder ────────────────────────────────────────

export type Bias = "bull" | "bear";
export interface MtfAdvice {
  condition?: 1 | 2 | 3;
  title: string;
  follow: string;
  confirm: string;
  direction?: Bias;
}

export function mtfCondition(d: Bias, h4: Bias, h1: Bias): MtfAdvice {
  if (d === h4 && h4 === h1) return { condition: 1, title: "Condition 1: all aligned", follow: "1H TJL or structure levels", confirm: "1–5m candle or 1m CHOCH", direction: d };
  if (d === h4) return { condition: 2, title: "Condition 2: 1H against 4H & daily", follow: "4H TJL or structure levels", confirm: "5m CHOCH", direction: d };
  if (h4 === h1) return { condition: 3, title: "Condition 3: 1H & 4H against daily", follow: "Daily TJL or structure levels", confirm: "1H CHOCH", direction: d };
  return { title: "Not a playbook condition", follow: "4H disagrees with the daily while 1H agrees: wait for 4H and daily to align", confirm: "No trade" };
}

// ── Blueprint additions ─────────────────────────────────────────────────────

export const PLAYBOOK_COMPONENTS: StrategyComponent[] = [
  { id: "pb-ltfconf", name: "LTF confirmation", description: "Confirmation on the lower timeframe before entry. 1H level → 5m candle, 15m level → 1m candle. Big zone: 1D → 1H CHOCH, 4H → 5m CHOCH, 1H → 1m CHOCH.", type: "required", weight: 4 },
  { id: "pb-choch", name: "CHOCH confirmed", description: "2 candles close beyond the last resistance (bullish) or last support (bearish). The 1st candle must be in the new direction.", type: "bonus", weight: 3 },
  { id: "pb-rbs", name: "RBS / SBR level", description: "Resistance becomes support (buys) or support becomes resistance (sells) at the CHOCH level. Mark wick + 1% of body.", type: "optional", weight: 2 },
  { id: "pb-iss", name: "Internal structure shift", description: "5-wave CHOCH with 2-candle retracements inside the last impulse; trade from the level 3–4 wick. 1H preferred; 15m on gold.", type: "bonus", weight: 3 },
  { id: "pb-sd", name: "Supply / demand zone", description: "Opposite candle before the impulse. Supply: green candle, open → high. Demand: red candle, open → low. Usually near TJL 2.", type: "bonus", weight: 2 },
  { id: "pb-engulf", name: "Engulfing retracement", description: "Big candle engulfs 1 big or 2+ small candles. 4H and daily only; 20–30% probability.", type: "optional", weight: 1 },
  { id: "pb-dchoch", name: "Double CHOCH level", description: "After a double CHOCH, wait and mark one more level; trade from every level in the new direction. 20–30% probability.", type: "optional", weight: 1 },
];

export const PLAYBOOK_MODELS: EntryModel[] = [
  { id: "pb-m-app", name: "CHOCH → A++ (QML)", description: "After a confirmed CHOCH, enter at the A++ / QML level (smallest SL, best setup) on LTF confirmation.", requiredComponentIds: ["pb-choch", "c-qml", "pb-ltfconf"] },
  { id: "pb-m-rbs", name: "CHOCH → RBS / SBR", description: "After a confirmed CHOCH, enter at the RBS (buys) or SBR (sells) level on LTF confirmation.", requiredComponentIds: ["pb-choch", "pb-rbs", "pb-ltfconf"] },
  { id: "pb-m-dtdb", name: "CHOCH → DB / DT level", description: "After a confirmed CHOCH, enter at the double bottom (buys) or double top (sells) level on LTF confirmation.", requiredComponentIds: ["pb-choch", "c-dtdb", "pb-ltfconf"] },
  { id: "pb-m-tjl2", name: "TJL 2 (A+ setup)", description: "Once a new high or low is confirmed, enter at TJL 2 (the last support / resistance) on LTF confirmation.", requiredComponentIds: ["c-tjl", "pb-ltfconf"] },
  { id: "pb-m-sd", name: "Supply / demand", description: "Enter at a pending supply or demand zone on the confirmation from the table.", requiredComponentIds: ["pb-sd", "pb-ltfconf"] },
  { id: "pb-m-iss", name: "ISS levels 3–4", description: "After a 5-wave CHOCH inside the last impulse, enter from the level 3–4 wick.", requiredComponentIds: ["pb-iss", "pb-ltfconf"] },
];

type NewRule = Omit<Rule, "id" | "number"> & { id: string };
export const PLAYBOOK_RULES: NewRule[] = [
  { id: "pb-r-retrace", text: "Never trade the retracement; trade with the impulse", category: "Entry", severity: "Critical", checkMethod: "Manual" },
  { id: "pb-r-confirm", text: "Never place a trade without LTF confirmation (see the confirmation table)", category: "Entry", severity: "Critical", checkMethod: "Manual" },
  { id: "pb-r-bias", text: "Decide bias on 1H or higher only: start Daily → 4H → 1H and name the MTF condition", category: "Pre-trade", severity: "Major", checkMethod: "Manual" },
  { id: "pb-r-wait", text: "Wait for your level; don't chase price", category: "Entry", severity: "Major", checkMethod: "Manual" },
  { id: "pb-r-wick", text: "Mark every level from the wick plus 1% of the body", category: "Pre-trade", severity: "Minor", checkMethod: "Manual" },
  { id: "pb-r-tp", text: "TP buys at the last confirmed high, sells at the last confirmed low", category: "Management", severity: "Major", checkMethod: "Manual" },
  { id: "pb-r-half", text: "If the 1st trade loses, the 2nd uses half the lots; after the 2nd trade, stop for the day", category: "Risk", severity: "Major", checkMethod: "Manual" },
];

export const PLAYBOOK_TP_RULE = "Buys: TP at the last confirmed high. Sells: TP at the last confirmed low.";
const OLD_SEED_TP = "TP1 at the 1:2 extension; TP2 at the opposing liquidity (placeholder).";

/** Fuller descriptions for the seed components, from the course notes. */
export const PLAYBOOK_DESCRIPTIONS: Record<string, { old: string; next: string }> = {
  "c-mta": { old: "Trend identified with multi-timeframe analysis before entry.", next: "Daily → 4H → 1H. Major trend from 4H and daily only; never decide bias below 1H. Name the MTF condition (1 aligned, 2 1H against, 3 1H+4H against daily)." },
  "c-tjl": { old: "TJL structure present.", next: "Trend joining level: in a 1-2-3 move, level 1 is TJL 1 and level 2 (last support / resistance) is TJL 2, the A+ setup. Active only after a new high / low is confirmed." },
  "c-qml": { old: "Quasimodo level present.", next: "QML is the A++ level drawn after a CHOCH: the best setup, offering the smallest stop loss. Mark wick + 1% of body." },
  "c-dtdb": { old: "Double top or double bottom at the reaction point.", next: "DB level (after a bullish CHOCH) or DT level (after a bearish CHOCH): the 3rd level, at the extreme point 3." },
  "c-2cr": { old: "Two-candle retracement into the entry zone.", next: "Two consecutive opposite candles; the 2nd body closes beyond the 1st candle's wick. Confirms the high (bullish) or low (bearish)." },
};

/** What adding the playbook to `v` would add. */
export function playbookDiff(v: StrategyVersion) {
  const has = (ids: string[], id: string) => ids.includes(id);
  return {
    components: PLAYBOOK_COMPONENTS.filter((c) => !has(v.components.map((x) => x.id), c.id)),
    models: PLAYBOOK_MODELS.filter((m) => !has(v.entryModels.map((x) => x.id), m.id)),
    rules: PLAYBOOK_RULES.filter((r) => !has(v.rules.map((x) => x.id), r.id)),
  };
}

/** Merge the playbook into a blueprint without touching anything the trader changed. */
export function applyPlaybook(v: StrategyVersion): StrategyVersion {
  const diff = playbookDiff(v);
  const componentIds = new Set([...v.components, ...diff.components].map((c) => c.id));
  return {
    ...v,
    tpRule: v.tpRule === OLD_SEED_TP ? PLAYBOOK_TP_RULE : v.tpRule,
    components: [
      ...v.components.map((c) => {
        const d = PLAYBOOK_DESCRIPTIONS[c.id];
        return d && c.description === d.old ? { ...c, description: d.next } : c;
      }),
      ...diff.components,
    ],
    // Skip a model whose components the trader deleted.
    entryModels: [...v.entryModels, ...diff.models.filter((m) => m.requiredComponentIds.every((id) => componentIds.has(id)))],
    rules: [...v.rules, ...diff.rules.map((r, i) => ({ ...r, number: v.rules.length + i + 1 }))],
  };
}
