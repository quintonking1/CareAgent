"use client";

import { useCallback, useRef, useState } from "react";
import type { PendingAction, StreamEvent } from "@/lib/blocks";
import type { Step } from "@/store/types";

export interface AskTurn {
  id: number;
  question: string;
  answer: string;
  steps: Step[];
  actions: PendingAction[]; // proposals from write tools, shown as approval buttons
  pending: boolean;
  error?: string; // why the agent couldn't answer; the thread shows it with Try again
}

// What the sheet tells the agent about where the question was asked.
export interface AskContext { screen: string; task?: string; subject?: string; step?: string; details?: string }

export const contextLine = (c: AskContext) =>
  [`Screen: ${c.screen}.`, c.task && `Task: ${c.task}.`, c.subject && `About: ${c.subject}.`, c.step && `Current step: ${c.step}.`, c.details]
    .filter(Boolean).join(" ");

// Sends a question to the agent with the sheet's context, streaming its tool steps, its answer and any
// pending actions. If the agent can't answer, the turn shows the real reason and can be retried.
export function useAsk(context: AskContext) {
  const [turns, setTurns] = useState<AskTurn[]>([]);
  const nextId = useRef(1);
  const busy = turns.some((t) => t.pending);
  const line = contextLine(context);

  const update = (id: number, f: (t: AskTurn) => AskTurn) => setTurns((ts) => ts.map((t) => (t.id === id ? f(t) : t)));

  const ask = useCallback(async (question: string) => {
    const id = nextId.current++;
    // Neutral until the agent actually reads his data: each tool it calls replaces this with its own step
    // ("Reading his Apple Watch data"), so general questions never claim to be checking Dad's data.
    setTurns((ts) => [...ts, { id, question, answer: "", steps: [{ label: "Thinking", state: "work" }], actions: [], pending: true }]);
    const fail = (why: string) => update(id, (t) => ({ ...t, steps: [], pending: false, error: why }));
    try {
      const res = await fetch("/api/care/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: question, context: line }) });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => null) as { error?: string } | null;
        return fail(body?.error ?? `The server answered ${res.status}.`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let live = "";
      let finished = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const l of lines) {
          if (!l.trim()) continue;
          const e = JSON.parse(l) as StreamEvent;
          if (e.type === "step") {
            update(id, (t) => ({ ...t, steps: [...t.steps.filter((s) => s.state === "done"), { label: e.step.label, state: "done" }, { label: "Writing an answer", state: "work" }] }));
          } else if (e.type === "action") {
            update(id, (t) => ({ ...t, actions: [...t.actions, e.action] }));
          } else if (e.type === "delta") {
            live += e.text;
            update(id, (t) => ({ ...t, answer: live }));
          } else if (e.type === "reset") {
            live = "";
          } else if (e.type === "done") {
            finished = true;
            update(id, (t) => ({ ...t, answer: e.message.content, steps: t.steps.filter((s) => s.state === "done"), pending: false }));
          } else if (e.type === "error" && !finished) {
            return fail(e.text);
          }
        }
      }
      if (!finished) fail("The answer stopped before it finished.");
    } catch (err) {
      fail(err instanceof Error ? err.message : "Couldn't reach CareAgent.");
    }
  }, [line]);

  const retry = useCallback((t: AskTurn) => {
    setTurns((ts) => ts.filter((x) => x.id !== t.id));
    return ask(t.question);
  }, [ask]);

  return { turns, ask, retry, busy };
}
