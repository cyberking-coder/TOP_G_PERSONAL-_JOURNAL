import { modelLabel } from "./grading";
import type { StrategyVersion, Trade } from "./types";
import { costPerRule, followedVsBroken, groupBy, isResult, stats } from "./analytics";

// Analysis built on the TOPG journal: mistakes, emotions, review scores, HTF bias.

const pnl = (t: Trade) => Number(t.pnl ?? 0);
const byTime = (a: Trade, b: Trade) => a.entryAtUtc.localeCompare(b.entryAtUtc) || a.seq - b.seq;

export interface TagRow { key: string; count: number; wins: number; pnl: number }

/** P&L and win count per tag (mistake, emotion…), worst P&L first. */
export function tagStats(trades: Trade[], pick: (t: Trade) => string[], limit = 6): TagRow[] {
  const m = new Map<string, TagRow>();
  for (const t of trades) {
    const res = isResult(t);
    const p = res ? pnl(t) : 0;
    for (const tag of pick(t)) {
      const r = m.get(tag) ?? { key: tag, count: 0, wins: 0, pnl: 0 };
      r.count++;
      if (res && p > 0) r.wins++;
      r.pnl += p;
      m.set(tag, r);
    }
  }
  return [...m.values()].sort((a, b) => a.pnl - b.pnl || b.count - a.count).slice(0, limit);
}

export const R_BUCKETS = ["≤ −1.5R", "−1R", "−0.5R", "0R", "+0.5R", "+1R", "+2R", "≥ +3R"];

/** How many closed trades landed in each realized-R bucket. */
export function rDistribution(trades: Trade[]) {
  const counts = R_BUCKETS.map((key) => ({ key, count: 0, positive: !key.includes("−") && key !== "0R" }));
  for (const t of trades.filter(isResult)) {
    const r = t.rRealized;
    if (r === undefined) continue;
    const i = r <= -1.25 ? 0 : r <= -0.75 ? 1 : r <= -0.25 ? 2 : r < 0.25 ? 3 : r < 0.75 ? 4 : r < 1.5 ? 5 : r < 2.5 ? 6 : 7;
    counts[i].count++;
  }
  return counts;
}

/** Results grouped by the 1–10 review score: does a well-executed trade pay? */
export function byScore(trades: Trade[]) {
  const rated = trades.filter((t) => t.rating !== undefined && t.entryType !== "missed");
  return [
    stats("8–10 · by the book", rated.filter((t) => t.rating! >= 8)),
    stats("5–7 · some slips", rated.filter((t) => t.rating! >= 5 && t.rating! < 8)),
    stats("1–4 · off plan", rated.filter((t) => t.rating! < 5)),
  ];
}

const withBias = (t: Trade) => (t.htfBias === "bullish" && t.direction === "long") || (t.htfBias === "bearish" && t.direction === "short");

/** With vs. against the recorded HTF bias. */
export function byBias(trades: Trade[]) {
  const logged = trades.filter((t) => t.entryType !== "missed" && t.htfBias);
  return [
    stats("With the HTF bias", logged.filter(withBias)),
    stats("Against the HTF bias", logged.filter((t) => t.htfBias !== "range" && !withBias(t))),
    stats("HTF ranging", logged.filter((t) => t.htfBias === "range")),
  ];
}

/** Trades taken on a day after that day's first win (rule 1). */
export function afterFirstWin(trades: Trade[]) {
  const days = new Map<string, Trade[]>();
  for (const t of trades.filter(isResult)) days.set(t.date, [...(days.get(t.date) ?? []), t]);
  return [...days.values()].flatMap((ts) => {
    const sorted = [...ts].sort(byTime);
    const i = sorted.findIndex((t) => pnl(t) > 0);
    return i >= 0 ? sorted.slice(i + 1) : [];
  });
}

export interface Insight { tone: "good" | "bad" | "info"; text: string }

const usd = (n: number) => `${n < 0 ? "-" : "+"}$${Math.abs(n).toFixed(2)}`;

/** Plain-language findings from the trades, strongest first. */
export function insights(trades: Trade[], versions: Map<string, StrategyVersion>): Insight[] {
  const out: Insight[] = [];
  const res = trades.filter(isResult);
  if (res.length < 2) return out;
  const modelOf = (t: Trade) => modelLabel(versions.get(t.versionId), t.entryModelId);

  const models = groupBy(res, (t) => modelOf(t)).filter((g) => g.count >= 2).sort((a, b) => (b.avgR ?? 0) - (a.avgR ?? 0));
  if (models[0] && (models[0].avgR ?? 0) > 0)
    out.push({ tone: "good", text: `${models[0].key} is your best entry model: ${models[0].count} trades, ${models[0].winRate.toFixed(0)}% win, ${(models[0].avgR ?? 0).toFixed(2)}R average.` });
  const worst = models[models.length - 1];
  if (models.length > 1 && worst.totalPnl < 0) out.push({ tone: "bad", text: `${worst.key} is losing money: ${usd(worst.totalPnl)} over ${worst.count} trades.` });

  const fvb = followedVsBroken(trades);
  if (fvb.clean.count && fvb.broken.count) {
    const gap = (fvb.clean.avgR ?? 0) - (fvb.broken.avgR ?? 0);
    if (gap > 0) out.push({ tone: "info", text: `Clean trades average ${(fvb.clean.avgR ?? 0).toFixed(2)}R; trades with a critical rule broken average ${(fvb.broken.avgR ?? 0).toFixed(2)}R. Following your rules is worth ${gap.toFixed(2)}R a trade.` });
  }
  const cost = costPerRule(trades, versions)[0];
  if (cost && cost.pnl < 0) out.push({ tone: "bad", text: `Breaking rule ${cost.label.replace(/^#(\d+) (.*)$/, '$1 ("$2")')} cost you ${usd(cost.pnl)} over ${cost.breaches} trade${cost.breaches === 1 ? "" : "s"}.` });

  const mistake = tagStats(res, (t) => t.mistakes, 1)[0];
  if (mistake && mistake.pnl < 0) out.push({ tone: "bad", text: `Your costliest mistake is "${mistake.key}": ${usd(mistake.pnl)} across ${mistake.count} trade${mistake.count === 1 ? "" : "s"}.` });

  const sessions = groupBy(res, (t) => t.session).filter((g) => g.count >= 2).sort((a, b) => b.totalPnl - a.totalPnl);
  if (sessions.length > 1) out.push({ tone: "info", text: `${sessions[0].key} is your best session (${usd(sessions[0].totalPnl)}); ${sessions[sessions.length - 1].key} is your weakest (${usd(sessions[sessions.length - 1].totalPnl)}).` });

  const [w, against] = byBias(trades);
  if (against.count && (against.avgR ?? 0) < (w.avgR ?? 0))
    out.push({ tone: "bad", text: `Against the HTF bias you average ${(against.avgR ?? 0).toFixed(2)}R vs ${(w.avgR ?? 0).toFixed(2)}R with it. Trade with the impulse.` });

  const late = afterFirstWin(trades);
  if (late.length) out.push({ tone: "bad", text: `${late.length} trade${late.length === 1 ? "" : "s"} taken after the day's first win (rule 1) made ${usd(late.reduce((s, t) => s + pnl(t), 0))}.` });
  return out.slice(0, 6);
}
