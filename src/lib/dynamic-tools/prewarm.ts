import type { ToolCategoryName } from "./types";

export interface PrewarmRule {
  categories: ToolCategoryName[];
  patterns: RegExp[];
}

export const PREWARM_RULES: PrewarmRule[] = [
  { categories: ["filesystem", "terminal"], patterns: [/\b(commit|branch|pull request|merge|rebase|git|diff|log)\b/i] },
  { categories: ["filesystem"], patterns: [/\b(file|read|write|edit|search|code|refactor|directory|folder)\b/i] },
  { categories: ["terminal"], patterns: [/\b(command|terminal|run|build|test|script|npm|node)\b/i] },
  { categories: ["web"], patterns: [/\b(browser|page|url|click|navigate|screenshot|web|site)\b/i] },
  { categories: ["memory"], patterns: [/\b(memory|remember|note|save)\b/i] },
  { categories: ["skills"], patterns: [/\b(skill)\b/i] },
  { categories: ["session"], patterns: [/\b(todo|task|scratchpad|playbook|session)\b/i] },
  { categories: ["agents"], patterns: [/\b(subagent|delegate|research)\b/i] },
  { categories: ["mcp"], patterns: [/\b(mcp|connector|server|tool)\b/i] },
];

export function preWarmTools(prompt: string, rules: PrewarmRule[] = PREWARM_RULES): ToolCategoryName[] {
  const cats = new Set<ToolCategoryName>(["core"]);
  for (const rule of rules) {
    if (rule.patterns.some((p) => p.test(prompt))) {
      for (const c of rule.categories) cats.add(c);
    }
  }
  return [...cats];
}
