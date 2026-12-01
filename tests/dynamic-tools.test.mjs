import test from "node:test";
import assert from "node:assert/strict";
import {
  ToolRegistry,
  DynamicToolSessionImpl,
  preWarmTools,
  LOAD_TOOLS_DEF,
  createLoadToolsHandler,
  prepareStep,
  M3_TOOL_DEFINITIONS,
} from "../dist/esm/tools.js";

test("append-only: load adds tools and never removes", () => {
  const reg = new ToolRegistry([M3_TOOL_DEFINITIONS[0], LOAD_TOOLS_DEF]);
  // register a few real tools by name via M3 list
  const reg2 = new ToolRegistry(M3_TOOL_DEFINITIONS.concat([LOAD_TOOLS_DEF]));
  const session = new DynamicToolSessionImpl(reg2, { idleDecayTurns: 10 });
  const before = [...session.activeNames];
  const { added } = session.load(["filesystem"]);
  assert.ok(added.includes("write_file"));
  // still contains core
  for (const n of before) assert.ok(session.activeNames.includes(n));
  // reload same category adds nothing
  const second = session.load(["filesystem"]);
  assert.deepEqual(second.added, []);
});

test("preWarmTools maps keywords to categories", () => {
  const cats = preWarmTools("please run git commit and edit README");
  assert.ok(cats.includes("core"));
  assert.ok(cats.includes("filesystem") || cats.includes("terminal"));
});

test("idle decay resets to core after N turns without load", () => {
  const reg = new ToolRegistry(M3_TOOL_DEFINITIONS.concat([LOAD_TOOLS_DEF]));
  const session = new DynamicToolSessionImpl(reg, { idleDecayTurns: 2 });
  session.load(["web"]);
  assert.ok(session.activeNames.includes("browser_navigate"));
  session.tickIdle(); // 1
  session.tickIdle(); // 2 -> decay
  assert.equal(session.activeNames.length, 3);
  assert.ok(!session.activeNames.includes("browser_navigate"));
});

test("load_tools handler reports loaded + activeCount", () => {
  const reg = new ToolRegistry(M3_TOOL_DEFINITIONS.concat([LOAD_TOOLS_DEF]));
  const session = new DynamicToolSessionImpl(reg, { idleDecayTurns: 10 });
  const handler = createLoadToolsHandler(session);
  const res = handler({ categories: ["terminal"] });
  assert.ok(res.loaded.includes("run_command"));
  assert.equal(typeof res.activeCount, "number");
});

test("prepareStep prewarms on turn 0 and emits defs", () => {
  const reg = new ToolRegistry(M3_TOOL_DEFINITIONS.concat([LOAD_TOOLS_DEF]));
  const session = new DynamicToolSessionImpl(reg, { idleDecayTurns: 10 });
  const sel = prepareStep({ turn: 0, userPrompt: "read a file", session, registry: reg });
  assert.ok(Array.isArray(sel.defs));
  assert.ok(sel.defs.length >= 3);
  assert.ok(typeof sel.catalogText === "string");
});

test("dispatch guard concept: inactive tool is not active", () => {
  const reg = new ToolRegistry(M3_TOOL_DEFINITIONS.concat([LOAD_TOOLS_DEF]));
  const session = new DynamicToolSessionImpl(reg, { idleDecayTurns: 10 });
  assert.equal(session.isActive("browser_navigate"), false);
  session.load(["web"]);
  assert.equal(session.isActive("browser_navigate"), true);
});
