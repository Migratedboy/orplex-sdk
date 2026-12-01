import test from "node:test";
import assert from "node:assert/strict";
import { runTurnLoop, createLoopStreaks } from "../dist/esm/agent.js";

test("runTurnLoop dynamic tools: load_tools unlocks and next turn sees it", async () => {
  const streaks = createLoopStreaks();
  let turn = 0;
  const exit = await runTurnLoop({
    maxTurns: 5,
    userPrompt: "edit file",
    dynamicTools: true,
    loopStreaks: streaks,
    parseXmlToolCalls: () => [],
    callModel: async (t, ctx) => {
      turn = t;
      if (t === 0) {
        // call load_tools
        return { content: "", toolCalls: [{ name: "load_tools", arguments: { categories: ["filesystem"] } }] };
      }
      // next turn: ensure filesystem tool was unlocked (selection available)
      assert.ok(ctx.dynamicSelection.activeNames.includes("edit_file"));
      return { content: "done", toolCalls: [] };
    },
    dispatchCall: async (call) => ({ resultXml: `<tool_result name="${call.name}">ok</tool_result>\n`, dedupRead: false }),
    throwAbort: () => new Error("abort"),
  });
  assert.equal(exit.ended, "no-calls");
});

test("runTurnLoop dynamicTools:false fallback", async () => {
  const streaks = createLoopStreaks();
  const exit = await runTurnLoop({
    maxTurns: 2,
    dynamicTools: false,
    loopStreaks: streaks,
    parseXmlToolCalls: () => [],
    callModel: async () => ({ content: "done", toolCalls: [] }),
    dispatchCall: async (call) => ({ resultXml: "ok", dedupRead: false }),
    throwAbort: () => new Error("abort"),
  });
  assert.equal(exit.ended, "no-calls");
  assert.equal(exit.dynamicSelection, undefined);
});
