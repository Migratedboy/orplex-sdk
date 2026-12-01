import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, reduceEvent, setStreaming } from "../dist/esm/react.js";

test("react reducer handles text/approval/file/error/done", () => {
  let s = createInitialState();
  s = reduceEvent(s, { type: "text", text: "hi" });
  assert.equal(s.messages[0].content, "hi");
  s = reduceEvent(s, { type: "approval", approval: { id: "1", toolName: "write_file" } });
  assert.equal(s.pendingApprovals.length, 1);
  s = reduceEvent(s, { type: "file", file: { path: "a.txt", diff: "+x" } });
  assert.equal(s.fileChanges.length, 1);
  s = reduceEvent(s, { type: "error", error: "boom" });
  assert.equal(s.status.error, "boom");
  s = setStreaming(s, true);
  assert.equal(s.status.isStreaming, true);
  s = reduceEvent(s, { type: "done" });
  assert.equal(s.status.isStreaming, false);
});
