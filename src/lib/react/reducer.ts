import type { AgentMessage, AgentStatus, ChainGroup, FileChange, OrplexStreamEvent, PendingApproval } from "./types";

export interface AgentState {
  messages: AgentMessage[];
  chainGroups: ChainGroup[];
  pendingApprovals: PendingApproval[];
  fileChanges: FileChange[];
  status: AgentStatus;
}

export function createInitialState(initialMessages: AgentMessage[] = []): AgentState {
  return {
    messages: initialMessages,
    chainGroups: [],
    pendingApprovals: [],
    fileChanges: [],
    status: { isStreaming: false },
  };
}

export function reduceEvent(state: AgentState, event: OrplexStreamEvent): AgentState {
  switch (event.type) {
    case "text": {
      const messages = [...state.messages];
      const last = messages[messages.length - 1];
      if (last && last.role === "assistant") {
        messages[messages.length - 1] = { ...last, content: last.content + (event.text ?? "") };
      } else {
        messages.push({ id: `a-${messages.length}`, role: "assistant", content: event.text ?? "" });
      }
      return { ...state, messages };
    }
    case "status":
      return { ...state, status: { ...state.status, currentActivity: event.status } };
    case "approval": {
      if (!event.approval) return state;
      return { ...state, pendingApprovals: [...state.pendingApprovals, event.approval] };
    }
    case "file": {
      if (!event.file) return state;
      const existing = state.fileChanges.filter((f) => f.path !== event.file!.path);
      return { ...state, fileChanges: [...existing, event.file] };
    }
    case "error":
      return { ...state, status: { ...state.status, error: event.error } };
    case "done":
      return { ...state, status: { ...state.status, isStreaming: false } };
    default:
      return state;
  }
}

export function setStreaming(state: AgentState, isStreaming: boolean): AgentState {
  return { ...state, status: { ...state.status, isStreaming } };
}
