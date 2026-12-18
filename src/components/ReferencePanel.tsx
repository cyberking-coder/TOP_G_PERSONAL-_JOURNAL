"use client";

import Link from "next/link";
import type { StrategyVersion } from "@/lib/types";
import { ConfirmationTable } from "./playbook-tools";
import { modelsOf } from "@/lib/grading";

/** The textbook TOPG setup next to the form: strategy description, entry model and example images. */
export function ReferencePanel({ version, entryModelId }: { version: StrategyVersion; entryModelId?: string }) {
  const models = modelsOf(version, entryModelId);
  return (
    <div className="flex flex-col gap-4 text-sm">
      <div>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">
          {version.strategyName} v{version.version}
        </h3>
        <p className="whitespace-pre-line text-ink/90">{version.description}</p>
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted">
          <dt>Bias / entry TF</dt>
          <dd className="text-ink">{version.biasTf} / {version.entryTf}</dd>
          <dt>Default</dt>
          <dd className="text-ink">{version.defaultPositions} × {version.defaultLot} lots</dd>
          <dt>SL</dt>
          <dd className="text-ink">{version.slRule}</dd>
          <dt>TP</dt>
          <dd className="text-ink">{version.tpRule}</dd>
          <dt>Min R:R</dt>
          <dd className="text-ink">1:{version.minRR}</dd>
        </dl>
      </div>
      {models.length ? (
        models.map((model) => (
          <div key={model.id}>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Entry model: {model.name}</h3>
            <p>{model.description}</p>
            {model.requiredComponentIds.length > 0 && (
              <p className="mt-1 text-xs text-muted">
                Needs: {model.requiredComponentIds.map((id) => version.components.find((c) => c.id === id)?.name).filter(Boolean).join(", ")}
              </p>
            )}
            {model.exampleImage && <img src={model.exampleImage} alt={`${model.name} example`} className="mt-2 rounded-lg border border-line" />}
          </div>
        ))
      ) : (
        <p className="text-xs text-muted">Pick an entry model to see its description.</p>
      )}
      <div>
        <h3 className="mb-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted">
          Entry confirmation <Link href="/playbook" target="_blank" className="normal-case tracking-normal text-accent">Open playbook</Link>
        </h3>
        <ConfirmationTable className="text-xs" />
      </div>
      <div>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Components</h3>
        <ul className="space-y-2">
          {version.components.map((c) => (
            <li key={c.id} className="rounded-lg border border-line bg-panel-2 p-2">
              <div className="flex justify-between gap-2 text-xs">
                <strong>{c.name}</strong>
                <span className="capitalize text-muted">{c.type} · w{c.weight}</span>
              </div>
              <p className="text-xs text-muted">{c.description}</p>
              {c.exampleImage && <img src={c.exampleImage} alt={`${c.name} example`} className="mt-1 rounded border border-line" />}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
