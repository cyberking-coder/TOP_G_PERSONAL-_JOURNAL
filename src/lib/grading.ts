import type { EntryModel, Grade, StrategyVersion } from "./types";

/**
 * A trade can combine several entry models (e.g. QML + M15 A+). They are kept
 * in the one entryModelId field, joined with "+", so no schema change is needed.
 */
export const MODEL_SEP = "+";
export function modelIds(entryModelId?: string): string[] {
  return (entryModelId ?? "").split(MODEL_SEP).map((s) => s.trim()).filter(Boolean);
}
export function joinModelIds(ids: string[]): string | undefined {
  const u = [...new Set(ids.filter(Boolean))];
  return u.length ? u.join(MODEL_SEP) : undefined;
}
/** The version's models for a trade, in blueprint order. */
export function modelsOf(v: StrategyVersion | undefined, entryModelId?: string): EntryModel[] {
  if (!v) return [];
  const ids = new Set(modelIds(entryModelId));
  return v.entryModels.filter((m) => ids.has(m.id));
}
/** "QML + M15 A+", or undefined when no model is set. */
export function modelLabel(v: StrategyVersion | undefined, entryModelId?: string): string | undefined {
  const ms = modelsOf(v, entryModelId);
  return ms.length ? ms.map((m) => m.name).join(" + ") : undefined;
}
/** Toggle one model in a combination, keeping blueprint order. */
export function toggleModel(v: StrategyVersion, entryModelId: string | undefined, id: string): string | undefined {
  const cur = new Set(modelIds(entryModelId));
  if (cur.has(id)) cur.delete(id); else cur.add(id);
  return joinModelIds(v.entryModels.map((m) => m.id).filter((x) => cur.has(x)));
}

export interface GradeResult {
  grade: Grade;
  missingRequired: string[]; // component names
  bonusCount: number;
  score: number; // sum of weights present
  maxScore: number;
}

/** Required = blueprint Required components plus those the chosen entry model needs. */
export function requiredComponentIds(v: StrategyVersion, entryModelId?: string): string[] {
  const ids = new Set(v.components.filter((c) => c.type === "required").map((c) => c.id));
  modelsOf(v, entryModelId).forEach((m) => m.requiredComponentIds.forEach((id) => ids.add(id)));
  return [...ids];
}

/**
 * Components that count for a trade. A component that defines an entry model
 * (QML, TJL, DB / DT …) only counts on trades of a model that uses it: TJL's
 * weight means nothing on a QML trade. Shared confluences always count.
 * With several models combined, each one's components count.
 * With no model chosen, every component counts.
 */
export function relevantComponentIds(v: StrategyVersion, entryModelId?: string): Set<string> {
  const models = modelsOf(v, entryModelId);
  if (!models.length) return new Set(v.components.map((c) => c.id));
  const setupIds = new Set(v.entryModels.flatMap((m) => m.requiredComponentIds));
  const own = new Set(models.flatMap((m) => m.requiredComponentIds));
  return new Set(v.components.filter((c) => c.type === "required" || own.has(c.id) || !setupIds.has(c.id)).map((c) => c.id));
}

/**
 * Components after the entry models change: drop ones that no longer count,
 * tick the ones every chosen model needs.
 */
export function componentsForModels(v: StrategyVersion, componentIds: string[], entryModelId?: string): string[] {
  const keep = relevantComponentIds(v, entryModelId);
  return [...new Set([...componentIds.filter((id) => keep.has(id)), ...modelsOf(v, entryModelId).flatMap((m) => m.requiredComponentIds)])];
}

/** Entry models that need a component, for labels like "Used by QML". */
export function modelsUsing(v: StrategyVersion, componentId: string): string[] {
  return v.entryModels.filter((m) => m.requiredComponentIds.includes(componentId)).map((m) => m.name);
}

export function gradeSetup(v: StrategyVersion, componentIds: string[], entryModelId?: string): GradeResult {
  const present = new Set(componentIds);
  const required = requiredComponentIds(v, entryModelId);
  const missingRequired = required
    .filter((id) => !present.has(id))
    .map((id) => v.components.find((c) => c.id === id)?.name ?? id);
  const relevant = relevantComponentIds(v, entryModelId);
  const counted = v.components.filter((c) => relevant.has(c.id));
  const bonusCount = counted.filter((c) => c.type === "bonus" && present.has(c.id) && !required.includes(c.id)).length;
  const score = counted.filter((c) => present.has(c.id)).reduce((s, c) => s + c.weight, 0);
  const maxScore = counted.reduce((s, c) => s + c.weight, 0);

  let grade: Grade;
  if (missingRequired.length === 0) grade = bonusCount >= v.grading.bonusForAPlus ? "A+" : "A";
  else if (missingRequired.length <= v.grading.maxMissingForB) grade = "B";
  else grade = "C";

  return { grade, missingRequired, bonusCount, score, maxScore };
}
