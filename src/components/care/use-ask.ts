"use client";

import { useCallback, useRef, useState } from "react";
import type { PendingAction, StreamEvent } from "@/lib/blocks";
import { cannedAnswer } from "@/lib/canned";
import type { Step } from "@/store/types";

export interface AskTurn {
  id: number;
  question: string;
  answer: string;
  steps: Step[];
  actions: PendingAction[]; // proposals from write tools, shown as approval buttons
  pending: boolean;
  offline?: boolean;
}

// What the sheet tells the agent about where the question was asked.
export interface AskContext { screen: string; task?: string; subject?: string; step?: string; details?: string }

export const contextLine = (c: AskContext) =>
  [`Screen: ${c.screen}.`, c.task && `Task: ${c.task}.`, c.subject && `About: ${c.subject}.`, c.step && `Current step: ${c.step}.`, c.details]
    .filter(Boolean).join(" ");

// Sends a question to the agent with the sheet's context, streaming its tool steps, its answer and any
// pending actions. Falls back to a canned answer when the agent is offline or the request fails.
export function useAsk(context: AskContext) {
  const [turns, setTurns] = useState<AskTurn[]>([]);
  const nextId = useRef(1);
  const busy = turns.some((t) => t.pending);
  const line = contextLine(context);

  const update = (id: number, f: (t: AskTurn) => AskTurn) => setTurns((ts) => ts.map((t) => (t.id === id ? f(t) : t)));

  const ask = useCallback(async (question: string) => {
    const id = nextId.current++;
    setTurns((ts) => [...ts, { id, question, answer: "", steps: [{ label: "Looking at Dad's data", state: "work" }], actions: [], pending: true }]);
    const fallback = () => update(id, (t) => ({ ...t, answer: cannedAnswer(question), steps: [], pending: false, offline: true }));
    try {
      const res = await fetch("/api/care/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: question, context: line }) });
      if (!res.ok || !res.body) return fallback();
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
            return fallback();
          }
        }
      }
      if (!finished) fallback();
    } catch {
      fallback();
    }
  }, [line]);

  return { turns, ask, busy };
}
