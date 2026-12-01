import type { ActiveToolSelection, DynamicToolSession, ToolCategoryName } from "./types";
import type { ToolRegistry } from "./registry";
import { preWarmTools } from "./prewarm";

export interface PrepareStepInput {
  turn: number;
  userPrompt: string;
  session: DynamicToolSession;
  registry: ToolRegistry;
  prewarm?: boolean;
}

export function prepareStep(input: PrepareStepInput): ActiveToolSelection {
  let newlyLoaded: string[] = [];
  if (input.turn === 0 && input.prewarm !== false) {
    const cats = preWarmTools(input.userPrompt) as ToolCategoryName[];
    const res = input.session.load(cats);
    newlyLoaded = res.added;
  }
  input.session.tickIdle();
  const snap = input.session.snapshot();
  return { ...snap, newlyLoaded };
}
