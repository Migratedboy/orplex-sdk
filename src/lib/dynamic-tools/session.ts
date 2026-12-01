import type { ActiveToolSelection, DynamicToolSession, DynamicToolSessionOptions, ToolCategoryName } from "./types";
import type { ToolRegistry } from "./registry";

const CORE_DEFAULTS = ["read_file", "list_files", "load_tools"];

export class DynamicToolSessionImpl implements DynamicToolSession {
  private readonly registry: ToolRegistry;
  private readonly idleDecayTurns: number;
  private readonly maxActiveTools: number;
  private active: string[] = [...CORE_DEFAULTS];
  private activeSet: Set<string> = new Set(CORE_DEFAULTS);
  private turnsSinceLoad = 0;

  constructor(registry: ToolRegistry, opts?: DynamicToolSessionOptions) {
    this.registry = registry;
    this.idleDecayTurns = opts?.idleDecayTurns ?? 6;
    this.maxActiveTools = opts?.maxActiveTools ?? 25;
    if (opts?.initialActive) {
      for (const name of opts.initialActive) {
        if (this.activeSet.has(name)) continue;
        if (!this.registry.byName(name)) continue;
        if (this.active.length >= this.maxActiveTools) continue;
        this.active.push(name);
        this.activeSet.add(name);
      }
    }
    // Ensure defaults exist in registry; keep names even if not registered (host may add later).
  }

  get activeNames(): readonly string[] {
    return this.active;
  }

  load(categories?: ToolCategoryName[], toolNames?: string[]): { added: string[]; skipped: string[] } {
    const wanted: string[] = [];
    if (categories) {
      for (const c of categories) {
        for (const t of this.registry.categoryTools(c)) wanted.push(t);
      }
    }
    if (toolNames) wanted.push(...toolNames);

    const added: string[] = [];
    const skipped: string[] = [];
    for (const name of wanted) {
      if (this.activeSet.has(name)) continue;
      if (!this.registry.byName(name)) { skipped.push(name); continue; }
      if (this.active.length >= this.maxActiveTools) { skipped.push(name); continue; }
      this.active.push(name);
      this.activeSet.add(name);
      added.push(name);
    }
    this.turnsSinceLoad = 0;
    return { added, skipped };
  }

  isActive(name: string): boolean {
    return this.activeSet.has(name);
  }

  resetForNewTask(): void {
    this.active = [...CORE_DEFAULTS];
    this.activeSet = new Set(CORE_DEFAULTS);
    this.turnsSinceLoad = 0;
  }

  tickIdle(): void {
    this.turnsSinceLoad++;
    if (this.turnsSinceLoad >= this.idleDecayTurns) {
      this.resetForNewTask();
    }
  }

  snapshot(): ActiveToolSelection {
    const defs = this.registry.defsFor(this.active);
    return {
      activeNames: [...this.active],
      defs,
      catalogText: this.registry.catalogText(),
      newlyLoaded: [],
    };
  }
}
