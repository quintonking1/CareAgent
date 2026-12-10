import { beforeEach, expect, it } from "vitest";
import { createDb, schema, type Db } from "@/db";
import { seedDemo } from "@/db/seed";
import { runAgent } from "@/agent/careagent";
import type { LLM } from "@/agent/llm";
import { DemoResetError, resetWhenIdle, trackRun } from "@/lib/demo-reset";
import { getThread } from "@/lib/thread";

let db: Db;
let profileId: number;
let mayaId: number;

beforeEach(() => {
  db = createDb(":memory:");
  ({ profileId, mayaId } = seedDemo(db));
});

it("a reset during an answer stops the agent before it writes, so the reseed can't hit a foreign key", async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const llm: LLM = { turn: async () => { await gate; return { content: "He slept well.", toolCalls: [] }; } };

  const run = trackRun(() => runAgent({ db, careProfileId: profileId, input: { kind: "message", userId: mayaId, text: "How did he sleep?" }, llm }));
  const reset = resetWhenIdle(() => seedDemo(db));
  release(); // the model answers while the reset is waiting

  await expect(run).rejects.toBeInstanceOf(DemoResetError);
  await reset;
  const fresh = db.select().from(schema.careProfiles).get()!;
  expect(fresh.id).not.toBe(profileId);
  expect(getThread(db, fresh.id)).toEqual([]);
});

it("a run that starts during a reset waits and uses the new IDs", async () => {
  const reset = resetWhenIdle(() => seedDemo(db));
  const llm: LLM = { turn: async () => ({ content: "Hi.", toolCalls: [] }) };
  const run = trackRun(async () => {
    const p = db.select().from(schema.careProfiles).get()!;
    const u = db.select().from(schema.users).get()!;
    return runAgent({ db, careProfileId: p.id, input: { kind: "message", userId: u.id, text: "hi" }, llm });
  });
  await reset;
  const { reply } = await run;
  expect(reply.content).toBe("Hi.");
});
