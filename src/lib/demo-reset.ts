// Keeps "Reset demo data" from racing agent runs. A reset deletes every row and reseeds with new IDs
// (AUTOINCREMENT never reuses them), so a run that started before it would later write messages for a
// care profile and users that no longer exist: "FOREIGN KEY constraint failed".
//
// So a reset asks running agents to stop at their next checkpoint, waits for them, then reseeds, and
// new runs wait until it's done. State lives on globalThis so dev hot reloads share it.

const g = globalThis as unknown as { __demoRuns?: Set<Promise<unknown>>; __demoReset?: Promise<void> | null };
const runs = (g.__demoRuns ??= new Set());

export class DemoResetError extends Error {
  constructor() {
    super("The demo data was reset while CareAgent was answering. Ask again.");
  }
}

// True while a reset is waiting or reseeding: the agent stops instead of writing.
export const resetPending = () => Boolean(g.__demoReset);

// Wraps one agent run so a reset can wait for it. Waits for a reset in progress before starting.
export async function trackRun<T>(start: () => Promise<T>): Promise<T> {
  while (g.__demoReset) await g.__demoReset;
  const run = start();
  runs.add(run);
  try {
    return await run;
  } finally {
    runs.delete(run);
  }
}

// Runs `reseed` once no agent run is in flight. Runs stop at their next checkpoint, usually within one
// model turn; after 30 s the reset goes ahead anyway.
export async function resetWhenIdle(reseed: () => void) {
  while (g.__demoReset) await g.__demoReset;
  let done!: () => void;
  g.__demoReset = new Promise<void>((r) => (done = r));
  try {
    const idle = Promise.allSettled([...runs]);
    await Promise.race([idle, new Promise((r) => setTimeout(r, 30_000))]);
    reseed();
  } finally {
    g.__demoReset = null;
    done();
  }
}
