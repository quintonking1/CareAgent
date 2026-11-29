import { beforeEach, describe, expect, it } from "vitest";
import { createDb, schema, type Db } from "@/db";
import { seedHomeDemo } from "@/db/seed";
import { ASK_TOOLS, runAgent } from "@/agent/careagent";
import { getServices, resetServices } from "@/services";
import type { StreamEvent } from "@/lib/blocks";
import { call, say, ScriptedLLM, use } from "./scripted-llm";

let db: Db;
let profileId: number;
let luciaId: number;

beforeEach(() => {
  db = createDb(":memory:");
  ({ profileId, mayaId: luciaId } = seedHomeDemo(db));
  resetServices();
});

const ask = (llm: ScriptedLLM, events: StreamEvent[]) =>
  runAgent({ db, careProfileId: profileId, input: { kind: "message", userId: luciaId, text: "Go ahead" }, llm, onEvent: (e) => events.push(e), surface: { kind: "ask", context: "Booking sheet" } });

const range = { from: "2026-11-30", to: "2026-12-29" };

describe("write tools return pending actions instead of executing", () => {
  it("book_appointment proposes a Book button and books nothing", async () => {
    const before = await getServices().zocdoc.searchAvailability("zd_cardio_001", range);
    const events: StreamEvent[] = [];
    const llm = new ScriptedLLM([
      use(call("book_appointment", { provider_id: "zd_cardio_001", slot_id: before[0].id })),
      (messages) => {
        const result = JSON.parse(String(messages.at(-1)!.content));
        expect(result.status).toBe("pending_approval");
        return say("Tap Book Thu 10 AM to confirm.");
      },
    ]);
    await ask(llm, events);
    const actions = events.filter((e) => e.type === "action").map((e) => (e as Extract<StreamEvent, { type: "action" }>).action);
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({ kind: "book_appointment", label: "Book Thu 10 AM", note: "Tapping Book is your approval. Nothing is booked until you do." });
    // The slot is still open: nothing was booked.
    expect((await getServices().zocdoc.searchAvailability("zd_cardio_001", range)).map((s) => s.id)).toContain(before[0].id);
  });

  it("submit_refill, share_brief and draft_note only propose", async () => {
    const events: StreamEvent[] = [];
    const llm = new ScriptedLLM([
      use(
        call("submit_refill", { rx_number: "4471", method: "delivery", supply_days: 30 }),
        call("share_brief", { how: "pdf" }),
        call("draft_note", { to: "Dr. Patel's office", text: "Dad fell today and says he's okay." }),
      ),
      say("Those buttons are ready when you are."),
    ]);
    const { reply } = await ask(llm, events);
    const kinds = events.filter((e) => e.type === "action").map((e) => (e as Extract<StreamEvent, { type: "action" }>).action);
    expect(kinds.map((a) => [a.kind, a.label])).toEqual([["submit_refill", "Approve refill"], ["share_brief", "Save PDF"], ["draft_note", "Send note"]]);
    expect(kinds.every((a) => a.note.startsWith("Tapping"))).toBe(true);
    expect(reply.trace!.steps.every((s) => s.ok)).toBe(true);
  });

  it("gives the ask surface the service tools, and still refuses legacy action tools", async () => {
    for (const t of ["get_vitals", "search_availability", "lookup_rx", "search_pharmacies", "read_label", "book_appointment", "submit_refill", "share_brief", "draft_note"]) expect(ASK_TOOLS.has(t)).toBe(true);
    const llm = new ScriptedLLM([use(call("request_approval", { action: "book_appointment" })), say("Tap Book.")]);
    const { reply } = await ask(llm, []);
    expect(reply.trace!.steps[0]).toMatchObject({ tool: "request_approval", ok: false });
    expect(db.select().from(schema.approvals).all()).toHaveLength(0);
  });

  it("read tools run on their own", async () => {
    const llm = new ScriptedLLM([
      use(call("get_vitals"), call("lookup_rx", { rx_number: "4471" })),
      (messages) => {
        const results = messages.filter((m) => m.role === "tool").map((m) => JSON.parse(String(m.content)));
        expect(results[0].restingHr.today).toBe(72);
        expect(results[1].refillsLeft).toBe(2);
        return say("He has 2 refills left.");
      },
    ]);
    const events: StreamEvent[] = [];
    await ask(llm, events);
    expect(events.some((e) => e.type === "action")).toBe(false);
  });
});
