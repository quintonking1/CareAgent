"use client";

import type { PendingAction } from "@/lib/blocks";
import type { RefillMethod, Slot } from "@/services/types";
import { approveBooking, approveRefill, recordShare, sendFallNote, setRefillMethod, setRefillSupply } from "./actions";
import { getCare, logActivity, setCare, setUi } from "./care-store";
import { DR_PATEL } from "./seed";

// Runs an action the agent proposed, after Lucia taps its button. Uses the same store actions as the
// screens' own buttons, so the activity log says "you approved" either way. Returns a route to open.
export async function runPendingAction(a: PendingAction): Promise<string | null> {
  if (a.kind === "book_appointment") {
    const slot = a.payload.slot as Slot;
    setCare((s) => ({
      tasks: {
        ...s.tasks,
        booking: {
          status: "ready", steps: [], slots: [slot], laterSlots: [], selectedSlotId: slot.id, alsoDadCalendar: false,
          prefs: { morningsOnly: false, nextWeekOnly: false, later: false },
        },
      },
    }));
    const id = await approveBooking(slot.id);
    if (!id) return null;
    setUi({ sheet: null });
    return "/booked";
  }

  if (a.kind === "submit_refill") {
    const med = getCare().meds.find((m) => m.rxNumber === a.payload.rxNumber);
    if (!med) return null;
    setRefillMethod(med.id, a.payload.method as RefillMethod);
    setRefillSupply(med.id, a.payload.supplyDays === 90 ? 90 : 30);
    if (!(await approveRefill(med.id))) return null;
    setUi({ sheet: null });
    return "/refill-sent";
  }

  if (a.kind === "share_brief") {
    const appt = getCare().appointments.find((x) => x.briefQuestions.length);
    if (!appt) return null;
    setUi({ sheet: null });
    return `/brief/ready?share=${String(a.payload.how)}`;
  }

  // draft_note
  const to = String(a.payload.to ?? "");
  const text = String(a.payload.text ?? "");
  if (to.includes(DR_PATEL.shortName.replace("Dr. ", "")) && getCare().needsYou.some((c) => c.id === "card_fall_note")) sendFallNote(text);
  else logActivity(`Sent a note to ${to}`, true);
  return null;
}

export { recordShare };
