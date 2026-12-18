import type { Grade, StrategyVersion } from "./types";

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
  const model = v.entryModels.find((m) => m.id === entryModelId);
  model?.requiredComponentIds.forEach((id) => ids.add(id));
  return [...ids];
}

/**
 * Components that count for a trade. A component that defines an entry model
 * (QML, TJL, DB / DT …) only counts on trades of a model that uses it: TJL's
 * weight means nothing on a QML trade. Shared confluences always count.
 * With no model chosen, every component counts.
 */
export function relevantComponentIds(v: StrategyVersion, entryModelId?: string): Set<string> {
  const model = v.entryModels.find((m) => m.id === entryModelId);
  if (!model) return new Set(v.components.map((c) => c.id));
  const setupIds = new Set(v.entryModels.flatMap((m) => m.requiredComponentIds));
  const own = new Set(model.requiredComponentIds);
  return new Set(v.components.filter((c) => c.type === "required" || own.has(c.id) || !setupIds.has(c.id)).map((c) => c.id));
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
