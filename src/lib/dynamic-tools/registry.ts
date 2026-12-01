import type { CategoryEntry, ToolCategoryName, ToolDef } from "./types";
import { CATEGORY_CATALOG, ALL_CATEGORIES, catalogText as catalogTextFn } from "./catalog";

export class ToolRegistry {
  private readonly defsByName: Map<string, ToolDef>;
  private readonly orderedNames: string[];

  constructor(defs: ToolDef[]) {
    this.defsByName = new Map();
    this.orderedNames = [];
    for (const d of defs) {
      const name = d?.function?.name;
      if (typeof name !== "string" || this.defsByName.has(name)) continue;
      this.defsByName.set(name, d);
      this.orderedNames.push(name);
    }
  }

  get categories(): CategoryEntry[] {
    return ALL_CATEGORIES.map((c) => CATEGORY_CATALOG[c]);
  }

  byName(name: string): ToolDef | undefined {
    return this.defsByName.get(name);
  }

  categoryTools(cat: ToolCategoryName): string[] {
    return [...CATEGORY_CATALOG[cat].tools];
  }

  catalogText(cats?: ToolCategoryName[]): string {
    return catalogTextFn(cats);
  }

  defsFor(names: Iterable<string>): ToolDef[] {
    const out: ToolDef[] = [];
    const seen = new Set<string>();
    for (const n of names) {
      if (seen.has(n)) continue;
      const d = this.defsByName.get(n);
      if (d) { seen.add(n); out.push(d); }
    }
    // Preserve registry (stable) order rather than insertion order for cache stability.
    const nameSet = new Set(names);
    return this.orderedNames
      .filter((n) => nameSet.has(n))
      .map((n) => this.defsByName.get(n) as ToolDef);
  }
}
