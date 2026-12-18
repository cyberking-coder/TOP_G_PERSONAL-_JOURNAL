import type { StrategyVersion, Trade } from "./types";
import { gradeSetup, modelLabel, relevantComponentIds } from "./grading";
import { fmtMoney, fmtR } from "./calc";
import { utcIsoToIst } from "./time";
import { compliance } from "./rules";

/** Rule checks that judge the trade, leaving out "journal every trade": the review is part of journaling it. */
function tradeChecks(t: Trade, v: StrategyVersion) {
  const skip = new Set(v.rules.filter((r) => r.autoCheckKey === "journal_complete").map((r) => r.id));
  const checks = t.ruleChecks.filter((c) => !skip.has(c.ruleId));
  return { checks, pct: compliance({ ...v, rules: v.rules.filter((r) => !skip.has(r.id)) }, checks).pct };
}

/** Step 3 of logging a trade: what went right and wrong against the TOPG playbook, and a 1–10 score. */

export const POSITIVE_EMOTIONS = ["Calm", "Disciplined", "Confident", "Patient"];

const MISTAKE_TIPS: Record<string, string> = {
  "Traded the retracement": "Trade with the impulse. Let the retracement finish at your level, then enter on LTF confirmation.",
  "No LTF confirmation": "Never enter without LTF confirmation: 1H level → 5m candle, 15m level → 1m candle.",
  "Didn't wait for level": "Wait for price to reach your marked level. Don't chase.",
  "Bias below 1H": "Decide bias on Daily → 4H → 1H only. Below 1H is scalping, not directional trading.",
  "Skipped MTA": "Do MTA Daily → 4H → 1H before every trade and name the MTF condition.",
  "Not an A++ / A+ setup": "Take only A++ (QML) and A+ (TJL 2) setups.",
  "Level not marked wick + 1%": "Mark every level from the wick plus 1% of the body.",
  "Moved SL": "Never move the SL. Place it beyond the wick of the level you trade.",
  "Greedy TP": "TP at the last confirmed high (buys) or low (sells). Not further.",
  "Closed profits early": "Let the trade reach the planned TP; manage only by your half-close rule.",
  "Overtrading": "Max 2 trades a day, and stop after the first win.",
  "Revenge trade": "After a loss, step away. The next trade needs a fresh A+ setup.",
  "Off-session": "Trade Asia and New York only. Skip London.",
  "Over-analysis": "Stick to the checklist: structure, MTA, level, LTF confirmation. Nothing else.",
};

const EMOTION_TIPS: Record<string, string> = {
  Fear: "Trust the plan: the SL already defines the risk.",
  FOMO: "If price left without you, let it go. Another setup will come.",
  Greedy: "Take TP at the planned level.",
  Revenge: "After a loss, step away. Don't try to win it back.",
  "Over-confident": "Same lot size after wins; rule 1 stops you after the first win.",
  "Self-doubt": "If the checklist is complete, take the trade.",
  Impatient: "Wait for your level and the LTF confirmation candle.",
  Hesitant: "Prepare the plan before the session so the entry is automatic.",
};

export interface ReviewItem {
  text: string;
  tip?: string;
}

export interface ScorePart {
  label: string;
  value: number;
  max: number;
}

export interface TradeReview {
  right: ReviewItem[];
  wrong: ReviewItem[];
  parts: ScorePart[];
  /** Process score, 1–10, rounded to a whole number. Not based on P&L. */
  score: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export function analyzeTrade(t: Trade, v: StrategyVersion): TradeReview {
  const right: ReviewItem[] = [];
  const wrong: ReviewItem[] = [];
  const missed = t.entryType === "missed";
  const label = modelLabel(v, t.entryModelId);
  const model = label ? { name: label } : undefined;
  const g = gradeSetup(v, t.componentIds, t.entryModelId);
  const grade = t.setupGrade ?? g.grade;
  const relevant = relevantComponentIds(v, t.entryModelId);
  const present = v.components.filter((c) => relevant.has(c.id) && t.componentIds.includes(c.id)).map((c) => c.name);

  // Setup
  if (!model) wrong.push({ text: "No entry model chosen", tip: "Name the setup before you enter: TJL, QML, DT, DB…" });
  if (g.missingRequired.length === 0) right.push({ text: `Every required item was there (${list(present.slice(0, 4))}${present.length > 4 ? "…" : ""})` });
  else for (const name of g.missingRequired) {
    const c = v.components.find((x) => x.name === name);
    wrong.push({ text: `Missing: ${name}`, tip: c?.description || "If the setup doesn't appear, don't trade." });
  }
  if (grade === "A+" || grade === "A") right.push({ text: `Grade ${grade} setup${model ? ` (${model.name})` : ""}` });
  else wrong.push({ text: `Grade ${grade} setup`, tip: "Take only A++ / A+ setups: every required item plus bonus confluence." });

  // Bias and MTA
  if (t.biasTf && ["M1", "M3", "M5", "M15", "M30"].includes(t.biasTf)) wrong.push({ text: `Bias decided on ${t.biasTf}`, tip: MISTAKE_TIPS["Bias below 1H"] });
  if (t.htfBias === "range") wrong.push({ text: "HTF was ranging", tip: "Wait for structure: a confirmed high / low or a CHOCH before trading." });
  else if (t.htfBias) {
    const withBias = (t.htfBias === "bullish") === (t.direction === "long");
    if (withBias) right.push({ text: `Traded with the ${t.htfBias} HTF bias` });
    else wrong.push({ text: `Went ${t.direction} against the ${t.htfBias} HTF bias`, tip: "Trade with the impulse of the higher timeframe, not the retracement." });
  } else wrong.push({ text: "No HTF bias recorded", tip: MISTAKE_TIPS["Skipped MTA"] });

  // Session
  const s = v.sessions.find((x) => x.name === t.session);
  if (s?.allowed) right.push({ text: `Inside an allowed session (${s.name})` });
  else wrong.push({ text: s ? `Traded the ${s.name} session, which you skip` : "Traded outside your sessions", tip: MISTAKE_TIPS["Off-session"] });

  // Execution
  if (!missed) {
    if (t.rPlanned !== undefined) {
      if (t.rPlanned >= v.minRR) right.push({ text: `Planned R:R 1:${t.rPlanned} (minimum 1:${v.minRR})` });
      else wrong.push({ text: `Planned R:R 1:${t.rPlanned}, below 1:${v.minRR}`, tip: "Skip setups where the last confirmed high / low gives less than the minimum R:R." });
    }
    if (t.slMoved === "no") right.push({ text: "Kept the SL where it was" });
    else if (t.slMoved) wrong.push({ text: `Moved the SL ${t.slMoved}`, tip: MISTAKE_TIPS["Moved SL"] });
    if (t.lots && Number(t.lots) > v.defaultLot) wrong.push({ text: `${t.lots} lots per position (plan: ${v.defaultLot})`, tip: `Use ${v.defaultLot} lots per position.` });
    if (t.exitReason === "tp") right.push({ text: "Held the trade to TP" });
  }

  // Rules
  const tc = tradeChecks(t, v);
  const checks = tc.checks.filter((c) => c.result !== "na");
  const followed = checks.filter((c) => c.result === "followed").length;
  const broken = tc.checks.filter((c) => c.result === "broken");
  if (checks.length && !broken.length) right.push({ text: `Followed all ${followed} rules you marked` });
  else if (followed) right.push({ text: `Followed ${followed} of ${checks.length} rules` });
  for (const c of broken) {
    const r = v.rules.find((x) => x.id === c.ruleId);
    if (r) wrong.push({ text: `Broke rule ${r.number}: ${r.text}`, tip: c.reason });
  }

  // Psychology
  const emotions = [...new Set([...t.emotionsBefore, ...t.emotionsDuring, ...t.emotionsAfter])];
  const good = emotions.filter((e) => POSITIVE_EMOTIONS.includes(e));
  const bad = emotions.filter((e) => !POSITIVE_EMOTIONS.includes(e));
  if (good.length) right.push({ text: `Stayed ${list(good.map((e) => e.toLowerCase()))}` });
  for (const e of bad) wrong.push({ text: `Felt ${e.toLowerCase()}`, tip: EMOTION_TIPS[e] });
  for (const m of t.mistakes) wrong.push({ text: m, tip: m === "Wrong lot" ? `Use ${v.defaultLot} lots per position.` : MISTAKE_TIPS[m] });

  // Score: rules 4, setup 3, execution 1.5, psychology 1.5.
  const rules = 4 * (tc.pct / 100);
  const setup = model ? ({ "A+": 3, A: 2.5, B: 1.5, C: 0.5 } as const)[grade] : 0;
  let exec = 1.5;
  if (t.slMoved === "wider") exec -= 0.75;
  if (!missed && t.rPlanned !== undefined && t.rPlanned < v.minRR) exec -= 0.5;
  if (t.htfBias && t.htfBias !== "range" && (t.htfBias === "bullish") !== (t.direction === "long")) exec -= 0.5;
  const mind = 1.5 - 0.5 * bad.length - 0.5 * t.mistakes.length;
  const parts: ScorePart[] = [
    { label: "Rules", value: round1(rules), max: 4 },
    { label: "Setup", value: setup, max: 3 },
    { label: "Execution", value: Math.max(0, exec), max: 1.5 },
    { label: "Psychology", value: Math.max(0, mind), max: 1.5 },
  ];
  const total = parts.reduce((s, p) => s + p.value, 0);
  return { right, wrong, parts, score: Math.min(10, Math.max(1, Math.round(total))) };
}

/** Pre-trade analysis, post-trade review and lessons, written from what was journaled. */
export function autoReview(t: Trade, v: StrategyVersion, r: TradeReview = analyzeTrade(t, v)) {
  const label = modelLabel(v, t.entryModelId);
  const model = label ? { name: label } : undefined;
  const time = utcIsoToIst(t.entryAtUtc).time;
  const relevant = relevantComponentIds(v, t.entryModelId);
  const present = v.components.filter((c) => relevant.has(c.id) && t.componentIds.includes(c.id)).map((c) => c.name);
  const g = gradeSetup(v, t.componentIds, t.entryModelId);
  const missed = t.entryType === "missed";

  const pre = [
    `${t.direction === "long" ? "Long" : "Short"} ${t.instrument} on ${t.date} at ${time} IST (${t.session}), entry model ${model?.name ?? "not set"}.`,
    t.htfBias ? `HTF bias ${t.htfBias} from ${t.biasTf ?? "1H"} MTA; confirmation on ${t.entryTf ?? "LTF"}.` : "No HTF bias recorded.",
    `Setup grade ${t.setupGrade ?? g.grade}${present.length ? `: ${list(present)}` : ""}.${g.missingRequired.length ? ` Missing ${list(g.missingRequired)}.` : ""}`,
    t.entryPrice ? `Plan: entry ${t.entryPrice}, SL ${t.sl ?? "—"}, TP ${t.tp1 ?? "—"}${t.rPlanned !== undefined ? ` (1:${t.rPlanned})` : ""}, ${t.positions ?? 1} × ${t.lots ?? v.defaultLot} lots.` : "",
    t.setupNotes?.trim() ?? "",
  ].filter(Boolean).join(" ");

  const reasons: Record<string, string> = { tp: "TP hit", sl: "SL hit", be: "closed at breakeven", manual: "closed manually", partial: "partial close, then SL / TP" };
  const tc = tradeChecks(t, v);
  const broken = tc.checks.filter((c) => c.result === "broken").map((c) => v.rules.find((x) => x.id === c.ruleId)).filter(Boolean);
  const feel = (["Before", "During", "After"] as const)
    .map((w) => [w, t[`emotions${w}` as const]] as const)
    .filter(([, e]) => e.length)
    .map(([w, e]) => `${w.toLowerCase()}: ${e.join(", ").toLowerCase()}`);
  const post = [
    missed
      ? `Missed setup${t.missedReason ? `: ${t.missedReason}` : ""}.${t.hypotheticalR !== undefined ? ` It would have made ${fmtR(t.hypotheticalR)}.` : ""}`
      : t.status === "open" ? "Trade still open." : `Result ${fmtMoney(t.pnl)}${t.rRealized !== undefined ? ` (${fmtR(t.rRealized)})` : ""}${t.exitReason ? `, ${reasons[t.exitReason]}` : ""}${t.exitPrice ? ` at ${t.exitPrice}` : ""}.`,
    t.slMoved ? (t.slMoved === "no" ? "SL not moved." : `SL moved ${t.slMoved}.`) : "",
    broken.length ? `Broke ${broken.map((x) => `rule ${x!.number}`).join(", ")} (${tc.pct}% followed).` : `Rules ${tc.pct}% followed.`,
    feel.length ? `Emotions ${feel.join("; ")}.` : "",
    t.mistakes.length ? `Mistakes: ${t.mistakes.join(", ")}.` : "",
  ].filter(Boolean).join(" ");

  const tips = [...new Set(r.wrong.map((w) => w.tip).filter((x): x is string => !!x))].slice(0, 4);
  const lessons = tips.length
    ? tips.map((x) => `• ${x}`).join("\n")
    : `• Clean trade. Repeat exactly this process${model ? ` on the next ${model.name}` : ""}.`;
  return { preAnalysis: pre, postReview: post, lessons };
}
