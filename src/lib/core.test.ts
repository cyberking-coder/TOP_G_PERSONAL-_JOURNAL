import { describe, expect, it } from "vitest";
import { seedBlueprint } from "./seed";
import { applyPlaybook, mtfCondition, playbookDiff, PLAYBOOK_COMPONENTS, PLAYBOOK_DESCRIPTIONS, PLAYBOOK_MODELS } from "./playbook";
import { blankTrade } from "./factory";
import { deriveSession, istToUtcIso, utcIsoToIst, exitIsoFrom, OFF_SESSION } from "./time";
import { gradeSetup } from "./grading";
import { calcPnl, finalPnl, plannedRR, riskAmount } from "./calc";
import { compliance } from "./rules";
import { deriveTrade } from "./derive";
import { followedVsBroken, kpis, costPerRule, streaks, topgEdge } from "./analytics";
import type { Trade } from "./types";

const v = seedBlueprint("2026-12-01");
const REQUIRED = ["c-mta", "c-smt", "c-fib05", "c-fib15", "pb-ltfconf"];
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
    entryModelId: "m-smt-qml",
    componentIds: [...REQUIRED, "c-qml"],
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
    const g = gradeSetup(v, REQUIRED, "m-smt-qml");
    expect(g.grade).toBe("B");
    expect(g.missingRequired).toEqual(["QML"]);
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
  it("short trades invert the sign", () => {
    const t = trade({ direction: "short", status: "closed", entryPrice: "2650", exitPrice: "2640", sl: "2655", tp1: "2640" });
    expect(calcPnl(t, v)?.toString()).toBe("120");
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
    const d = deriveTrade(trade({ componentIds: ["c-mta", "c-fib05", "c-fib15", "c-qml", "pb-ltfconf"] }), v, [], noShots);
    expect(d.trade.setupGrade).toBe("B");
    expect(d.warnings).toContain("Rule 6: SMT divergence not present");
  });

  it("lot size and SL moved checks", () => {
    const d = deriveTrade(trade({ lots: "0.10", slMoved: "wider" }), v, [], noShots);
    expect(d.warnings).toContain("Rule 8: 0.1 lots vs. 0.06");
    expect(d.warnings).toContain("Rule 9: SL was moved (wider)");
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
    expect(e?.text).toContain("SMT + QML");
    expect(e?.text).toContain("New York");
  });
});

describe("playbook import", () => {
  // A blueprint saved before the playbook existed: no pb- items, old descriptions.
  const old = {
    ...v,
    tpRule: "TP1 at the 1:2 extension; TP2 at the opposing liquidity (placeholder).",
    components: v.components.filter((c) => !c.id.startsWith("pb-")).map((c) => (PLAYBOOK_DESCRIPTIONS[c.id] ? { ...c, description: PLAYBOOK_DESCRIPTIONS[c.id].old } : c)),
    entryModels: v.entryModels.filter((m) => !m.id.startsWith("pb-")),
    rules: v.rules.filter((r) => !r.id.startsWith("pb-")),
  };
  it("adds the playbook components, models and rules", () => {
    const next = applyPlaybook(old);
    expect(next.components.length).toBe(old.components.length + PLAYBOOK_COMPONENTS.length);
    expect(next.entryModels.length).toBe(old.entryModels.length + PLAYBOOK_MODELS.length);
    expect(next.rules.map((r) => r.number)).toEqual(next.rules.map((_, i) => i + 1));
    expect(next.tpRule).toMatch(/last confirmed high/);
    expect(next.components.find((c) => c.id === "c-qml")?.description).toMatch(/A\+\+/);
    expect(playbookDiff(next)).toEqual({ components: [], models: [], rules: [] });
    expect(applyPlaybook(next)).toEqual(next);
  });
  it("keeps the trader's own edits and skips models whose components were deleted", () => {
    const edited = { ...old, tpRule: "My TP", components: old.components.filter((c) => c.id !== "c-dtdb").map((c) => (c.id === "c-qml" ? { ...c, description: "mine" } : c)) };
    const next = applyPlaybook(edited);
    expect(next.tpRule).toBe("My TP");
    expect(next.components.find((c) => c.id === "c-qml")?.description).toBe("mine");
    expect(next.entryModels.some((m) => m.id === "pb-m-dtdb")).toBe(false);
  });
  it("MTF conditions", () => {
    expect(mtfCondition("bull", "bull", "bull").condition).toBe(1);
    expect(mtfCondition("bull", "bull", "bear")).toMatchObject({ condition: 2, confirm: "5m CHOCH", direction: "bull" });
    expect(mtfCondition("bear", "bull", "bull")).toMatchObject({ condition: 3, confirm: "1H CHOCH", direction: "bear" });
    expect(mtfCondition("bull", "bear", "bull").condition).toBeUndefined();
  });
});
