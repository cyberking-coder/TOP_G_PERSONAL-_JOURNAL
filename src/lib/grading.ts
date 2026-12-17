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

export function gradeSetup(v: StrategyVersion, componentIds: string[], entryModelId?: string): GradeResult {
  const present = new Set(componentIds);
  const required = requiredComponentIds(v, entryModelId);
  const missingRequired = required
    .filter((id) => !present.has(id))
    .map((id) => v.components.find((c) => c.id === id)?.name ?? id);
  const bonusCount = v.components.filter((c) => c.type === "bonus" && present.has(c.id) && !required.includes(c.id)).length;
  const score = v.components.filter((c) => present.has(c.id)).reduce((s, c) => s + c.weight, 0);
  const maxScore = v.components.reduce((s, c) => s + c.weight, 0);

  let grade: Grade;
  if (missingRequired.length === 0) grade = bonusCount >= v.grading.bonusForAPlus ? "A+" : "A";
  else if (missingRequired.length <= v.grading.maxMissingForB) grade = "B";
  else grade = "C";

  return { grade, missingRequired, bonusCount, score, maxScore };
}
