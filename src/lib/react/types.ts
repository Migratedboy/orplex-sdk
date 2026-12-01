import type { ReactNode } from "react";

export interface AgentMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
}

export interface OrplexStreamEvent {
  type: "text" | "tool" | "status" | "approval" | "file" | "error" | "done";
  text?: string;
  tool?: string;
  status?: string;
  approval?: { id: string; toolName: string; risk?: string; args?: unknown; summary?: string };
  file?: { path: string; diff?: string };
  error?: string;
}

export interface OrplexTransport {
  sendMessage(input: { prompt: string; messages: AgentMessage[]; signal?: AbortSignal }): AsyncIterable<OrplexStreamEvent> | Promise<void>;
  resolveApproval?(approvalId: string, decision: "allow" | "deny" | "always"): Promise<void>;
  onEvent?(handler: (event: OrplexStreamEvent) => void): () => void;
}

export interface ChainGroup {
  id: string;
  rows: unknown[];
}

export interface PendingApproval {
  id: string;
  toolName: string;
  risk?: string;
  args?: unknown;
  summary?: string;
}

export interface FileChange {
  path: string;
  diff?: string;
}

export interface AgentStatus {
  isStreaming: boolean;
  currentActivity?: string;
  error?: string;
}

export interface UseOrplexAgentOptions {
  transport: OrplexTransport;
  initialMessages?: AgentMessage[];
}

export interface UseOrplexAgentResult {
  messages: AgentMessage[];
  chainGroups: ChainGroup[];
  pendingApprovals: PendingApproval[];
  fileChanges: FileChange[];
  status: AgentStatus;
  send: (prompt: string) => Promise<void>;
  stop: () => void;
  approve: (id: string, mode?: "once" | "always") => Promise<void>;
  reject: (id: string) => Promise<void>;
  reset: () => void;
}

// ReactNode re-export convenience (unused but keeps react dep typed)
export type { ReactNode };
