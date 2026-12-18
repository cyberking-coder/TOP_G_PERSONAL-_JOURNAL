"use client";

import clsx from "clsx";
import { useEffect, useId, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import type { Badge, Direction, Grade } from "@/lib/types";
import { fmtMoney } from "@/lib/calc";

export function Card({ title, icon, sub, action, children, className, bodyClass }: { title?: ReactNode; icon?: ReactNode; sub?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={clsx("surface p-5 sm:p-6", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink sm:text-base">
                {icon && <span className="text-accent [&>svg]:h-4 [&>svg]:w-4">{icon}</span>}
                {title}
              </h2>
            )}
            {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

/** Uppercase section label with a blue icon, as used on the trade journal page. */
export function SectionLabel({ icon, children, action }: { icon?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink/85">
        {icon && <span className="text-accent [&>svg]:h-4 [&>svg]:w-4">{icon}</span>}
        {children}
      </h3>
      {action}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "outline" | "soft"; size?: "sm" | "md" };
export function Button({ variant = "outline", size = "md", className, ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition disabled:cursor-not-allowed disabled:opacity-40 [&>svg]:h-4 [&>svg]:w-4",
        size === "sm" ? "h-9 px-3 text-[13px]" : "h-11 px-5 text-sm",
        variant === "primary" && "bg-accent text-accent-ink shadow-[0_6px_24px_-6px_color-mix(in_oklab,var(--accent)_70%,transparent)] hover:brightness-110",
        variant === "outline" && "border border-line bg-panel text-ink hover:border-faint",
        variant === "soft" && "border border-accent/30 bg-accent/10 text-accent hover:bg-accent/15",
        variant === "ghost" && "text-muted hover:bg-panel-2 hover:text-ink",
        variant === "danger" && "border border-loss/40 text-loss hover:bg-loss/10",
        className,
      )}
    />
  );
}

export function Field({ label, hint, children, required }: { label: string; hint?: ReactNode; children: (id: string) => ReactNode; required?: boolean }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="label">
        {label}
        {required && <span className="text-loss"> *</span>}
      </label>
      {children(id)}
      {hint && <p className="text-[11px] text-muted">{hint}</p>}
    </div>
  );
}

/** Pill tab group. tone "neutral" = grey active pill (dashboard periods); "accent" = blue active pill. */
export function Segmented<T extends string>({ value, options, onChange, label, tone = "accent", className }: { value: T | undefined; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; label: string; tone?: "accent" | "neutral"; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={clsx("scroll-thin inline-flex w-full max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-panel-2 p-1", className)}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            type="button"
            role="radio"
            aria-checked={on}
            key={o.value}
            onClick={() => onChange(o.value)}
            className={clsx(
              "inline-flex min-h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-medium transition [&>svg]:h-3.5 [&>svg]:w-3.5",
              on && tone === "accent" && "bg-accent text-accent-ink",
              on && tone === "neutral" && "bg-panel-3 text-ink",
              !on && "text-muted hover:text-ink",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Small coloured status pill (SHORT / LONG / Loser / Manual …). */
export function Tag({ tone = "muted", children, className, dot }: { tone?: "profit" | "loss" | "warn" | "accent" | "muted" | "purple" | "teal"; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold [&>svg]:h-3 [&>svg]:w-3",
        tone === "profit" && "border-profit/25 bg-profit/15 text-profit",
        tone === "accent" && "border-accent/25 bg-accent/15 text-accent",
        tone === "loss" && "border-loss/25 bg-loss/15 text-loss",
        tone === "warn" && "border-warn/25 bg-warn/15 text-warn",
        tone === "purple" && "border-purple/25 bg-purple/15 text-purple",
        tone === "teal" && "border-teal/25 bg-teal/15 text-teal",
        tone === "muted" && "border-line bg-panel-2 text-muted",
        className,
      )}
    >
      {dot && <i className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/** Round gold coin used as the instrument icon (XAUUSD). */
export function Coin({ size = 22 }: { size?: number }) {
  return (
    <span aria-hidden className="inline-grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#ffd54a] to-[#f0a500] shadow-[inset_0_-2px_0_rgba(0,0,0,.15)]" style={{ width: size, height: size }}>
      <svg viewBox="0 0 24 24" style={{ width: size * 0.6, height: size * 0.6 }}>
        <path d="M4 15l3-6h5l-3 6zM10 15l3-6h5l-3 6z" fill="#fff6d0" stroke="#b37800" strokeWidth="0.8" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

const BADGE: Record<Badge, { label: string; cls: string }> = {
  clean: { label: "Clean", cls: "bg-profit/15 text-profit border-profit/30" },
  minor: { label: "Minor slips", cls: "bg-warn/15 text-warn border-warn/30" },
  broken: { label: "Rules broken", cls: "bg-loss/15 text-loss border-loss/30" },
};
export function ComplianceBadge({ badge, pct }: { badge: Badge; pct?: number }) {
  const b = BADGE[badge];
  return (
    <span className={clsx("inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold", b.cls)}>
      {b.label}
      {pct !== undefined && <span className="opacity-80">· {pct}%</span>}
    </span>
  );
}
export const badgeLabel = (b: Badge) => BADGE[b].label;

export function GradeChip({ grade }: { grade?: Grade }) {
  if (!grade) return <span className="text-muted">—</span>;
  return (
    <span
      className={clsx(
        "inline-flex h-6 min-w-8 items-center justify-center rounded-md border px-1.5 text-xs font-bold",
        grade === "A+" && "border-accent/40 bg-accent/15 text-accent",
        grade === "A" && "border-profit/30 text-profit",
        grade === "B" && "border-warn/30 text-warn",
        grade === "C" && "border-loss/30 text-loss",
      )}
    >
      {grade}
    </span>
  );
}

export function Pnl({ value, currency, className }: { value?: string | number; currency?: string; className?: string }) {
  const n = value === undefined || value === "" ? undefined : Number(value);
  return (
    <span className={clsx("font-semibold tabular-nums", n === undefined ? "text-muted" : n > 0 ? "text-profit" : n < 0 ? "text-loss" : "text-ink", className)}>
      {fmtMoney(value, currency)}
    </span>
  );
}

export function Chips({ options, value, onChange, allowCustom, label }: { options: string[]; value: string[]; onChange: (v: string[]) => void; allowCustom?: boolean; label: string }) {
  const [custom, setCustom] = useState("");
  const all = [...new Set([...options, ...value])];
  const toggle = (o: string) => onChange(value.includes(o) ? value.filter((x) => x !== o) : [...value, o]);
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      {all.map((o) => (
        <button
          type="button"
          key={o}
          aria-pressed={value.includes(o)}
          onClick={() => toggle(o)}
          className={clsx(
            "min-h-9 rounded-lg border px-3 text-xs font-medium transition",
            value.includes(o) ? "border-accent/50 bg-accent/15 text-accent" : "border-line bg-panel-2 text-muted hover:text-ink",
          )}
        >
          {o}
        </button>
      ))}
      {allowCustom && (
        <input
          aria-label={`Add custom ${label.toLowerCase()} tag`}
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && custom.trim()) {
              e.preventDefault();
              if (!value.includes(custom.trim())) onChange([...value, custom.trim()]);
              setCustom("");
            }
          }}
          placeholder="+ custom, Enter"
          className="h-9 w-36 rounded-lg border border-dashed border-line bg-transparent px-3 text-xs outline-none focus:border-accent"
        />
      )}
    </div>
  );
}

export function Modal({ open, onClose, title, children, dismissable = true, wide, icon }: { open: boolean; onClose: () => void; title: string; children: ReactNode; dismissable?: boolean; wide?: boolean; icon?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissable) onClose();
      }}
      className={clsx("m-auto w-[calc(100%-2rem)] rounded-[22px] border border-line bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm", wide ? "max-w-4xl" : "max-w-xl")}
    >
      {open && (
        <div className="p-6 sm:p-7">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-3 text-xl font-semibold">
              <span aria-hidden className="grid h-11 w-11 place-items-center rounded-xl bg-accent/15 text-xl text-accent">{icon ?? "+"}</span>
              {title}
            </h2>
            {dismissable && (
              <button onClick={onClose} aria-label="Close" className="rounded-md px-2 text-2xl leading-none text-muted hover:text-ink">
                ×
              </button>
            )}
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Drawer({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label={label}>
      <button aria-label="Close" className="no-print absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative h-full w-full max-w-4xl overflow-y-auto border-l border-line bg-bg shadow-2xl scroll-thin">{children}</div>
    </div>
  );
}

export function Stat({ label, value, sub, tone, icon, iconTone = "accent", children }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "profit" | "loss" | "accent"; icon?: ReactNode; iconTone?: "accent" | "gold" | "loss" | "teal"; children?: ReactNode }) {
  return (
    <div className="surface flex items-start gap-4 p-5">
      {icon && (
        <span
          aria-hidden
          className={clsx(
            "grid h-12 w-12 shrink-0 place-items-center rounded-xl border [&>svg]:h-5 [&>svg]:w-5",
            iconTone === "accent" && "border-accent/20 bg-accent/10 text-accent",
            iconTone === "gold" && "border-gold/20 bg-gold/10 text-gold",
            iconTone === "loss" && "border-loss/20 bg-loss/10 text-loss",
            iconTone === "teal" && "border-teal/20 bg-teal/10 text-teal",
          )}
        >
          {icon}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="label">{label}</div>
        <div className={clsx("mt-1 truncate text-[26px] font-bold leading-tight tracking-tight tabular-nums", tone === "profit" && "text-profit", tone === "loss" && "text-loss", tone === "accent" && "text-accent")}>{value}</div>
        {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
        {children}
      </div>
    </div>
  );
}

export function ProgressBar({ pct, label }: { pct: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-1.5 w-full overflow-hidden rounded-full bg-panel-3">
      <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-line bg-panel-2/40 p-10 text-center text-sm text-muted">{children}</div>;
}

/** Object URL for a Blob, revoked on change/unmount. */
export function useBlobUrl(blob?: Blob) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

/** Long / Short toggle: blue for long, red for short, as in the Add Trade modal. */
export function DirectionToggle({ value, onChange }: { value: Direction; onChange: (d: Direction) => void }) {
  return (
    <div role="radiogroup" aria-label="Direction" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-panel-2 p-1">
      {(["long", "short"] as Direction[]).map((d) => {
        const on = value === d;
        return (
          <button key={d} type="button" role="radio" aria-checked={on} onClick={() => onChange(d)}
            className={clsx("flex h-11 items-center justify-center gap-2 rounded-lg text-[15px] font-semibold capitalize transition",
              on && d === "long" && "bg-accent/20 text-accent", on && d === "short" && "bg-loss/20 text-loss", !on && "text-muted hover:text-ink")}>
            {d === "long" ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}{d}
          </button>
        );
      })}
    </div>
  );
}

