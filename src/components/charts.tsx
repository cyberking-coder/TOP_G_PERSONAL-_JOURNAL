"use client";

import clsx from "clsx";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtMoney } from "@/lib/calc";
import { todayIst } from "@/lib/time";

const tooltipStyle = {
  contentStyle: { background: "var(--panel-2)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12, color: "var(--text)" },
  labelStyle: { color: "var(--muted)" },
  itemStyle: { color: "var(--text)" },
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const shortDate = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}`;
const money0 = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toLocaleString("en-US")}`;
const kMoney = (n: number) => (Math.abs(n) >= 1000 ? `${n < 0 ? "-" : "+"}$${(Math.abs(n) / 1000).toFixed(1)}k` : `${n < 0 ? "-" : n > 0 ? "+" : ""}$${Math.abs(Math.round(n))}`);

/**
 * Cumulative P&L line: blue above zero, red below, right-hand blue axis,
 * full grid and a glowing end point, like the reference dashboard.
 */
export function PerformanceChart({ data, height = 330, dataKey = "cum", fill = false }: { data: { date: string; cum: number; dd?: number }[]; height?: number; dataKey?: "cum" | "dd"; fill?: boolean }) {
  const id = useMemo(() => `pc${Math.random().toString(36).slice(2, 8)}`, []);
  if (!data.length) return <div style={{ height }} />;
  const vals = data.map((d) => (dataKey === "cum" ? d.cum : d.dd ?? 0));
  const max = Math.max(0, ...vals), min = Math.min(0, ...vals);
  const pad = (max - min || 100) * 0.12;
  const top = max + pad, bottom = min - pad;
  const zero = top === bottom ? 0.5 : top / (top - bottom); // gradient offset where y = 0
  const last = data[data.length - 1];
  const lastVal = dataKey === "cum" ? last.cum : last.dd ?? 0;
  const ticks = Array.from({ length: 6 }, (_, i) => bottom + ((top - bottom) * i) / 5);
  const every = Math.max(1, Math.ceil(data.length / 8));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 4, left: 4, bottom: 0 }}>
        <defs>
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
            <stop offset={0} stopColor="var(--profit)" />
            <stop offset={zero} stopColor="var(--profit)" />
            <stop offset={zero} stopColor="var(--loss)" />
            <stop offset={1} stopColor="var(--loss)" />
          </linearGradient>
          <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
            <stop offset={0} stopColor={dataKey === "dd" ? "var(--loss)" : "var(--profit)"} stopOpacity={fill ? 0.28 : 0.08} />
            <stop offset={1} stopColor={dataKey === "dd" ? "var(--loss)" : "var(--profit)"} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--border)" strokeOpacity={0.9} />
        <XAxis dataKey="date" tickFormatter={shortDate} interval={every - 1} tick={{ fill: "var(--muted)", fontSize: 12 }} tickLine={false} axisLine={false} dy={8} height={34} />
        <YAxis orientation="right" domain={[bottom, top]} ticks={ticks} tickFormatter={money0} tick={({ x, y, payload }) => (
          <text x={x} y={y} dy={4} dx={4} fontSize={12} fill={payload.value < 0 ? "var(--loss)" : "var(--profit)"}>{money0(payload.value)}</text>
        )} tickLine={false} axisLine={false} width={58} />
        <Tooltip {...tooltipStyle} cursor={{ stroke: "var(--muted)", strokeDasharray: "3 3" }} labelFormatter={(d) => shortDate(String(d))} formatter={(v) => [fmtMoney(Number(v)), dataKey === "cum" ? "Cumulative P&L" : "Drawdown"]} />
        <Area type="monotone" dataKey={dataKey} stroke={`url(#${id}s)`} strokeWidth={2.25} fill={`url(#${id}f)`} dot={false} activeDot={{ r: 5, fill: "var(--profit)", stroke: "var(--panel)", strokeWidth: 2 }} isAnimationActive={false} />
        <ReferenceDot x={last.date} y={lastVal} r={5} fill={lastVal < 0 ? "var(--loss)" : "var(--profit)"} stroke="color-mix(in oklab, var(--profit) 35%, transparent)" strokeWidth={6} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export interface DayInfo { pnl: number; count: number; compliance: number }

/**
 * Month grid (Mon–Sun) with a weekly-total column. Profitable days glow blue,
 * losing days red. In "compliance" mode days are tinted by rule compliance.
 */
export function MonthCalendar({ days, mode = "pnl", selected, onSelect, size = "md", month: controlled, onMonth, hideHeader }: {
  days: Map<string, DayInfo>;
  mode?: "pnl" | "compliance";
  selected?: string;
  onSelect?: (date: string) => void;
  size?: "md" | "lg";
  month?: string;
  onMonth?: (m: string) => void;
  hideHeader?: boolean;
}) {
  const [own, setOwn] = useState(todayIst().slice(0, 7));
  const month = controlled ?? own;
  const setMonth = onMonth ?? setOwn;
  const today = todayIst();
  const [y, m] = month.split("-").map(Number);
  const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const shift = (n: number) => {
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    setMonth(d.toISOString().slice(0, 7));
  };
  const monthTotal = cells.reduce((s, d) => s + (d ? days.get(d)?.pnl ?? 0 : 0), 0);
  const h = size === "lg" ? "h-[74px]" : "h-[68px]";

  const tone = (info?: DayInfo) => {
    if (!info) return "";
    if (mode === "compliance") return info.compliance >= 100 ? "profit" : info.compliance >= 50 ? "warn" : "loss";
    return info.pnl > 0 ? "profit" : info.pnl < 0 ? "loss" : "";
  };

  return (
    <div>
      {!hideHeader && (
        <div className="mb-4 flex flex-wrap items-center justify-end gap-3">
          <span className="text-[13px] text-muted">
            Monthly: <span className={clsx("font-semibold", monthTotal > 0 ? "text-profit" : monthTotal < 0 ? "text-loss" : "text-ink")}>{fmtMoney(monthTotal)}</span>
          </span>
          <MonthNav month={month} onShift={shift} />
        </div>
      )}
      <div className="grid grid-cols-8 gap-1.5 text-center sm:gap-2">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <div key={i} className="pb-2 text-xs font-medium text-muted">{d}</div>)}
        <div className="pb-2 text-[11px] font-medium text-muted">Weekly</div>
        {weeks.map((w, wi) => {
          const wk = w.reduce((s, d) => s + (d ? days.get(d)?.pnl ?? 0 : 0), 0);
          const traded = w.filter((d) => d && days.get(d)?.count).length;
          return [
            ...w.map((d, di) => {
              if (!d) return <div key={`${wi}-${di}`} className={h} />;
              const info = days.get(d);
              const t = tone(info);
              const sel = selected === d;
              return (
                <button
                  type="button"
                  key={d}
                  onClick={() => onSelect?.(d)}
                  disabled={!onSelect}
                  title={info ? `${d}: ${fmtMoney(info.pnl)} · ${info.count} trade(s) · ${info.compliance.toFixed(0)}% compliance` : d}
                  className={clsx(
                    h,
                    "relative flex flex-col items-start rounded-xl border p-1.5 text-left transition sm:p-2",
                    t === "profit" && "border-profit/40 bg-profit/15",
                    t === "loss" && "border-loss/40 bg-loss/15",
                    t === "warn" && "border-warn/40 bg-warn/15",
                    !t && "border-line bg-panel-2/70",
                    sel && "ring-2 ring-accent",
                    onSelect && "hover:border-faint",
                  )}
                >
                  <span className={clsx("text-xs", t === "profit" ? "font-semibold text-profit" : t === "loss" ? "font-semibold text-loss" : t === "warn" ? "font-semibold text-warn" : d === today ? "font-semibold text-ink" : "text-muted")}>
                    {Number(d.slice(8))}
                  </span>
                  {info && (
                    <>
                      <i className={clsx("mt-0.5 hidden h-1 w-1 rounded-full sm:block", t === "loss" ? "bg-loss" : t === "warn" ? "bg-warn" : "bg-profit")} />
                      <span className={clsx("mt-auto hidden truncate text-[11px] font-bold tabular-nums sm:block", info.pnl > 0 ? "text-profit" : info.pnl < 0 ? "text-loss" : "text-muted")}>
                        {mode === "compliance" ? `${info.compliance.toFixed(0)}%` : kMoney(info.pnl)}
                      </span>
                      {size === "lg" && info.count > 0 && <span className="hidden text-[10px] text-muted sm:block">{info.count} trade{info.count > 1 ? "s" : ""}</span>}
                    </>
                  )}
                </button>
              );
            }),
            <div key={`w${wi}`} className={clsx(h, "flex flex-col items-center justify-center rounded-xl border px-1 text-center", wk > 0 ? "border-profit/40 bg-profit/10" : wk < 0 ? "border-loss/40 bg-loss/10" : "border-line bg-panel-2/70")}>
              <span className={clsx("text-[9px] font-bold tracking-wider", wk > 0 ? "text-profit" : wk < 0 ? "text-loss" : "text-muted")}>WEEKLY</span>
              <span className={clsx("text-[11px] font-bold tabular-nums sm:text-[13px]", wk > 0 ? "text-profit" : wk < 0 ? "text-loss" : "text-ink")}>{kMoney(wk).replace(/^\+?\$0$/, "$0")}</span>
              <span className="hidden max-w-full truncate text-[9px] text-faint sm:block">{traded} day{traded === 1 ? "" : "s"}</span>
            </div>,
          ];
        })}
      </div>
      <div className="mt-4 flex items-center justify-center gap-5 text-xs text-muted">
        {mode === "pnl" ? (
          <>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-profit" />Profit</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-loss" />Loss</span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-profit" />100%</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-warn" />50–99%</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-loss" />&lt;50%</span>
          </>
        )}
      </div>
    </div>
  );
}

export function MonthNav({ month, onShift, large }: { month: string; onShift: (n: number) => void; large?: boolean }) {
  const [y, m] = month.split("-").map(Number);
  const name = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label="Previous month" onClick={() => onShift(-1)} className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-panel-2 text-muted hover:text-ink"><ChevronLeft className="h-4 w-4" /></button>
      <span className={clsx("min-w-[120px] text-center font-semibold", large ? "text-base" : "text-sm text-ink/90")}>{name}</span>
      <button type="button" aria-label="Next month" onClick={() => onShift(1)} className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-panel-2 text-muted hover:text-ink"><ChevronRight className="h-4 w-4" /></button>
    </div>
  );
}

/** Thin two-colour bar (blue share vs red share). */
export function SplitBar({ left, right, className }: { left: number; right: number; className?: string }) {
  const total = left + right;
  const pct = total ? (left / total) * 100 : 0;
  return (
    <div className={clsx("flex h-1.5 w-full overflow-hidden rounded-full bg-panel-3", className)}>
      <div className="h-full bg-profit" style={{ width: `${pct}%` }} />
      {total > 0 && <div className="h-full flex-1 bg-loss" />}
    </div>
  );
}
