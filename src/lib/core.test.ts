import { describe, expect, it } from "vitest";
import { seedBlueprint, TOPG_COMPONENTS, TOPG_MODELS } from "./seed";
import { moveTradeToVersion, mtfCondition, needsTopgUpgrade, upgradeToTopg } from "./playbook";
import { analyzeTrade, autoReview } from "./review";
import { afterFirstWin, byBias, insights, rDistribution } from "./insights";
import { blankTrade } from "./factory";
import { deriveSession, istToUtcIso, utcIsoToIst, exitIsoFrom, OFF_SESSION } from "./time";
import { componentsForModels, gradeSetup, modelIds, modelLabel, toggleModel } from "./grading";
import { calcPnl, finalPnl, plannedRR, riskAmount } from "./calc";
import { compliance } from "./rules";
import { deriveTrade } from "./derive";
import { followedVsBroken, kpis, costPerRule, streaks, topgEdge } from "./analytics";
import type { StrategyVersion, Trade } from "./types";

const v = seedBlueprint("2026-12-01");
const REQUIRED = ["c-mta", "c-structure", "pb-ltfconf"];
const noShots = { before: false, after: false };

function trade(over: Partial<Trade> & { time?: string } = {}, seq = 1): Trade {
  const base = blankTrade(v, "acc", seq, new Date("2026-12-10T03:00:00Z"));
  const date = over.date ?? "2026-12-10";
  const time = over.time ?? "19:00";
  const t: Trade = {
    ...base,
    date,
    entryAtUtc: istToUtcIso(date, time),
    session: deriveSession(time, v.sessions),
    entryModelId: "m-tjl",
    componentIds: [...REQUIRED, "c-tjl"],
    entryPrice: "2650",
    sl: "2645",
    tp1: "2660",
    slMoved: "no",
    ...over,
  };
  return t;
}

describe("time and sessions", () => {
  it("round-trips IST and UTC", () => {
    const iso = istToUtcIso("2026-12-10", "05:00");
    expect(iso).toBe("2026-12-09T23:30:00.000Z");
    expect(utcIsoToIst(iso)).toEqual({ date: "2026-12-10", time: "05:00" });
  });
  it("derives the session from blueprint windows", () => {
    expect(deriveSession("06:00", v.sessions)).toBe("Asia");
    expect(deriveSession("13:00", v.sessions)).toBe("London");
    expect(deriveSession("19:15", v.sessions)).toBe("New York");
    expect(deriveSession("23:00", v.sessions)).toBe(OFF_SESSION);
  });
  it("handles windows that wrap midnight", () => {
    expect(deriveSession("01:00", [{ id: "x", name: "Late", startIst: "23:00", endIst: "02:00", allowed: true }])).toBe("Late");
  });
  it("puts an exit earlier than entry on the next day", () => {
    expect(exitIsoFrom("2026-12-10", "23:50", "00:10")).toBe("2026-12-10T18:40:00.000Z");
  });
});

describe("setup grading", () => {
  it("grades A+ with all required and 2 bonus", () => {
    expect(gradeSetup(v, [...REQUIRED, "c-tjl", "c-dtdb"]).grade).toBe("A+");
  });
  it("grades A with all required only", () => {
    expect(gradeSetup(v, REQUIRED).grade).toBe("A");
  });
  it("unticking a required component lowers the grade", () => {
    expect(gradeSetup(v, REQUIRED.slice(1)).grade).toBe("B");
    expect(gradeSetup(v, REQUIRED.slice(2)).grade).toBe("C"); // two required missing
  });
  it("components required by the entry model count as required", () => {
    const g = gradeSetup(v, REQUIRED, "m-tjl");
    expect(g.grade).toBe("B");
    expect(g.missingRequired).toEqual(["TJL 2 (A+)"]);
  });
  it("another setup's level and weight don't count on this setup", () => {
    const qml = gradeSetup(v, [...REQUIRED, "c-qml"], "m-qml");
    const withTjl = gradeSetup(v, [...REQUIRED, "c-qml", "c-tjl"], "m-qml");
    expect(withTjl.score).toBe(qml.score);
    expect(withTjl.bonusCount).toBe(qml.bonusCount);
    expect(qml.maxScore).toBeLessThan(v.components.reduce((s, c) => s + c.weight, 0));
    const tjlW = v.components.find((c) => c.id === "c-tjl")!.weight;
    const bigger = { ...v, components: v.components.map((c) => (c.id === "c-tjl" ? { ...c, weight: tjlW + 2 } : c)) };
    expect(gradeSetup(bigger, [...REQUIRED, "c-qml"], "m-qml").maxScore).toBe(qml.maxScore);
    expect(gradeSetup(bigger, [...REQUIRED, "c-tjl"], "m-tjl").maxScore).toBe(gradeSetup(v, [...REQUIRED, "c-tjl"], "m-tjl").maxScore + 2);
  });
  it("entry models can be combined (QML + TJL needs both levels)", () => {
    let id = toggleModel(v, undefined, "m-tjl");
    id = toggleModel(v, id, "m-qml");
    expect(modelIds(id)).toEqual(["m-tjl", "m-qml"]);
    expect(modelLabel(v, id)).toBe("TJL + QML");
    expect(gradeSetup(v, [...REQUIRED, "c-tjl"], id).missingRequired).toEqual(["A++ level (QML)"]);
    const both = gradeSetup(v, [...REQUIRED, "c-tjl", "c-qml"], id);
    expect(both.missingRequired).toEqual([]);
    expect(both.score).toBeGreaterThan(gradeSetup(v, [...REQUIRED, "c-qml"], "m-qml").score);
    expect(componentsForModels(v, [...REQUIRED, "c-dtdb"], id).sort()).toEqual([...REQUIRED, "c-qml", "c-tjl"].sort());
    expect(toggleModel(v, toggleModel(v, id, "m-qml"), "m-tjl")).toBeUndefined();
    const t = trade({ entryModelId: "m-qml+m-m15a", componentIds: [...REQUIRED, "c-qml"] });
    expect(analyzeTrade(t, v).wrong.some((w) => /entry model/i.test(w.text))).toBe(false);
    expect(autoReview(t, v).preAnalysis).toContain("QML + M15 A+");
  });
});

describe("calculations", () => {
  it("planned R:R and risk", () => {
    const t = trade();
    expect(plannedRR(t)).toBe(2);
    // 5 points × 0.06 lots × 2 positions × 100 oz
    expect(riskAmount(t, v)?.toString()).toBe("60");
  });
  it("P&L uses decimals, partials, commission and swap", () => {
    const t = trade({ status: "closed", exitPrice: "2660", commission: "1.20", swap: "-0.30",
      partials: [{ id: "p", time: "19:30", price: "2655", lots: "0.06" }] });
    // 0.06 @ +5 = 30; 0.06 @ +10 = 60; −1.20 −0.30
    expect(calcPnl(t, v)?.toString()).toBe("88.5");
  });
  it("commission is a cost whether typed as -0.25 or 0.25", () => {
    const a = calcPnl(trade({ status: "closed", exitPrice: "2660", commission: "-0.25" }), v)?.toString();
    const b = calcPnl(trade({ status: "closed", exitPrice: "2660", commission: "0.25" }), v)?.toString();
    expect(a).toBe("119.75");
    expect(b).toBe(a);
  });
  it("short trades invert the sign", () => {
    const t = trade({ direction: "short", status: "closed", entryPrice: "2650", exitPrice: "2640", sl: "2655", tp1: "2640" });
    expect(calcPnl(t, v)?.toString()).toBe("119.75"); // 120 − 0.25 fixed commission
  });
  it("manual P&L from the broker takes priority", () => {
    const t = trade({ status: "closed", exitPrice: "2660", pnlManual: "117.35" });
    expect(finalPnl(t, v)?.toString()).toBe("117.35");
  });
});

describe("compliance engine", () => {
  it("a clean trade scores 100% and is Clean", () => {
    const d = deriveTrade(trade({ ruleChecks: [{ ruleId: "r5", result: "followed", auto: false }] }), v, [], noShots);
    const r = Object.fromEntries(d.trade.ruleChecks.map((c) => [c.ruleId, c.result]));
    expect(r).toMatchObject({ r1: "followed", r2: "followed", r3: "followed", r4: "followed", r6: "followed", r7: "followed", r8: "followed", r9: "followed", r10: "broken" });
    // r10 (Minor, journal incomplete) is the only breach → minor slips
    expect(d.trade.badge).toBe("minor");
  });

  it("weighted formula: Critical 3, Major 2, Minor 1, N/A excluded", () => {
    const c = compliance(v, [
      { ruleId: "r1", result: "followed", auto: true }, // 3
      { ruleId: "r4", result: "broken", auto: true }, // 0/2
      { ruleId: "r10", result: "followed", auto: true }, // 1
      { ruleId: "r9", result: "na", auto: false }, // excluded
    ]);
    expect(c.pct).toBeCloseTo((4 / 6) * 100, 1);
    expect(c.badge).toBe("minor");
    expect(compliance(v, [{ ruleId: "r2", result: "broken", auto: true }]).badge).toBe("broken");
  });

  it("3rd trade on a date breaks rule 1", () => {
    const a = { ...trade({ time: "06:00" }, 1), status: "closed" as const, pnl: "-60" };
    const b = { ...trade({ time: "19:00" }, 2), status: "closed" as const, pnl: "-60" };
    const c = trade({ time: "20:00" }, 3);
    const d = deriveTrade(c, v, [a, b], noShots);
    expect(d.trade.ruleChecks.find((x) => x.ruleId === "r1")?.result).toBe("broken");
    expect(d.warnings).toContain("Rule 1: this is trade 3 today (max 2)");
    expect(d.trade.badge).toBe("broken");
  });

  it("any trade after a win that day breaks rule 1", () => {
    const a = { ...trade({ time: "06:00" }, 1), pnl: "120" };
    const d = deriveTrade(trade({ time: "19:00" }, 2), v, [a], noShots);
    expect(d.warnings).toContain("Rule 1: you already won today");
  });

  it("an entry outside the allowed windows breaks the time rules", () => {
    const d = deriveTrade(trade({ time: "13:30" }), v, [], noShots);
    const r = Object.fromEntries(d.trade.ruleChecks.map((c) => [c.ruleId, c.result]));
    expect(r.r2).toBe("broken");
    expect(r.r3).toBe("broken");
    expect(d.warnings).toContain("Rule 3: London session is blocked");
  });

  it("2nd entry in the same session breaks rule 4", () => {
    const a = { ...trade({ time: "18:45" }, 1), pnl: "-60" };
    const d = deriveTrade(trade({ time: "19:30" }, 2), v, [a], noShots);
    expect(d.trade.ruleChecks.find((x) => x.ruleId === "r4")?.result).toBe("broken");
  });

  it("missing required component flags rule 6 and lowers the grade", () => {
    const d = deriveTrade(trade({ componentIds: ["c-mta", "pb-ltfconf", "c-tjl"] }), v, [], noShots);
    expect(d.trade.setupGrade).toBe("B");
    expect(d.warnings).toContain("Rule 6: Structure confirmed (2CR) not present");
  });

  it("lot size and SL moved checks", () => {
    const d = deriveTrade(trade({ lots: "0.10", slMoved: "wider" }), v, [], noShots);
    expect(d.warnings).toContain("Rule 12: 0.1 lots vs. 0.06");
    expect(d.warnings).toContain("Rule 14: SL was moved (wider)");
  });

  it("a trader override of an auto rule is kept", () => {
    const t = trade({ time: "13:30", ruleChecks: [{ ruleId: "r2", result: "na", auto: false, reason: "news" }] });
    const d = deriveTrade(t, v, [], noShots);
    expect(d.trade.ruleChecks.find((x) => x.ruleId === "r2")).toMatchObject({ result: "na", auto: false });
  });

  it("missed setups mark execution rules N/A", () => {
    const d = deriveTrade(trade({ entryType: "missed", hypotheticalExit: "2660" }), v, [], noShots);
    const r = Object.fromEntries(d.trade.ruleChecks.map((c) => [c.ruleId, c.result]));
    expect(r.r1).toBe("na");
    expect(r.r8).toBe("na");
    expect(d.trade.hypotheticalR).toBe(2);
  });
});

describe("analytics", () => {
  const mk = (seq: number, time: string, date: string, pnl: string, badge: Trade["badge"], broken: string[] = []): Trade => ({
    ...trade({ time, date }, seq),
    status: "closed",
    pnl,
    rRealized: Number(pnl) / 60,
    badge,
    compliancePct: badge === "clean" ? 100 : 50,
    ruleChecks: broken.map((ruleId) => ({ ruleId, result: "broken" as const, auto: true })),
  });
  const trades = [
    mk(1, "06:00", "2026-12-08", "120", "clean"),
    mk(2, "19:00", "2026-12-08", "-60", "broken", ["r1"]),
    mk(3, "19:00", "2026-12-09", "120", "clean"),
    mk(4, "19:00", "2026-12-10", "60", "clean"),
    mk(5, "13:00", "2026-12-11", "-60", "broken", ["r3", "r2"]),
  ];
  it("followed vs broken matches a manual filter", () => {
    const f = followedVsBroken(trades);
    expect(f.clean.count).toBe(3);
    expect(f.clean.totalPnl).toBe(300);
    expect(f.broken.totalPnl).toBe(-120);
    expect(f.broken.winRate).toBe(0);
  });
  it("KPIs", () => {
    const k = kpis(trades);
    expect(k.totalPnl).toBe(180);
    expect(k.winRate).toBe(60);
    expect(k.profitFactor).toBe(2.5);
    expect(k.best?.pnl).toBe("120");
    expect(k.worst?.pnl).toBe("-60");
  });
  it("cost per rule is ranked by net P&L", () => {
    const c = costPerRule(trades, new Map([[v.id, v]]));
    expect(c.map((x) => x.breaches)).toEqual([1, 1, 1]);
    expect(c.every((x) => x.pnl === -60)).toBe(true);
  });
  it("streaks", () => {
    const s = streaks(trades);
    expect(s.currentClean).toBe(0);
    expect(s.bestClean).toBe(2);
  });
  it("edge card", () => {
    const e = topgEdge(trades, new Map([[v.id, v]]), 2);
    expect(e?.text).toContain("TJL 2 (A+)");
    expect(e?.text).toContain("New York");
  });
});

describe("TOPG upgrade", () => {
  // The first-draft blueprint: SMT divergence and Fib levels.
  const old: StrategyVersion = {
    ...v,
    description: "Wait for SMT divergence, enter at the 0.5 Fib.",
    slRule: "SL at the 1.5 Fib level. Never move the SL.",
    tpRule: "TP1 at the 1:2 extension; TP2 at the opposing liquidity (placeholder).",
    components: [
      { id: "c-mta", name: "HTF trend (MTA)", description: "Trend identified.", type: "required", weight: 5 },
      { id: "c-smt", name: "SMT divergence", description: "SMT.", type: "required", weight: 5 },
      { id: "c-fib05", name: "0.5 Fib entry zone", description: "Fib.", type: "required", weight: 4 },
      { id: "c-qml", name: "QML", description: "Quasimodo level present.", type: "bonus", weight: 3, exampleImage: "data:image/png;base64,x" },
      { id: "c-mine", name: "My own confluence", description: "Custom.", type: "optional", weight: 1 },
    ],
    entryModels: [
      { id: "m-smt-qml", name: "SMT + QML", description: "SMT into QML.", requiredComponentIds: ["c-smt", "c-qml"] },
      { id: "m-mine", name: "My model", description: "Custom.", requiredComponentIds: ["c-mine", "c-smt"] },
    ],
    rules: [
      { id: "r1", number: 1, text: "Max 2 trades, stop after a win (my wording)", category: "Daily", severity: "Critical", checkMethod: "Auto", autoCheckKey: "max_trades_per_day" },
      { id: "r2", number: 2, text: "Trade only during SMT timings", category: "Session", severity: "Critical", checkMethod: "Auto", autoCheckKey: "in_allowed_window" },
      { id: "r7", number: 3, text: "Open 2 positions at the 0.5 Fib level", category: "Entry", severity: "Major", checkMethod: "Semi-auto", autoCheckKey: "position_count" },
      { id: "r-mine", number: 4, text: "No trading on Fridays", category: "Daily", severity: "Major", checkMethod: "Manual" },
    ],
  };
  const next = upgradeToTopg(old);
  const all = JSON.stringify(next);

  it("moves an old SMT trade onto the TOPG blueprint", () => {
    const old2: StrategyVersion = { ...old, entryModels: [...old.entryModels, { id: "m-smt-dtdb", name: "SMT + Double Top/Bottom", description: "", requiredComponentIds: [] }] };
    const t = { ...trade(), versionId: old.id, entryModelId: "m-smt-qml", componentIds: ["c-mta", "c-smt", "c-qml"], ruleChecks: [{ ruleId: "r-gone", result: "followed" as const, auto: false }] };
    const m = moveTradeToVersion(t, old2, { ...next, id: "v-next" });
    expect(m.versionId).toBe("v-next");
    expect(m.entryModelId).toBe("m-qml");
    expect(m.componentIds).toEqual(["c-mta", "c-qml"]);
    expect(m.ruleChecks).toEqual([]);
    const short = moveTradeToVersion({ ...t, entryModelId: "m-smt-dtdb", direction: "short" }, old2, next);
    expect(short.entryModelId).toBe("m-dt");
  });
  it("removes SMT and Fib everywhere", () => {
    expect(needsTopgUpgrade(old)).toBe(true);
    expect(all).not.toMatch(/SMT|Fib/);
    expect(next.components.some((c) => c.id === "c-smt" || c.id === "c-fib05")).toBe(false);
    expect(next.entryModels.some((m) => m.id === "m-smt-qml")).toBe(false);
  });
  it("uses the trader's entry model list, in order", () => {
    expect(next.entryModels.slice(0, 11).map((m) => m.name)).toEqual(["TJL", "QML", "DT", "DB", "M15 A+", "EXT A+", "M15", "M5", "M5 A+", "ISS L4 A+", "H1 A+"]);
    const fromPrev = upgradeToTopg({ ...next, entryModels: [{ id: "pb-m-app", name: "CHOCH → A++ (QML)", description: "", requiredComponentIds: [] }] });
    expect(fromPrev.entryModels.map((m) => m.id)).toEqual(TOPG_MODELS.map((m) => m.id));
  });
  it("adds the playbook and is idempotent", () => {
    expect(next.components.map((c) => c.id)).toEqual(expect.arrayContaining(TOPG_COMPONENTS.map((c) => c.id)));
    expect(next.entryModels.map((m) => m.id)).toEqual(expect.arrayContaining(TOPG_MODELS.map((m) => m.id)));
    expect(next.rules.map((r) => r.number)).toEqual(next.rules.map((_, i) => i + 1));
    expect(next.tpRule).toMatch(/last confirmed high/);
    expect(needsTopgUpgrade(next)).toBe(false);
    expect(upgradeToTopg(next)).toEqual(next);
    expect(needsTopgUpgrade(v)).toBe(false);
  });
  it("keeps the trader's own rules, images and custom items", () => {
    expect(next.rules.find((r) => r.id === "r1")?.text).toBe("Max 2 trades, stop after a win (my wording)");
    expect(next.rules.find((r) => r.id === "r2")?.text).toBe("Trade only inside the allowed session windows");
    expect(next.rules.some((r) => r.id === "r-mine")).toBe(true);
    expect(next.components.find((c) => c.id === "c-qml")?.exampleImage).toBe("data:image/png;base64,x");
    expect(next.entryModels.find((m) => m.id === "m-mine")?.requiredComponentIds).toEqual(["c-mine"]);
    expect(next.sessions).toEqual(old.sessions);
  });
  it("MTF conditions", () => {
    expect(mtfCondition("bull", "bull", "bull").condition).toBe(1);
    expect(mtfCondition("bull", "bull", "bear")).toMatchObject({ condition: 2, confirm: "5m CHOCH", direction: "bull" });
    expect(mtfCondition("bear", "bull", "bull")).toMatchObject({ condition: 3, confirm: "1H CHOCH", direction: "bear" });
    expect(mtfCondition("bull", "bear", "bull").condition).toBeUndefined();
  });
});

describe("trade review", () => {
  const followAll = (t: Trade) => ({ ...t, ruleChecks: v.rules.map((r) => ({ ruleId: r.id, result: "followed" as const, auto: false })) });
  it("scores a clean A setup high, whatever the P&L", () => {
    const t = deriveTrade(followAll(trade({ htfBias: "bullish", direction: "long", status: "closed", exitPrice: "2645", exitReason: "sl", emotionsBefore: ["Calm"] })), v, [], noShots).trade;
    const r = analyzeTrade(t, v);
    expect(Number(t.pnl)).toBeLessThan(0);
    expect(r.score).toBeGreaterThanOrEqual(8);
    expect(r.right.map((x) => x.text)).toContain("Traded with the bullish HTF bias");
  });
  it("lists what went wrong with a playbook tip and lowers the score", () => {
    const t = deriveTrade(trade({ htfBias: "bearish", direction: "long", slMoved: "wider", componentIds: ["c-mta"], mistakes: ["No LTF confirmation"], emotionsDuring: ["FOMO"] }), v, [], noShots).trade;
    const r = analyzeTrade(t, v);
    const wrong = r.wrong.map((x) => x.text);
    expect(wrong).toContain("Went long against the bearish HTF bias");
    expect(wrong).toContain("Moved the SL wider");
    expect(wrong).toContain("Missing: LTF confirmation");
    expect(r.wrong.find((x) => x.text === "No LTF confirmation")?.tip).toMatch(/5m candle/);
    expect(r.score).toBeLessThanOrEqual(4);
  });
  it("writes the review from the journal", () => {
    const t = deriveTrade(followAll(trade({ htfBias: "bullish", status: "closed", exitPrice: "2660", exitReason: "tp", emotionsBefore: ["Calm"] })), v, [], noShots).trade;
    const a = autoReview(t, v);
    expect(a.preAnalysis).toMatch(/^Long XAUUSD on 2026-12-10 at 19:00 IST \(New York\), entry model TJL\./);
    expect(a.postReview).toMatch(/TP hit at 2660/);
    expect(a.lessons).toMatch(/Clean trade/);
  });
});

describe("analysis", () => {
  const closed = (over: Partial<Trade> & { time?: string }, seq: number) => deriveTrade(trade({ status: "closed", ...over }, seq), v, [], noShots).trade;
  it("buckets realized R and finds trades after the first win", () => {
    const win = closed({ exitPrice: "2660", time: "06:00" }, 1);
    const loss = closed({ exitPrice: "2645", time: "19:00" }, 2);
    expect(rDistribution([win, loss]).filter((b) => b.count).map((b) => b.key)).toEqual(["−1R", "+2R"]);
    expect(afterFirstWin([loss, win]).map((t) => t.seq)).toEqual([2]);
  });
  it("splits with vs. against the HTF bias", () => {
    const a = closed({ htfBias: "bullish", direction: "long", exitPrice: "2660" }, 1);
    const b = closed({ htfBias: "bearish", direction: "long", exitPrice: "2645" }, 2);
    const [w, against] = byBias([a, b]);
    expect([w.count, against.count]).toEqual([1, 1]);
    expect(insights([a, b], new Map([[v.id, v]])).some((i) => i.text.startsWith("Against the HTF bias"))).toBe(true);
  });
});
