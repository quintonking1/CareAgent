import { getServices } from "@/services";
import type { LabelReading } from "@/services/types";
import { lastLabelImage } from "@/services/last-image";
import type { PendingAction } from "@/lib/blocks";
import { ToolError } from "@/lib/errors";
import { shortSlot } from "@/lib/format";
import type { Tool, ToolCtx } from "./tools";

// Tools backed by the services layer (src/services). Read tools run on their own. Write tools never
// execute: they add a pending action that the app shows as an approval button, and only a tap runs it.

const obj = (properties: Record<string, unknown> = {}, required: string[] = []) => ({
  type: "object", properties, required, additionalProperties: false,
});

let seq = 0;
function propose(ctx: ToolCtx, a: Omit<PendingAction, "id">) {
  const action: PendingAction = { id: `act_${Date.now().toString(36)}_${seq++}`, ...a };
  ctx.actions.push(action);
  return {
    status: "pending_approval",
    action_id: action.id,
    shown_to_user: `${action.label} button, with the note "${action.note}"`,
    instruction: "Nothing has happened yet. Tell them what the button does in one sentence. Never say it is done.",
  };
}

const wrap = async <T>(fn: () => Promise<T>) => {
  try {
    return await fn();
  } catch (e) {
    throw new ToolError(e instanceof Error ? e.message : String(e));
  }
};

const LEE = "zd_cardio_001";

export const SERVICE_TOOLS: Record<string, Tool> = {
  // ---------- read ----------
  get_vitals: {
    description: "Dad's latest Apple Watch data: resting heart rate (today, usual, last 14 and 30 days), sleep, blood oxygen, steps, when it last synced and whether the data is stale.",
    parameters: obj(),
    label: () => "Reading his Apple Watch data",
    run: () => wrap(() => getServices().wearable.getVitals()),
  },
  search_availability: {
    description: "Search Zocdoc for open appointment times with a provider (default Dr. Marcus Lee, cardiology) in a date range of at most 30 days. Returns slots with in-network status for his plan.",
    parameters: obj({
      provider_id: { type: "string", description: "zd_cardio_001 (Dr. Marcus Lee) or zd_pcp_001 (Dr. Anita Patel)" },
      from: { type: "string", description: "YYYY-MM-DD" },
      to: { type: "string", description: "YYYY-MM-DD, at most 30 days after from" },
    }, ["provider_id", "from", "to"]),
    label: () => "Searching Zocdoc",
    run: (a) => wrap(() => getServices().zocdoc.searchAvailability(String(a.provider_id || LEE), { from: String(a.from), to: String(a.to) })),
  },
  lookup_rx: {
    description: "Look up one of Dad's Walgreens prescriptions by Rx number: drug, directions, store, prescriber, and (demo data) refills left, copay and supply.",
    parameters: obj({ rx_number: { type: "string" } }, ["rx_number"]),
    label: () => "Checking Walgreens",
    run: (a) => wrap(() => getServices().walgreens.lookupRx(String(a.rx_number))),
  },
  search_pharmacies: {
    description: "Find Walgreens stores near an address. Only Walgreens works with CareAgent for now.",
    parameters: obj({ near: { type: "string" } }, ["near"]),
    label: () => "Finding Walgreens stores",
    run: (a) => wrap(() => getServices().walgreens.searchStores(String(a.near))),
  },
  read_label: {
    description: "Read the most recent photo Lucia took in the app (a pill bottle label or a medical document) and return what it says. The result still needs Lucia to confirm it on the Is this right? screen before anything is saved.",
    parameters: obj({ kind: { type: "string", enum: ["pill_bottle", "document"] } }, ["kind"]),
    label: () => "Reading the photo",
    run: (a) => wrap(async () => {
      const image = lastLabelImage();
      if (!image) throw new Error("No photo yet. Ask Lucia to scan the bottle first.");
      return getServices().labelReader.read(image, (a.kind as LabelReading["kind"]) ?? "pill_bottle");
    }),
  },

  // ---------- write: proposals only ----------
  book_appointment: {
    description: "Propose booking a Zocdoc slot. Shows a Book button; nothing is booked until Lucia taps it. Use a slot_id from search_availability.",
    parameters: obj({ provider_id: { type: "string" }, slot_id: { type: "string" } }, ["provider_id", "slot_id"]),
    label: () => "Preparing the booking",
    run: (a, ctx) => wrap(async () => {
      const providerId = String(a.provider_id || LEE);
      const slots = await getServices().zocdoc.searchAvailability(providerId, { from: "2026-11-30", to: "2026-12-29" });
      const slot = slots.find((s) => s.id === a.slot_id);
      if (!slot) throw new Error(`slot ${a.slot_id} is not open. Search again.`);
      const provider = await getServices().zocdoc.getProvider(providerId);
      return propose(ctx, {
        kind: "book_appointment", label: `Book ${shortSlot(slot.startTime)}`,
        note: "Tapping Book is your approval. Nothing is booked until you do.",
        summary: `Book ${provider.name} for ${shortSlot(slot.startTime)} through Zocdoc.`,
        payload: { slot },
      });
    }),
  },
  submit_refill: {
    description: "Propose refilling an existing Walgreens prescription. Shows an Approve refill button; nothing is sent until Lucia taps it.",
    parameters: obj({
      rx_number: { type: "string" },
      method: { type: "string", enum: ["pickup", "delivery"] },
      supply_days: { type: "integer", enum: [30, 90] },
    }, ["rx_number", "method", "supply_days"]),
    label: () => "Preparing the refill",
    run: (a, ctx) => wrap(async () => {
      const rx = await getServices().walgreens.lookupRx(String(a.rx_number));
      const method = a.method === "delivery" ? "delivery" : "pickup";
      return propose(ctx, {
        kind: "submit_refill", label: "Approve refill", note: "Tapping Approve sends it to Walgreens.",
        summary: `Refill ${rx.drug} ${rx.strength} at ${rx.store.name} for ${method}.`,
        payload: { rxNumber: rx.rxNumber, method, supplyDays: a.supply_days === 90 ? 90 : 30 },
      });
    }),
  },
  share_brief: {
    description: "Propose sharing the pre-visit brief: text a link to Dad, save a PDF, or print. Shows a button; nothing is shared until Lucia taps it.",
    parameters: obj({ how: { type: "string", enum: ["text", "pdf", "print"] } }, ["how"]),
    label: () => "Preparing to share the brief",
    run: (a, ctx) => {
      const how = (["text", "pdf", "print"].includes(String(a.how)) ? a.how : "text") as "text" | "pdf" | "print";
      const label = { text: "Text to Dad", pdf: "Save PDF", print: "Print" }[how];
      return propose(ctx, { kind: "share_brief", label, note: "Tapping a choice is your approval to share it.", summary: `${label}: the brief for Dr. Lee.`, payload: { how } });
    },
  },
  draft_note: {
    description: "Draft a short note to a doctor's office (for example, telling Dr. Patel about a fall). Shows the draft with a Send note button; nothing is sent until Lucia taps it. Plain sentences, no medical advice.",
    parameters: obj({ to: { type: "string" }, text: { type: "string" } }, ["to", "text"]),
    label: () => "Drafting a note",
    run: (a, ctx) => propose(ctx, {
      kind: "draft_note", label: "Send note", note: "Tapping Send is your approval. Nothing is sent until you do.",
      summary: `Send this note to ${String(a.to)}.`, payload: { to: String(a.to), text: String(a.text) },
    }),
  },
};
