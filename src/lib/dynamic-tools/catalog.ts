import type { CategoryEntry, ToolCategoryName } from "./types";

export const CATEGORY_CATALOG: Record<ToolCategoryName, CategoryEntry> = {
  core: {
    name: "core",
    summary: "Universal low-token tools: read/list files plus load_tools discovery.",
    tools: ["read_file", "list_files", "load_tools"],
  },
  filesystem: {
    name: "filesystem",
    summary: "Read, search, write, edit, and undo workspace files and archives.",
    tools: ["extract_archive", "write_file", "create_file", "write_file_chunk", "edit_file", "batch_edit", "apply_edit_ops", "search_code", "code_search", "undo_last_change"],
  },
  terminal: {
    name: "terminal",
    summary: "Run shell commands and sandboxed code execution.",
    tools: ["run_command", "run_in_sandbox"],
  },
  web: {
    name: "web",
    summary: "Web search, browser automation, screenshots, and app verification.",
    tools: ["web_search", "take_screenshot", "preview_browser", "verify_app", "browser_navigate", "browser_read", "browser_click", "browser_type", "browser_press", "browser_scroll", "browser_console", "browser_screenshot", "browser_find", "browser_wait_for", "browser_hover", "browser_select", "browser_tabs", "browser_network", "browser_evaluate"],
  },
  memory: {
    name: "memory",
    summary: "Persistent app memory: list, read, write, patch, append, delete.",
    tools: ["memory_list", "memory_read", "memory_write", "memory_str_replace", "memory_append", "memory_delete"],
  },
  skills: {
    name: "skills",
    summary: "Create and invoke reusable skills.",
    tools: ["skill_create", "use_skill"],
  },
  session: {
    name: "session",
    summary: "Playbooks, session search, todos, scratchpad, and clarification prompts.",
    tools: ["playbook_search", "session_search", "todo_list", "scratchpad_update", "ask_question", "ask_clarification"],
  },
  agents: {
    name: "agents",
    summary: "Spawn a sub-agent for delegated research or work.",
    tools: ["spawn_subagent"],
  },
  mcp: {
    name: "mcp",
    summary: "Call connected MCP tools and discover their schemas.",
    tools: ["mcp_call", "mcp_search_tools", "mcp_describe_tool"],
  },
};

export const ALL_CATEGORIES: ToolCategoryName[] = Object.keys(CATEGORY_CATALOG) as ToolCategoryName[];

export function catalogText(categories: ToolCategoryName[] = ALL_CATEGORIES): string {
  return categories
    .map((c) => `${c}: [${CATEGORY_CATALOG[c].tools.join(", ")}]`)
    .join("\n");
}
