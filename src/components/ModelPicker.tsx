"use client";

import clsx from "clsx";
import { Check, X } from "lucide-react";
import { modelIds, modelsOf, toggleModel } from "@/lib/grading";
import type { StrategyVersion } from "@/lib/types";

/**
 * Pick one entry model or a combination of them (e.g. QML + M15 A+).
 * The value is the "+"-joined id list kept in Trade.entryModelId.
 */
export function ModelPicker({
  version,
  value,
  onChange,
  label = "Entry model (strategy)",
  required,
  invalid,
}: {
  version: StrategyVersion;
  value?: string;
  onChange: (next: string | undefined) => void;
  label?: string;
  required?: boolean;
  invalid?: boolean;
}) {
  const on = new Set(modelIds(value));
  const chosen = modelsOf(version, value);
  return (
    <fieldset className="min-w-0">
      <legend className="label mb-1.5 flex w-full items-center gap-2">
        <span>{label}{required && <span className="text-loss"> *</span>}</span>
        <span className="ml-auto text-[11px] font-normal normal-case tracking-normal text-faint">Pick one or combine several</span>
      </legend>
      <div className={clsx("grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6", invalid && "rounded-xl ring-1 ring-loss/60 ring-offset-4 ring-offset-panel")}>
        {version.entryModels.map((m) => {
          const active = on.has(m.id);
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={active}
              title={m.description}
              onClick={() => onChange(toggleModel(version, value, m.id))}
              className={clsx(
                "relative flex min-h-[44px] items-center justify-center rounded-xl border px-2 text-sm font-semibold transition",
                active ? "border-accent bg-accent/15 text-accent" : "border-line bg-panel-2 text-ink/80 hover:border-faint",
              )}
            >
              {active && <Check className="absolute right-1.5 top-1.5 h-3 w-3" aria-hidden />}
              {m.name}
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex min-h-[28px] flex-wrap items-center gap-2 text-xs">
        {chosen.length === 0 ? (
          <span className="text-muted">No entry model chosen yet.</span>
        ) : (
          <>
            <span className="text-muted">{chosen.length > 1 ? "Combination:" : "Model:"}</span>
            <strong className="text-ink" data-testid="model-combo">{chosen.map((m) => m.name).join(" + ")}</strong>
            <button type="button" onClick={() => onChange(undefined)} className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-muted hover:text-loss">
              <X className="h-3 w-3" /> Clear
            </button>
          </>
        )}
      </div>
    </fieldset>
  );
}
