// dynamic-tools/types.ts — Dynamic tool loading & routing (non-invasive wrapper).

export type ToolCategoryName =
  | "core" | "filesystem" | "terminal" | "web" | "memory"
  | "skills" | "session" | "agents" | "mcp";

/** OpenAI-compatible function def; structurally matches M3_TOOL_DEFINITIONS entries. */
export interface ToolDef {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface CategoryEntry {
  name: ToolCategoryName;
  summary: string;
  tools: string[];
}

export interface ActiveToolSelection {
  activeNames: string[];
  defs: ToolDef[];
  catalogText: string;
  newlyLoaded: string[];
}

export interface DynamicToolSessionOptions {
  idleDecayTurns?: number;
  maxActiveTools?: number;
  initialActive?: string[];
}

export interface DynamicToolSession {
  readonly activeNames: readonly string[];
  load(categories?: ToolCategoryName[], toolNames?: string[]): { added: string[]; skipped: string[] };
  isActive(name: string): boolean;
  resetForNewTask(): void;
  tickIdle(): void;
  snapshot(): ActiveToolSelection;
}
