import test from "node:test";
import assert from "node:assert/strict";
import {
  ToolRegistry,
  DynamicToolSessionImpl,
  prepareStep,
  M3_TOOL_DEFINITIONS,
  LOAD_TOOLS_DEF,
} from "../dist/esm/tools.js";

test("integration: step1 only core+prewarmed+load_tools; step2 appends; new turn resets", () => {
  const reg = new ToolRegistry(M3_TOOL_DEFINITIONS.concat([LOAD_TOOLS_DEF]));
  const session = new DynamicToolSessionImpl(reg, { idleDecayTurns: 10 });

  // Step 1
  const s1 = prepareStep({ turn: 0, userPrompt: "edit the README file", session, registry: reg });
  assert.ok(s1.activeNames.includes("load_tools"));
  assert.ok(s1.activeNames.includes("edit_file"));
  assert.ok(!s1.activeNames.includes("browser_navigate"));
  assert.ok(s1.catalogText.includes("filesystem"));
  assert.ok(s1.defs.length < M3_TOOL_DEFINITIONS.length);

  // Mock LLM calls load_tools({ categories: ["web"] })
  session.load(["web"]);

  // Step 2
  const s2 = prepareStep({ turn: 1, userPrompt: "edit the README file", session, registry: reg, prewarm: false });
  assert.ok(s2.activeNames.includes("edit_file"));
  assert.ok(s2.activeNames.includes("browser_navigate"));
  // append-only: count grew
  assert.ok(s2.activeNames.length > s1.activeNames.length);

  // New user turn resets
  session.resetForNewTask();
  const s3 = prepareStep({ turn: 0, userPrompt: "hello", session, registry: reg });
  assert.equal(s3.activeNames.length, 3);
  assert.ok(!s3.activeNames.includes("edit_file"));
});
