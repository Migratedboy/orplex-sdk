import { useCallback, useRef, useState } from "react";
import type { UseOrplexAgentOptions, UseOrplexAgentResult } from "./types";
import { createInitialState, reduceEvent, setStreaming } from "./reducer";
import { approveRequest, rejectRequest, approveRequestAlways } from "../../tools";

export function useOrplexAgent(options: UseOrplexAgentOptions): UseOrplexAgentResult {
  const [state, setState] = useState(() => createInitialState(options.initialMessages));
  const abortRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const reset = useCallback(() => {
    setState(createInitialState(options.initialMessages));
  }, [options.initialMessages]);

  const send = useCallback(async (prompt: string) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setState((s) => {
      const next = { ...s, messages: [...s.messages, { id: `u-${s.messages.length}`, role: "user" as const, content: prompt }] };
      return setStreaming(next, true);
    });

    try {
      const result = options.transport.sendMessage({ prompt, messages: state.messages, signal: controller.signal });
      if (result && typeof (result as any)[Symbol.asyncIterator] === "function") {
        for await (const event of result as AsyncIterable<any>) {
          if (controller.signal.aborted) break;
          setState((s) => reduceEvent(s, event));
        }
      } else if (options.transport.onEvent) {
        const unsub = options.transport.onEvent((event) => setState((s) => reduceEvent(s, event)));
        // sendMessage resolves when done
        await result;
        unsub();
      } else {
        await result;
      }
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        setState((s) => reduceEvent(s, { type: "error", error: String(err?.message ?? err) }));
      }
    } finally {
      setState((s) => setStreaming(s, false));
      abortRef.current = null;
    }
  }, [options.transport, state.messages]);

  const approve = useCallback(async (id: string, mode: "once" | "always" = "once") => {
    if (options.transport.resolveApproval) {
      await options.transport.resolveApproval(id, mode === "always" ? "always" : "allow");
    } else {
      if (mode === "always") approveRequestAlways(id); else approveRequest(id);
    }
    setState((s) => ({ ...s, pendingApprovals: s.pendingApprovals.filter((a) => a.id !== id) }));
  }, [options.transport]);

  const reject = useCallback(async (id: string) => {
    if (options.transport.resolveApproval) {
      await options.transport.resolveApproval(id, "deny");
    } else {
      rejectRequest(id);
    }
    setState((s) => ({ ...s, pendingApprovals: s.pendingApprovals.filter((a) => a.id !== id) }));
  }, [options.transport]);

  return {
    messages: state.messages,
    chainGroups: state.chainGroups,
    pendingApprovals: state.pendingApprovals,
    fileChanges: state.fileChanges,
    status: state.status,
    send,
    stop,
    approve,
    reject,
    reset,
  };
}
