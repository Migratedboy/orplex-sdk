import type { DynamicToolSession } from "./types";
import type { ToolDef } from "./types";

export const LOAD_TOOLS_DEF: ToolDef = {
  type: "function",
  function: {
    name: "load_tools",
    description: "Unlock full schemas for categories or tool names for subsequent steps. Append-only.",
    parameters: {
      type: "object",
      properties: {
        categories: {
          type: "array",
          items: {
            type: "string",
            enum: ["core", "filesystem", "terminal", "web", "memory", "skills", "session", "agents", "mcp"],
          },
        },
        toolNames: { type: "array", items: { type: "string" } },
      },
      additionalProperties: false,
    },
  },
};

export function createLoadToolsHandler(session: DynamicToolSession) {
  return (args: { categories?: string[]; toolNames?: string[] }) => {
    const { added, skipped } = session.load(
      (args?.categories as any) ?? [],
      args?.toolNames ?? [],
    );
    return { loaded: added, skipped, activeCount: session.activeNames.length };
  };
}
