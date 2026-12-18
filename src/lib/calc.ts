import Decimal from "decimal.js";
import type { Trade, StrategyVersion } from "./types";

// All price and money arithmetic goes through decimal.js (PRD: no floating point for P&L).

export function dec(v?: string | number | null): Decimal | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  try {
    const d = new Decimal(v);
    return d.isFinite() ? d : undefined;
  } catch {
    return undefined;
  }
}

const dirSign = (t: Pick<Trade, "direction">) => (t.direction === "short" ? -1 : 1);

export function totalLots(t: Pick<Trade, "lots" | "positions">): Decimal | undefined {
  const lots = dec(t.lots);
  if (!lots) return undefined;
  return lots.mul(dec(t.positions) ?? 1);
}

/** Planned R:R as the reward multiple, e.g. 2 for 1:2. */
export function plannedRR(t: Pick<Trade, "entryPrice" | "sl" | "tp1">): number | undefined {
  const e = dec(t.entryPrice), sl = dec(t.sl), tp = dec(t.tp1);
  if (!e || !sl || !tp) return undefined;
  const risk = e.minus(sl).abs();
  if (risk.isZero()) return undefined;
  return tp.minus(e).abs().div(risk).toDecimalPlaces(2).toNumber();
}

export function riskAmount(t: Trade, v: StrategyVersion): Decimal | undefined {
  const e = dec(t.entryPrice), sl = dec(t.sl), lots = totalLots(t);
  if (!e || !sl || !lots) return undefined;
  return e.minus(sl).abs().mul(lots).mul(v.contractSize).toDecimalPlaces(2);
}

/** Calculated P&L from prices, partial closes, commission and swap. */
export function calcPnl(t: Trade, v: StrategyVersion): Decimal | undefined {
  const e = dec(t.entryPrice), x = dec(t.exitPrice), lots = totalLots(t);
  if (!e || !x || !lots) return undefined;
  const sign = dirSign(t);
  let remaining = lots;
  let pnl = new Decimal(0);
  for (const p of t.partials) {
    const pp = dec(p.price), pl = dec(p.lots);
    if (!pp || !pl) continue;
    pnl = pnl.plus(pp.minus(e).mul(sign).mul(pl).mul(v.contractSize));
    remaining = remaining.minus(pl);
  }
  if (remaining.gt(0)) pnl = pnl.plus(x.minus(e).mul(sign).mul(remaining).mul(v.contractSize));
  // Commission is always a cost, whether typed as 0.25 or -0.25.
  pnl = pnl.minus((dec(t.commission) ?? new Decimal(0)).abs()).plus(dec(t.swap) ?? 0);
  return pnl.toDecimalPlaces(2);
}

/** The broker-statement value takes priority over the calculated one. */
export function finalPnl(t: Trade, v: StrategyVersion): Decimal | undefined {
  if (t.entryType === "missed" || t.status !== "closed") return undefined;
  return dec(t.pnlManual)?.toDecimalPlaces(2) ?? calcPnl(t, v);
}

export function points(t: Trade): Decimal | undefined {
  const e = dec(t.entryPrice), x = dec(t.exitPrice);
  if (!e || !x) return undefined;
  return x.minus(e).mul(dirSign(t)).toDecimalPlaces(2);
}

export function realizedR(pnl: Decimal | undefined, risk: Decimal | undefined): number | undefined {
  if (!pnl || !risk || risk.isZero()) return undefined;
  return pnl.div(risk).toDecimalPlaces(2).toNumber();
}

/** For a missed setup: R the trade would have made at the hypothetical exit. */
export function hypotheticalR(t: Trade): number | undefined {
  const e = dec(t.entryPrice), sl = dec(t.sl), x = dec(t.hypotheticalExit);
  if (!e || !sl || !x) return undefined;
  const risk = e.minus(sl).abs();
  if (risk.isZero()) return undefined;
  return x.minus(e).mul(dirSign(t)).div(risk).toDecimalPlaces(2).toNumber();
}

export function fmtMoney(v?: string | number, currency = "USD"): string {
  if (v === undefined || v === "") return "—";
  const n = Number(v);
  const sign = n < 0 ? "-" : n > 0 ? "+" : "";
  const sym = currency === "USD" ? "$" : `${currency} `;
  return `${sign}${sym}${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function fmtR(r?: number): string {
  if (r === undefined || Number.isNaN(r)) return "—";
  return `${r > 0 ? "+" : ""}${r.toFixed(2)}R`;
}
