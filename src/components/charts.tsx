"use client";

import clsx from "clsx";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtMoney } from "@/lib/calc";
import { addDays, todayIst } from "@/lib/time";

const axis = { stroke: "var(--muted)", fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltipStyle = {
  contentStyle: { background: "var(--panel)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12, color: "var(--text)" },
  labelStyle: { color: "var(--muted)" },
  itemStyle: { color: "var(--text)" },
};
const compact = (n: number) => (Math.abs(n) >= 100_000 ? `${(n / 1000).toFixed(0)}k` : Math.round(n).toLocaleString("en-US"));

export function EquityChart({ data }: { data: { label: string; equity: number; pnl: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="eq" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.25} />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} vertical={false} />
        <XAxis dataKey="label" hide />
        <YAxis {...axis} width={56} tickFormatter={compact} domain={["auto", "auto"]} allowDecimals={false} />
        <Tooltip {...tooltipStyle} cursor={{ stroke: "var(--muted)", strokeDasharray: "3 3" }} formatter={(v) => [fmtMoney(Number(v)).replace("+", ""), "Equity"]} />
        <Area type="linear" dataKey="equity" stroke="var(--accent)" strokeWidth={2} fill="url(#eq)" dot={false} activeDot={{ r: 4, stroke: "var(--panel)", strokeWidth: 2 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function MonthlyChart({ data }: { data: { month: string; pnl: number; count: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeOpacity={0.5} vertical={false} />
        <XAxis dataKey="month" {...axis} />
        <YAxis {...axis} width={56} tickFormatter={compact} />
        <Tooltip {...tooltipStyle} cursor={{ fill: "var(--panel-2)" }} formatter={(v, _n, p) => [`${fmtMoney(Number(v))} · ${(p.payload as { count: number }).count} trades`, "P&L"]} />
        <Bar dataKey="pnl" radius={[4, 4, 4, 4]} maxBarSize={36}>
          {data.map((d) => <Cell key={d.month} fill={d.pnl >= 0 ? "var(--profit)" : "var(--loss)"} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Day heatmap over ~19 weeks, coloured by P&L or by compliance. */
export function CalendarHeatmap({ days, mode }: { days: Map<string, { pnl: number; count: number; compliance: number }>; mode: "pnl" | "compliance" }) {
  const weeks = 19;
  const today = todayIst();
  const [y, m, d] = today.split("-").map(Number);
  const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // Monday = 0
  const start = addDays(today, -(weeks - 1) * 7 - dow);
  const maxAbs = Math.max(1, ...[...days.values()].map((x) => Math.abs(x.pnl)));
  const cells: { date: string; info?: { pnl: number; count: number; compliance: number } }[] = [];
  for (let i = 0; i < weeks * 7; i++) {
    const date = addDays(start, i);
    if (date > today) break;
    cells.push({ date, info: days.get(date) });
  }
  const color = (info?: { pnl: number; compliance: number }) => {
    if (!info) return "var(--panel-2)";
    if (mode === "compliance") {
      const c = info.compliance;
      return c >= 100 ? "var(--profit)" : c >= 75 ? "color-mix(in oklab, var(--profit) 55%, var(--panel-2))" : c >= 50 ? "var(--warn)" : "var(--loss)";
    }
    if (info.pnl === 0) return "var(--muted)";
    const k = 0.35 + 0.65 * Math.min(1, Math.abs(info.pnl) / maxAbs);
    return `color-mix(in oklab, ${info.pnl > 0 ? "var(--profit)" : "var(--loss)"} ${Math.round(k * 100)}%, var(--panel-2))`;
  };
  return (
    <div className="overflow-x-auto">
      <div className="grid grid-flow-col grid-rows-7 gap-[3px]" style={{ gridTemplateColumns: `repeat(${weeks}, 14px)` }}>
        {cells.map((c) => (
          <div
            key={c.date}
            title={c.info ? `${c.date}: ${fmtMoney(c.info.pnl)} · ${c.info.count} trade(s) · ${c.info.compliance.toFixed(0)}% compliance` : `${c.date}: no trades`}
            aria-label={c.info ? `${c.date}: ${fmtMoney(c.info.pnl)}, ${c.info.compliance.toFixed(0)}% compliance` : `${c.date}: no trades`}
            className={clsx("h-3.5 w-3.5 rounded-[3px]", c.date === today && "ring-1 ring-ink")}
            style={{ background: color(c.info) }}
          />
        ))}
      </div>
      <div className="mt-2 flex items-center gap-3 text-[10px] text-muted">
        {mode === "pnl" ? (
          <>
            <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-loss" />Loss</span>
            <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-panel-2" />No trades</span>
            <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-profit" />Profit</span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-loss" />&lt;50%</span>
            <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-warn" />50–75%</span>
            <span className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-sm bg-profit" />100%</span>
          </>
        )}
      </div>
    </div>
  );
}
