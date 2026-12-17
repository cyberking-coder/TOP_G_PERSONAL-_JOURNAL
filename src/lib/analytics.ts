import Decimal from "decimal.js";
import type { StrategyVersion, Trade } from "./types";
import { dec } from "./calc";
import { dayOfWeek, utcIsoToIst } from "./time";

export const isResult = (t: Trade) => t.entryType !== "missed" && t.status === "closed" && t.pnl !== undefined;
const pnlOf = (t: Trade) => dec(t.pnl) ?? new Decimal(0);
const byTime = (a: Trade, b: Trade) => a.entryAtUtc.localeCompare(b.entryAtUtc) || a.seq - b.seq;

export interface GroupStats {
  key: string;
  count: number;
  wins: number;
  winRate: number;
  totalPnl: number;
  expectancyR?: number;
  avgR?: number;
  compliance: number;
}

export function stats(key: string, trades: Trade[]): GroupStats {
  const res = trades.filter(isResult);
  const wins = res.filter((t) => pnlOf(t).gt(0)).length;
  const rs = res.map((t) => t.rRealized).filter((r): r is number => r !== undefined);
  const total = res.reduce((s, t) => s.plus(pnlOf(t)), new Decimal(0));
  const comp = trades.length ? trades.reduce((s, t) => s + t.compliancePct, 0) / trades.length : 0;
  return {
    key,
    count: res.length,
    wins,
    winRate: res.length ? (wins / res.length) * 100 : 0,
    totalPnl: total.toNumber(),
    expectancyR: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : undefined,
    avgR: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : undefined,
    compliance: Math.round(comp * 10) / 10,
  };
}

export function groupBy(trades: Trade[], keyFn: (t: Trade) => string | string[] | undefined): GroupStats[] {
  const m = new Map<string, Trade[]>();
  for (const t of trades) {
    const k = keyFn(t);
    for (const key of Array.isArray(k) ? k : k ? [k] : []) {
      if (!m.has(key)) m.set(key, []);
      m.get(key)!.push(t);
    }
  }
  return [...m.entries()].map(([k, ts]) => stats(k, ts)).sort((a, b) => b.totalPnl - a.totalPnl);
}

export interface Kpis {
  totalPnl: number;
  winRate: number;
  avgRR?: number;
  profitFactor?: number;
  expectancyR?: number;
  count: number;
  compliance: number;
  cleanStreak: number;
  avgRating?: number;
  avgWin?: number;
  avgLoss?: number;
  best?: Trade;
  worst?: Trade;
  missed: number;
}

export function kpis(trades: Trade[]): Kpis {
  const res = trades.filter(isResult);
  const wins = res.filter((t) => pnlOf(t).gt(0));
  const losses = res.filter((t) => pnlOf(t).lt(0));
  const grossWin = wins.reduce((s, t) => s.plus(pnlOf(t)), new Decimal(0));
  const grossLoss = losses.reduce((s, t) => s.plus(pnlOf(t)), new Decimal(0)).abs();
  const rr = trades.filter((t) => t.entryType !== "missed").map((t) => t.rPlanned).filter((r): r is number => r !== undefined);
  const rs = res.map((t) => t.rRealized).filter((r): r is number => r !== undefined);
  const ratings = trades.map((t) => t.rating).filter((r): r is number => r !== undefined);
  const logged = trades.filter((t) => t.entryType !== "missed");
  const sorted = [...res].sort((a, b) => pnlOf(a).cmp(pnlOf(b)));
  return {
    totalPnl: res.reduce((s, t) => s.plus(pnlOf(t)), new Decimal(0)).toNumber(),
    winRate: res.length ? (wins.length / res.length) * 100 : 0,
    avgRR: rr.length ? rr.reduce((a, b) => a + b, 0) / rr.length : undefined,
    profitFactor: grossLoss.isZero() ? (grossWin.gt(0) ? Infinity : undefined) : grossWin.div(grossLoss).toNumber(),
    expectancyR: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : undefined,
    count: logged.length,
    compliance: logged.length ? Math.round((logged.reduce((s, t) => s + t.compliancePct, 0) / logged.length) * 10) / 10 : 0,
    cleanStreak: streaks(trades).currentClean,
    avgRating: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : undefined,
    avgWin: wins.length ? grossWin.div(wins.length).toNumber() : undefined,
    avgLoss: losses.length ? grossLoss.div(losses.length).neg().toNumber() : undefined,
    best: sorted.length ? sorted[sorted.length - 1] : undefined,
    worst: sorted.length ? sorted[0] : undefined,
    missed: trades.filter((t) => t.entryType === "missed").length,
  };
}

export function equityCurve(trades: Trade[], startingBalance: number) {
  let bal = new Decimal(startingBalance);
  const pts = [{ label: "Start", equity: bal.toNumber(), pnl: 0 }];
  for (const t of trades.filter(isResult).sort(byTime)) {
    bal = bal.plus(pnlOf(t));
    pts.push({ label: `${t.date} · TG-${String(t.seq).padStart(4, "0")}`, equity: bal.toNumber(), pnl: pnlOf(t).toNumber() });
  }
  return pts;
}

export function monthly(trades: Trade[]) {
  const m = new Map<string, { month: string; pnl: Decimal; count: number }>();
  for (const t of trades.filter(isResult)) {
    const k = t.date.slice(0, 7);
    const e = m.get(k) ?? { month: k, pnl: new Decimal(0), count: 0 };
    e.pnl = e.pnl.plus(pnlOf(t));
    e.count++;
    m.set(k, e);
  }
  return [...m.values()].sort((a, b) => a.month.localeCompare(b.month)).map((e) => ({ month: e.month, pnl: e.pnl.toNumber(), count: e.count }));
}

export function byDay(trades: Trade[]) {
  const m = new Map<string, { pnl: Decimal; count: number; comp: number }>();
  for (const t of trades.filter((t) => t.entryType !== "missed")) {
    const e = m.get(t.date) ?? { pnl: new Decimal(0), count: 0, comp: 0 };
    if (isResult(t)) e.pnl = e.pnl.plus(pnlOf(t));
    e.count++;
    e.comp += t.compliancePct;
    m.set(t.date, e);
  }
  return new Map([...m.entries()].map(([d, e]) => [d, { pnl: e.pnl.toNumber(), count: e.count, compliance: e.comp / e.count }]));
}

export function followedVsBroken(trades: Trade[]) {
  const logged = trades.filter((t) => t.entryType !== "missed");
  return {
    clean: stats("Clean", logged.filter((t) => t.badge === "clean")),
    minor: stats("Minor slips", logged.filter((t) => t.badge === "minor")),
    broken: stats("Rules broken", logged.filter((t) => t.badge === "broken")),
  };
}

/** Uses each trade's own blueprint version to resolve rule text. */
export function costPerRule(trades: Trade[], versions: Map<string, StrategyVersion>) {
  const m = new Map<string, { label: string; severity: string; breaches: number; pnl: Decimal }>();
  for (const t of trades.filter((t) => t.entryType !== "missed")) {
    const v = versions.get(t.versionId);
    for (const c of t.ruleChecks) {
      if (c.result !== "broken") continue;
      const rule = v?.rules.find((r) => r.id === c.ruleId);
      const label = rule ? `#${rule.number} ${rule.text}` : c.ruleId;
      const e = m.get(label) ?? { label, severity: rule?.severity ?? "", breaches: 0, pnl: new Decimal(0) };
      e.breaches++;
      if (isResult(t)) e.pnl = e.pnl.plus(pnlOf(t));
      m.set(label, e);
    }
  }
  return [...m.values()].map((e) => ({ ...e, pnl: e.pnl.toNumber() })).sort((a, b) => a.pnl - b.pnl);
}

/** The bonus/optional components present: the "variation" of the setup. */
export function comboKey(t: Trade, v?: StrategyVersion): string {
  if (!v) return "Unknown";
  const names = v.components.filter((c) => c.type !== "required" && t.componentIds.includes(c.id)).map((c) => c.name);
  return names.length ? names.join(" + ") : "Core only";
}

export const hourKey = (t: Trade) => `${utcIsoToIst(t.entryAtUtc).time.slice(0, 2)}:00`;
export const dowKey = (t: Trade) => dayOfWeek(t.date);

export function streaks(trades: Trade[]) {
  const logged = trades.filter((t) => t.entryType !== "missed").sort(byTime);
  let run = 0, bestClean = 0;
  for (const t of logged) {
    run = t.badge === "clean" ? run + 1 : 0;
    bestClean = Math.max(bestClean, run);
  }
  const currentClean = run;

  const sessions = new Map<string, boolean>();
  for (const t of logged) {
    const k = `${t.date}|${t.session}`;
    sessions.set(k, (sessions.get(k) ?? true) && t.badge === "clean");
  }
  let sRun = 0, bestSessions = 0;
  for (const clean of [...sessions.entries()].sort((a, b) => a[0].localeCompare(b[0])).map((e) => e[1])) {
    sRun = clean ? sRun + 1 : 0;
    bestSessions = Math.max(bestSessions, sRun);
  }
  return { currentClean, bestClean, currentSessions: sRun, bestSessions };
}

export interface Edge {
  text: string;
  stats: GroupStats;
}

/** Best entry model × combination × session with at least `minTrades` results, by expectancy. */
export function topgEdge(trades: Trade[], versions: Map<string, StrategyVersion>, minTrades = 3): Edge | undefined {
  const groups = groupBy(trades.filter(isResult), (t) => {
    const v = versions.get(t.versionId);
    const model = v?.entryModels.find((m) => m.id === t.entryModelId)?.name ?? "No model";
    return `${model} · ${comboKey(t, v)} · ${t.session}`;
  }).filter((g) => g.count >= minTrades && (g.expectancyR ?? 0) > 0);
  const best = groups.sort((a, b) => (b.expectancyR ?? 0) - (a.expectancyR ?? 0))[0];
  if (!best) return undefined;
  const [model, combo, session] = best.key.split(" · ");
  const what = combo === "Core only" ? model : `${model} with ${combo}`;
  return {
    text: `Your best combination is ${what} in ${session}: ${best.count} trades, ${best.winRate.toFixed(0)}% win rate, ${(best.expectancyR ?? 0) >= 0 ? "+" : ""}${(best.expectancyR ?? 0).toFixed(1)}R average`,
    stats: best,
  };
}

export function missedSummary(trades: Trade[]) {
  const missed = trades.filter((t) => t.entryType === "missed");
  const rs = missed.map((t) => t.hypotheticalR).filter((r): r is number => r !== undefined);
  return { count: missed.length, totalR: rs.reduce((a, b) => a + b, 0), withExit: rs.length };
}
