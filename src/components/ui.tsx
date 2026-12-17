"use client";

import clsx from "clsx";
import { useEffect, useId, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from "react";
import type { Badge, Grade } from "@/lib/types";
import { fmtMoney } from "@/lib/calc";

export function Card({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx("rounded-xl border border-line bg-panel p-4", className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-semibold text-ink">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "outline"; size?: "sm" | "md" };
export function Button({ variant = "outline", size = "md", className, ...p }: BtnProps) {
  return (
    <button
      {...p}
      className={clsx(
        "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition disabled:cursor-not-allowed disabled:opacity-40",
        size === "sm" ? "h-8 px-2.5 text-xs" : "h-10 px-4 text-sm",
        variant === "primary" && "bg-accent text-accent-ink hover:brightness-110",
        variant === "outline" && "border border-line bg-panel-2 text-ink hover:border-accent",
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
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-muted">
        {label}
        {required && <span className="text-loss"> *</span>}
      </label>
      {children(id)}
      {hint && <p className="text-[11px] text-muted">{hint}</p>}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T | undefined; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex w-full rounded-lg border border-line bg-panel-2 p-0.5">
      {options.map((o) => (
        <button
          type="button"
          role="radio"
          aria-checked={value === o.value}
          key={o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "min-h-9 flex-1 rounded-md px-2 text-xs font-medium transition sm:text-sm",
            value === o.value ? "bg-accent text-accent-ink" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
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
    <span className={clsx("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold", b.cls)}>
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
            "min-h-8 rounded-full border px-3 text-xs transition",
            value.includes(o) ? "border-accent bg-accent/15 text-accent" : "border-line text-muted hover:text-ink",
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
          className="h-8 w-32 rounded-full border border-dashed border-line bg-transparent px-3 text-xs outline-none focus:border-accent"
        />
      )}
    </div>
  );
}

export function Modal({ open, onClose, title, children, dismissable = true, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; dismissable?: boolean; wide?: boolean }) {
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
      className={clsx("m-auto w-[calc(100%-2rem)] rounded-2xl border border-line bg-panel p-0 text-ink backdrop:bg-black/70", wide ? "max-w-4xl" : "max-w-lg")}
    >
      {open && (
        <div className="p-5">
          <div className="mb-4 flex items-start justify-between gap-3">
            <h2 className="text-lg font-semibold">{title}</h2>
            {dismissable && (
              <button onClick={onClose} aria-label="Close" className="rounded-md px-2 text-xl leading-none text-muted hover:text-ink">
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
      <div className="relative h-full w-full max-w-3xl overflow-y-auto border-l border-line bg-bg shadow-2xl">{children}</div>
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "profit" | "loss" | "accent" }) {
  return (
    <div className="rounded-xl border border-line bg-panel p-3">
      <div className="text-[11px] uppercase tracking-wide text-muted">{label}</div>
      <div className={clsx("mt-1 text-xl font-bold tabular-nums", tone === "profit" && "text-profit", tone === "loss" && "text-loss", tone === "accent" && "text-accent")}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-muted">{sub}</div>}
    </div>
  );
}

export function ProgressBar({ pct, label }: { pct: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-2 w-full overflow-hidden rounded-full bg-panel-2">
      <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">{children}</div>;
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
