"use client";

import type { DiagramKey } from "@/lib/playbook";

// Schematic price diagrams for the playbook, redrawn from the course figures.
// Each is drawn bullish; the bearish version is the same drawing mirrored
// top-to-bottom, so candle colours and zone tones flip automatically.

type Pt = [number, number];
interface Spec {
  lines: { pts: Pt[]; dashed?: boolean }[];
  zones?: { y1: number; y2: number; x1: number; label: [string, string] }[];
  hlines?: { y: number; x1: number; x2: number; label?: [string, string]; lx?: number; anchor?: "start" | "end" }[];
  candles?: { x: number; o: number; c: number; hi: number; lo: number }[];
  labels?: { x: number; y: number; text: [string, string]; anchor?: "start" | "middle" | "end" }[];
}

const H = 200;
const X2 = 312;
const LH = 11.5;

const SPECS: Record<DiagramKey, Spec> = {
  structure: {
    lines: [
      { pts: [[8, 190], [90, 70], [118, 122], [176, 52], [206, 92], [262, 30], [290, 62], [314, 14]] },
    ],
    candles: [
      { x: 94, o: 74, c: 94, hi: 66, lo: 98 },
      { x: 106, o: 92, c: 112, hi: 90, lo: 118 },
      { x: 158, o: 82, c: 58, hi: 54, lo: 86 },
    ],
    hlines: [
      { y: 66, x1: 30, x2: 200, label: ["Confirmed high", "Confirmed low"], lx: 30, anchor: "start" },
      { y: 122, x1: 110, x2: 262, label: ["Confirmed low", "Confirmed high"] },
    ],
    labels: [
      { x: 8, y: 16, text: ["2-candle retracement:\n2nd body closes below the 1st wick", "2-candle retracement:\n2nd body closes above the 1st wick"] },
      { x: 166, y: 150, text: ["1 candle closes above the high\n→ low confirmed", "1 candle closes below the low\n→ high confirmed"], anchor: "middle" },
    ],
  },
  choch: {
    lines: [
      { pts: [[8, 40], [34, 14], [62, 70], [92, 140], [122, 106], [152, 182], [204, 54], [236, 106], [258, 40]] },
      { pts: [[262, 138], [284, 66]], dashed: true },
      { pts: [[288, 176], [310, 92]], dashed: true },
    ],
    zones: [
      { y1: 100, y2: 110, x1: 122, label: ["RBS level", "SBR level"] },
      { y1: 132, y2: 144, x1: 92, label: ["A++ level (QML)", "A++ level (QML)"] },
      { y1: 170, y2: 182, x1: 152, label: ["DB level", "DT level"] },
    ],
    candles: [
      { x: 186, o: 124, c: 96, hi: 92, lo: 128 },
      { x: 198, o: 98, c: 84, hi: 78, lo: 102 },
    ],
    labels: [
      { x: 92, y: 158, text: ["1", "1"], anchor: "middle" },
      { x: 122, y: 94, text: ["2  last resistance", "2  last support"], anchor: "middle" },
      { x: 152, y: 196, text: ["3", "3"], anchor: "middle" },
      { x: 214, y: 122, text: ["CHOCH: 2 closes", "CHOCH: 2 closes"], anchor: "start" },
    ],
  },
  engulfing: {
    lines: [
      { pts: [[8, 186], [108, 68]] },
      { pts: [[126, 118], [314, 18]] },
    ],
    candles: [
      { x: 108, o: 100, c: 70, hi: 64, lo: 104 },
      { x: 124, o: 66, c: 112, hi: 60, lo: 120 },
    ],
    labels: [
      { x: 140, y: 150, text: ["Big candle engulfs 1 big\nor 2+ small candles\n4H & Daily only · 20–30%", "Big candle engulfs 1 big\nor 2+ small candles\n4H & Daily only · 20–30%"], anchor: "start" },
    ],
  },
  doubleChoch: {
    lines: [
      { pts: [[8, 182], [70, 86], [110, 128], [160, 46], [214, 150], [270, 16]] },
    ],
    zones: [
      { y1: 40, y2: 52, x1: 160, label: ["Double top", "Double bottom"] },
      { y1: 80, y2: 92, x1: 70, label: ["Level", "Level"] },
      { y1: 122, y2: 134, x1: 110, label: ["CHOCH", "CHOCH"] },
      { y1: 144, y2: 156, x1: 214, label: ["+1 more level", "+1 more level"] },
    ],
    labels: [
      { x: 8, y: 18, text: ["Bearish CHOCH → bullish CHOCH:\nbuy from every level", "Bullish CHOCH → bearish CHOCH:\nsell from every level"], anchor: "start" },
    ],
  },
  supplyDemand: {
    lines: [
      { pts: [[8, 60], [62, 118]] },
      { pts: [[80, 134], [140, 36], [192, 126], [312, 24]] },
    ],
    zones: [{ y1: 116, y2: 146, x1: 64, label: ["Demand", "Supply"] }],
    candles: [{ x: 72, o: 116, c: 140, hi: 112, lo: 146 }],
    labels: [
      { x: 150, y: 176, text: ["Red candle before the impulse:\nmark its open → low", "Green candle before the impulse:\nmark its open → high"], anchor: "middle" },
    ],
  },
  iss: {
    lines: [
      { pts: [[8, 12], [40, 62], [64, 42], [100, 112], [126, 80], [166, 186], [182, 150], [194, 166], [212, 122], [228, 142], [248, 98], [272, 128], [312, 40]] },
      { pts: [[248, 98], [292, 140], [314, 90]], dashed: true },
    ],
    zones: [
      { y1: 118, y2: 126, x1: 212, label: ["Level 3", "Level 3"] },
      { y1: 138, y2: 146, x1: 228, label: ["Level 4", "Level 4"] },
    ],
    hlines: [{ y: 80, x1: 126, x2: 312, label: ["Normal CHOCH (takes longer)", "Normal CHOCH (takes longer)"], lx: 150, anchor: "start" }],
    labels: [
      { x: 182, y: 144, text: ["1", "1"], anchor: "middle" },
      { x: 194, y: 178, text: ["2", "2"], anchor: "middle" },
      { x: 212, y: 116, text: ["3", "3"], anchor: "middle" },
      { x: 230, y: 156, text: ["4", "4"], anchor: "middle" },
      { x: 248, y: 92, text: ["5", "5"], anchor: "middle" },
      { x: 120, y: 196, text: ["Last impulse", "Last impulse"], anchor: "middle" },
    ],
  },
  tjl: {
    lines: [
      { pts: [[8, 188], [52, 126], [74, 150], [114, 80], [140, 116], [190, 26], [224, 80], [250, 30]] },
      { pts: [[256, 116], [290, 40]], dashed: true },
    ],
    zones: [
      { y1: 76, y2: 86, x1: 114, label: ["TJL 1", "TJL 1"] },
      { y1: 112, y2: 122, x1: 140, label: ["TJL 2 · A+ setup", "TJL 2 · A+ setup"] },
    ],
    labels: [
      { x: 114, y: 70, text: ["1", "1"], anchor: "middle" },
      { x: 140, y: 136, text: ["2  last support", "2  last resistance"], anchor: "middle" },
      { x: 190, y: 18, text: ["3  new high confirmed", "3  new low confirmed"], anchor: "middle" },
    ],
  },
};

export function PriceDiagram({ kind, bearish = false, title }: { kind: DiagramKey; bearish?: boolean; title: string }) {
  const s = SPECS[kind];
  // Leave a right margin for zone labels.
  const W = s.zones ? 400 : 320;
  const y = (v: number) => (bearish ? H - v : v);
  const t = (p: [string, string]) => (bearish ? p[1] : p[0]);
  const zoneTone = bearish ? "var(--color-loss)" : "var(--color-profit)";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} className="h-auto w-full rounded-xl border border-line bg-panel">
      <title>{title}</title>
      {[40, 80, 120, 160].map((g) => <line key={g} x1={0} x2={W} y1={g} y2={g} stroke="var(--color-line)" strokeWidth={0.5} />)}
      {s.zones?.map((z, i) => {
        const a = y(z.y1), b = y(z.y2);
        return (
          <g key={`z${i}`}>
            <rect x={z.x1} y={Math.min(a, b)} width={X2 - z.x1} height={Math.abs(b - a)} fill={zoneTone} fillOpacity={0.16} stroke={zoneTone} strokeOpacity={0.5} strokeWidth={0.75} />
            <text x={X2 + 5} y={Math.min(a, b) + Math.abs(b - a) / 2 + 3.5} textAnchor="start" fontSize={9.5} fontWeight={600} fill={zoneTone}>{t(z.label)}</text>
          </g>
        );
      })}
      {s.hlines?.map((l, i) => (
        <g key={`h${i}`}>
          <line x1={l.x1} x2={l.x2} y1={y(l.y)} y2={y(l.y)} stroke="var(--color-muted)" strokeWidth={0.75} strokeDasharray="3 3" />
          {l.label && <text x={l.lx ?? l.x2} y={y(l.y) - 3} textAnchor={l.anchor ?? "end"} fontSize={9} fill="var(--color-muted)">{t(l.label)}</text>}
        </g>
      ))}
      {s.lines.map((l, i) => (
        <polyline key={`l${i}`} points={l.pts.map(([px, py]) => `${px},${y(py)}`).join(" ")} fill="none"
          stroke={l.dashed ? zoneTone : "var(--color-ink)"} strokeOpacity={l.dashed ? 0.8 : 0.85} strokeWidth={l.dashed ? 1.2 : 1.5} strokeDasharray={l.dashed ? "4 3" : undefined} strokeLinejoin="round" />
      ))}
      {s.candles?.map((c, i) => {
        const o = y(c.o), cl = y(c.c);
        const up = cl < o;
        const col = up ? "var(--color-profit)" : "var(--color-loss)";
        return (
          <g key={`c${i}`}>
            <line x1={c.x} x2={c.x} y1={y(c.hi)} y2={y(c.lo)} stroke={col} strokeWidth={1} />
            <rect x={c.x - 4.5} y={Math.min(o, cl)} width={9} height={Math.max(2, Math.abs(cl - o))} fill={col} rx={1} />
          </g>
        );
      })}
      {s.labels?.map((l, i) => {
        const lines = t(l.text).split("\n");
        // Mirror the whole block, keeping its lines in reading order.
        const top = bearish ? H - l.y - LH * (lines.length - 1) + 6 : l.y;
        return (
          <text key={`t${i}`} x={l.x} y={top} textAnchor={l.anchor ?? "start"} fontSize={9.5} fill="var(--color-ink)" fillOpacity={0.8}>
            {lines.map((ln, j) => <tspan key={j} x={l.x} dy={j ? LH : 0}>{ln}</tspan>)}
          </text>
        );
      })}
    </svg>
  );
}
