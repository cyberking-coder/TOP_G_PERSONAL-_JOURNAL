import type { StrategyVersion, Trade } from "./types";
import { TOPG_COMPONENTS, TOPG_DESCRIPTION, TOPG_MODELS, TOPG_RULES, TOPG_SL_RULE, TOPG_TP_RULE } from "./seed";
import { joinModelIds, modelIds } from "./grading";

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

// ── Upgrade an older blueprint to the TOPG playbook ─────────────────────────

/** Items from the first draft (SMT divergence, Fib levels) that aren't part of TOPG. */
const RETIRED = new Set([
  "c-smt", "c-fib05", "c-fib15", "c-2cr", "pb-r-bias",
  // Entry models replaced by the trader's own list (TJL, QML, DT, DB, M15 A+ …).
  "m-smt-qml", "m-smt-dtdb", "m-smt-tjl", "m-2cr",
  "pb-m-app", "pb-m-rbs", "pb-m-dtdb", "pb-m-tjl2", "pb-m-sd", "pb-m-iss", "pb-m-dchoch", "pb-m-engulf",
]);
const NOT_TOPG = /\bSMT\b|\bfib\b|placeholder/i;
/** The trader's own daily, session and risk rules: never replaced. */
const OWN_RULES = new Set(["r1", "r3", "r4", "r6", "r8", "r10"]);

/** True while `v` still has retired items or lacks part of the playbook. */
export function needsTopgUpgrade(v: StrategyVersion): boolean {
  const ids = new Set([...v.components, ...v.entryModels, ...v.rules].map((x) => x.id));
  if ([...ids].some((id) => RETIRED.has(id))) return true;
  if ([...TOPG_COMPONENTS, ...TOPG_MODELS, ...TOPG_RULES].some((x) => !ids.has(x.id))) return true;
  return [v.description, v.slRule, v.tpRule, ...v.rules.map((r) => r.text), ...v.components.map((c) => `${c.name} ${c.description}`)].some((t) => NOT_TOPG.test(t));
}

/**
 * Rebuild a blueprint around the TOPG playbook: drop SMT / Fib items, add the
 * playbook's components, entry models and rules, and keep the trader's own
 * rules, sessions, risk numbers, example images and custom additions.
 */
export function upgradeToTopg(v: StrategyVersion): StrategyVersion {
  const canonicalIds = new Set([...TOPG_COMPONENTS, ...TOPG_MODELS, ...TOPG_RULES].map((x) => x.id));
  const custom = <T extends { id: string }>(xs: T[]) => xs.filter((x) => !RETIRED.has(x.id) && !canonicalIds.has(x.id));
  const oldC = new Map(v.components.map((c) => [c.id, c]));
  const oldM = new Map(v.entryModels.map((m) => [m.id, m]));
  const oldR = new Map(v.rules.map((r) => [r.id, r]));

  const components = [
    ...TOPG_COMPONENTS.map((c) => ({ ...c, exampleImage: oldC.get(c.id)?.exampleImage })),
    ...custom(v.components).filter((c) => !NOT_TOPG.test(`${c.name} ${c.description}`)),
  ];
  const componentIds = new Set(components.map((c) => c.id));
  const entryModels = [
    ...TOPG_MODELS.map((m) => ({ ...m, requiredComponentIds: [...m.requiredComponentIds], exampleImage: oldM.get(m.id)?.exampleImage })),
    ...custom(v.entryModels)
      .filter((m) => !NOT_TOPG.test(`${m.name} ${m.description}`))
      .map((m) => ({ ...m, requiredComponentIds: m.requiredComponentIds.filter((id) => componentIds.has(id)) })),
  ];
  const rules = [
    ...TOPG_RULES.map((r) => {
      const mine = oldR.get(r.id);
      return mine && (OWN_RULES.has(r.id) || !NOT_TOPG.test(mine.text)) && mine.text !== "Do MTA and identify the trend before trading" ? { ...mine } : { ...r };
    }),
    ...custom(v.rules).filter((r) => !NOT_TOPG.test(r.text)),
  ].map((r, i) => ({ ...r, number: i + 1 }));

  return {
    ...v,
    description: NOT_TOPG.test(v.description) ? TOPG_DESCRIPTION : v.description,
    slRule: NOT_TOPG.test(v.slRule) ? TOPG_SL_RULE : v.slRule,
    tpRule: NOT_TOPG.test(v.tpRule) ? TOPG_TP_RULE : v.tpRule,
    components: components.map((c) => (c.exampleImage ? c : (({ exampleImage: _e, ...rest }) => rest)(c))),
    entryModels: entryModels.map((m) => (m.exampleImage ? m : (({ exampleImage: _e, ...rest }) => rest)(m))),
    rules,
  };
}

/** What the upgrade adds and removes, for the Blueprint banner. */
export function topgUpgradeSummary(v: StrategyVersion) {
  const next = upgradeToTopg(v);
  const ids = (xs: { id: string }[]) => new Set(xs.map((x) => x.id));
  const before = ids([...v.components, ...v.entryModels, ...v.rules]);
  const after = ids([...next.components, ...next.entryModels, ...next.rules]);
  return {
    added: [...after].filter((id) => !before.has(id)).length,
    removed: [...before].filter((id) => !after.has(id)).length,
  };
}

/**
 * Move a trade logged under an older (SMT / Fib) blueprint onto the current
 * TOPG one, so its journal shows the TOPG checklist. The entry model is matched
 * by name (an old "Double Top/Bottom" becomes DT for sells and DB for buys);
 * components and rule marks that exist in both versions are kept.
 */
export function moveTradeToVersion(t: Trade, from: StrategyVersion, to: StrategyVersion): Trade {
  const byName = (n: string) => to.entryModels.find((m) => m.name === n);
  const mapOne = (id: string) => {
    const oldName = from.entryModels.find((m) => m.id === id)?.name ?? "";
    let model = to.entryModels.find((m) => m.id === id);
    if (!model && /double top|double bottom|\bD[BT]\b/i.test(oldName)) model = byName(t.direction === "short" ? "DT" : "DB");
    if (!model) model = to.entryModels.find((m) => new RegExp(`\\b${m.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(oldName));
    return model;
  };
  const models = modelIds(t.entryModelId).map(mapOne).filter((m): m is NonNullable<typeof m> => !!m);
  const ids = new Set(to.components.map((c) => c.id));
  const rules = new Set(to.rules.map((r) => r.id));
  return {
    ...t,
    versionId: to.id,
    entryModelId: joinModelIds(models.map((m) => m.id)),
    componentIds: [...new Set([...t.componentIds.filter((id) => ids.has(id)), ...models.flatMap((m) => m.requiredComponentIds)])],
    ruleChecks: t.ruleChecks.filter((c) => rules.has(c.ruleId)),
    gradeOverridden: false,
  };
}
