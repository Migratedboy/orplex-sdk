# Dynamic Tool Loading & Routing Plan (50-Tool Token Optimization)

> PLAN MODE ONLY — design document. No source files were modified.

## 0. Audit Summary

- **Built-in tools**: 49 schemas in `src/lib/tool-definitions.ts` (`M3_TOOL_DEFINITIONS`), exported as OpenAI-compatible function defs. Plus `mcp_call` and MCP discovery meta tools (`mcp_search_tools`, `mcp_describe_tool`) managed by `src/lib/mcp/tool-builder.ts`.
- **Current pain**: every step sends all 49 schemas (~6,650 tokens) regardless of task; tight-TPM lanes already need a curated `LEAN_TOOL_NAMES` (29 tools) because the full array 413s.
- **Existing primitives to reuse**: `src/lib/tool-registry.ts` (single categorisation table), `src/lib/mcp/dynamic-tools.ts` (`routeTools` keyword ranker), `src/lib/mcp/tool-builder.ts` (MCP roster + over-cap meta tools), `src/lib/agent/loop-engine.ts` (`runTurnLoop` with `onTurnStart`/`callModel` hooks).
- **Agent loop insertion point**: `callModel(turn)` is where the host builds the `tools` array passed to the provider. `onTurnStart(turn)` runs before each model call. Both are the natural seams for a `prepareStep`-style adapter.

## 1. Tool Inventory & Domain Grouping

| Category | Tools (count) | Always-on? | Notes |
|---|---|---|---|
| `core` | `read_file`, `list_files`, `load_tools` (meta, new) (3) | **Yes** | Universal, low-token; `load_tools` is the only meta tool |
| `filesystem` | `extract_archive`, `write_file`, `create_file`, `write_file_chunk`, `edit_file`, `batch_edit`, `apply_edit_ops`, `search_code`, `code_search`, `undo_last_change` (10) | No | All workspace file verbs |
| `terminal` | `run_command`, `run_in_sandbox` (2) | No | Execution lane |
| `web` | `web_search`, `take_screenshot`, `preview_browser`, `verify_app`, `browser_navigate`, `browser_read`, `browser_click`, `browser_type`, `browser_press`, `browser_scroll`, `browser_console`, `browser_screenshot`, `browser_find`, `browser_wait_for`, `browser_hover`, `browser_select`, `browser_tabs`, `browser_network`, `browser_evaluate` (19) | No | Largest token bucket (~2,496 tokens) |
| `memory` | `memory_list`, `memory_read`, `memory_write`, `memory_str_replace`, `memory_append`, `memory_delete` (6) | No | App memory / deliverables |
| `skills` | `skill_create`, `use_skill` (2) | No | Skill authoring + use |
| `session` | `playbook_search`, `session_search`, `todo_list`, `scratchpad_update`, `ask_question`, `ask_clarification` (6) | No | Conversation notes / UX |
| `agents` | `spawn_subagent` (1) | No | Cost-heavy; load on demand |
| `mcp` | `mcp_call` + `mcp_search_tools` + `mcp_describe_tool` (3) | Discovery meta always; `mcp_call` on demand | Reuses `tool-builder.ts` MCP roster/routing |

Total built-ins: 49 + 1 new meta (`load_tools`) = 50 tools covered by the layer. MCP per-server tools remain governed by `tool-builder` and its existing `routeTools` ranker; the new layer only decides which *built-in* categories are hydrated.

### Core rationale
`read_file` + `list_files` cover ~60% of simple inspection turns with zero extra round-trips, and `load_tools` is the single discovery entry point. `search_code` is intentionally *not* core: it is larger and only needed when the task is code navigation; pre-warming (§3) adds it automatically when the prompt mentions code/search terms.

## 2. End-to-End Execution Flow

### Scenario A — Pre-warmed hit (zero extra round-trip)
1. User: *"show me the git log and the README"*.
2. Host calls `preWarmTools(prompt)` → regex/keyword matcher sees `read`/`file`/`log` → returns `['core', 'filesystem', 'terminal']`.
3. `DynamicToolSession.load(['core','filesystem','terminal'])` hydrates `activeToolSet` (append-only) before Step 1.
4. `prepareStep()` emits `core + filesystem + terminal` defs (~126 + 1,727 + 182 = ~2,035 tokens) plus the compact category catalog (~200 tokens) in the system prompt.
5. Step 1 model call already has `run_command` (for `git log`) and `read_file` → executes immediately. No `load_tools` turn spent.

### Scenario B — Dynamic discovery (multi-domain, unexpected)
1. User: *"refactor the auth module and update the docs site"*.
2. `preWarmTools` returns only `['core']` (no strong keyword hit for web/memory).
3. Step 1: model receives only `core` (~246 tokens) + catalog (~200 tokens).
4. Model decides it needs `edit_file`, `web_search`, `browser_navigate` → calls `load_tools({ categories: ['filesystem','web'] })`.
5. `load_tools` handler appends those schemas to `activeToolSet` (idempotent; never removes/reorders).
6. Step 2: `prepareStep()` emits `core + filesystem + web` (~246 + 1,727 + 2,496 = ~4,469 tokens) and the model executes the real calls.

### Append-only guarantee
`activeToolSet` is an ordered `string[]` + `Set<string>`. Loads only append new names; duplicates are ignored. Reordering never happens, so the prompt-prefix (system prompt → catalog → tool defs) stays byte-stable for providers that cache prefixes. Reset/decay only on:
- brand-new user task (`session.resetForNewTask()`), or
- `N` idle turns with no load (default `IDLE_DECAY_TURNS = 6`), which starts a fresh set on the next turn.

## 3. Exact TypeScript Interfaces & File Structure

Proposed new module (non-invasive wrapper; no existing tool internals touched):

```
src/lib/dynamic-tools/
  types.ts          # interfaces below
  catalog.ts        # CATEGORY_CATALOG: Record<category, {summary, tools[]}>
  registry.ts       # ToolRegistry class
  session.ts        # DynamicToolSession class
  prewarm.ts        # preWarmTools(prompt): string[]
  load-tools.ts     # LOAD_TOOLS_DEF + createLoadToolsHandler(session)
  adapter.ts        # prepareStep(...) -> ActiveToolSelection
  index.ts          # re-exports
```

### `types.ts`

```ts
export type ToolCategoryName =
  | "core" | "filesystem" | "terminal" | "web" | "memory"
  | "skills" | "session" | "agents" | "mcp";

export interface ToolDef {               // OpenAI-compatible, same shape as M3_TOOL_DEFINITIONS
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface CategoryEntry {
  name: ToolCategoryName;
  summary: string;                       // <= 12 words, used in the catalog line
  tools: string[];                       // tool names in this category
}

export interface ActiveToolSelection {
  /** Ordered, append-only list of tool names to send this step. */
  activeNames: string[];
  /** Full defs for active names (core + hydrated). */
  defs: ToolDef[];
  /** Compact catalog string injected into the system prompt (~150-200 tokens). */
  catalogText: string;
  /** Names added this step (for logging/metrics). */
  newlyLoaded: string[];
}

export interface DynamicToolSessionOptions {
  idleDecayTurns?: number;               // default 6
  maxActiveTools?: number;               // default 25 (safety cap)
}

export interface DynamicToolSession {
  readonly activeNames: readonly string[];
  load(categories?: ToolCategoryName[], toolNames?: string[]): { added: string[] };
  isActive(name: string): boolean;
  resetForNewTask(): void;
  tickIdle(): void;                      // called from onTurnStart
  snapshot(): ActiveToolSelection;
}
```

### `registry.ts`

```ts
export class ToolRegistry {
  constructor(defs: ToolDef[]);           // wraps M3_TOOL_DEFINITIONS (no mutation)
  readonly categories: CategoryEntry[];    // built from CATEGORY_CATALOG + defs index
  byName(name: string): ToolDef | undefined;
  categoryTools(cat: ToolCategoryName): string[];
  /** Compact catalog: "filesystem: [extract_archive, write_file, ...]" per line. */
  catalogText(): string;
  /** Full defs for a set of names, in registry (stable) order. */
  defsFor(names: Iterable<string>): ToolDef[];
}
```

`ToolRegistry` is constructed once by the host from `M3_TOOL_DEFINITIONS` (plus MCP defs from `tool-builder`). It never rewrites tool internals.

### `session.ts`

```ts
export class DynamicToolSessionImpl implements DynamicToolSession {
  constructor(registry: ToolRegistry, opts?: DynamicToolSessionOptions);
  load(categories?, toolNames?): { added: string[] };
  isActive(name: string): boolean;
  resetForNewTask(): void;
  tickIdle(): void;
  snapshot(): ActiveToolSelection;
}
```

Invariants enforced:
- `activeNames` only grows within a task.
- `load()` dedupes, validates names against the registry, and respects `maxActiveTools` (excess names reported as `skipped` rather than silently dropped).
- `resetForNewTask()` clears `activeNames` to `['read_file','list_files','load_tools']`.

### `prewarm.ts`

```ts
export interface PrewarmRule { categories: ToolCategoryName[]; patterns: RegExp[]; }
export const PREWARM_RULES: PrewarmRule[] = [ /* keyword/regex table */ ];
export function preWarmTools(prompt: string, rules?: PrewarmRule[]): ToolCategoryName[];
```

Deterministic, zero-token, runs before Step 1. Example rules: `/\b(commit|branch|pull request|merge|rebase)\b/i → ['terminal','filesystem']`, `/\b(browser|page|url|click|navigate)\b/i → ['web']`, etc. Returns `['core']` baseline always.

### `load-tools.ts`

```ts
export const LOAD_TOOLS_DEF: ToolDef = {
  type: "function",
  function: {
    name: "load_tools",
    description: "Unlock full schemas for categories or tool names for subsequent steps. Append-only.",
    parameters: {
      type: "object",
      properties: {
        categories: { type: "array", items: { type: "string", enum: [/* ToolCategoryName */] } },
        toolNames:  { type: "array", items: { type: "string" } },
      },
      additionalProperties: false,
    },
  },
};

export function createLoadToolsHandler(session: DynamicToolSession) {
  return (args: { categories?: string[]; toolNames?: string[] }) => {
    const { added } = session.load(args.categories as any, args.toolNames);
    return { loaded: added, activeCount: session.activeNames.length };
  };
}
```

The handler returns a compact result so the model knows what became available; schemas appear on the *next* step (append-only, cache-safe).

### `adapter.ts` (prepareStep equivalent)

```ts
export interface PrepareStepInput {
  turn: number;
  userPrompt: string;
  session: DynamicToolSession;
  registry: ToolRegistry;
  prewarm?: boolean;          // default true on turn 0
}
export function prepareStep(input: PrepareStepInput): ActiveToolSelection {
  if (input.turn === 0 && input.prewarm !== false) {
    const cats = preWarmTools(input.userPrompt);
    input.session.load(cats);
  }
  input.session.tickIdle();
  return input.session.snapshot();   // defs + catalogText + activeNames
}
```

Host wiring (in its model call):

```ts
const sel = prepareStep({ turn, userPrompt, session, registry });
const tools = sel.defs;            // only 5-10 schemas
// systemPrompt += "\n" + sel.catalogText;
```

Dispatch guard: the host's `dispatchCall` checks `session.isActive(name)`; if a model calls a non-active tool, return a tool_result error: `"tool not loaded — call load_tools({categories:['...']}) first"` (no silent failure, no crash).

### Error-driven help (lazy docs)
Keep a `TOOL_DOCS: Record<string, string>` (full usage + example) loaded lazily. On Zod/schema validation failure in dispatch, return the detailed doc inside the tool_result error so the model self-corrects next step. This keeps default schemas crisp (<15 words) without losing recoverability.

## 4. Prompt-Prefix Caching & Token Budget Math

### Caching rule
- Order is fixed and append-only: `system prompt` → `catalogText` (stable) → `active defs` in registry order (only appended, never removed/reordered).
- `catalogText` is byte-stable across a task (category list doesn't change), so it is a perfect cache prefix even when the active set grows.
- Growing the active set appends defs at the end; providers that cache by prefix keep the earlier KV and only compute the delta.
- Never swap/remove mid-task; reset only on new task or idle decay.

### Token estimates (chars/4 heuristic; measured from built defs)

| Step | Active tools | Def tokens | + catalog | Total | vs. all-49 (6,650) |
|---|---|---|---|---|---|
| Step 1, simple file Q (pre-warmed `core`+`filesystem`) | 12 | 126 + 1,727 = 1,853 | +200 | ~2,053 | **-69%** |
| Step 1, terminal task (core+terminal) | 5 | 126 + 182 = 308 | +200 | ~508 | **-92%** |
| Step 1, web task (core+web) | 22 | 126 + 2,496 = 2,622 | +200 | ~2,822 | **-58%** |
| Worst case (all categories loaded) | 49 | 6,650 | +200 | ~6,850 | +3% (one-time; subsequent steps reuse cache) |
| Typical 2-step task (core then +1 category) | 5-22 | 308-2,622 | +200 | 508-2,822 | 58-92% |

Assumptions: catalog ≈ 200 tokens for 9 categories × 1 line; `load_tools` meta def ≈ 120 tokens included in core; chars/4 is a conservative (slightly high) estimate for JSON. Real BPE tokenizers usually land 10-15% lower.

## 5. Implementation Checklist

1. **Scaffold** (no behavior change yet):
   - Create `src/lib/dynamic-tools/*` with types, `ToolRegistry`, `DynamicToolSession`, `preWarmTools`, `LOAD_TOOLS_DEF`, `prepareStep`.
   - Add `CATEGORY_CATALOG` mapping all 49 tools to categories (table in §1).
   - Export from `src/lib/dynamic-tools/index.ts`; add `./lib/dynamic-tools` to package exports if desired.
   - Run `tsc -p tsconfig.json --noEmit` → must stay green.
2. **Wire into one lane** (feature-flagged, default off):
   - `DYNAMIC_TOOLS=1` env flag via `src/lib/reliability/flags.ts` pattern.
   - In the lane's model call, replace `M3_TOOL_DEFINITIONS` with `prepareStep(...).defs`; append `catalogText` to system prompt.
   - Add `load_tools` to the registry and dispatch it via `createLoadToolsHandler(session)`.
   - Add dispatch guard for non-active tools.
   - Run existing tests + a new `tests/dynamic-tools.test.mjs` covering append-only, pre-warm, decay, and dispatch guard.
3. **Promote & measure**:
   - Flip default on after a week of shadow logging (log `activeCount` per step vs. 49 baseline).
   - Verify prompt-prefix cache hit rate in provider dashboards.
   - Run full `npm run ci` (typecheck + build + tests) green.

### Verification commands
- `npm run typecheck` (`tsc -p tsconfig.json --noEmit`)
- `npm run build`
- `node scripts/verify-exports.mjs`
- `node --test --test-concurrency=1 tests/*.test.mjs`

## 6. Non-goals / Scope Lock
- No changes to the 49 existing tool implementations or their signatures.
- No UI streaming, React hooks, approval popups, or subagent changes.
- MCP per-server tools keep their existing `tool-builder` + `routeTools` path; this layer only wraps built-ins and reuses MCP discovery meta tools.
- No removal of `LEAN_TOOL_NAMES` (still the fallback for tight-TPM providers until dynamic loading is proven).
