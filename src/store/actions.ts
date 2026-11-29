"use client";

import { toast } from "sonner";
import { walgreens, wearable, zocdoc } from "@/services/client";
import type { FallEvent, RefillMethod, RefillSubmission, ScheduledNotification } from "@/services/types";
import { dayLabel, monthDay, shortSlot, timeLabel, weekday } from "@/lib/format";
import { getCare, logActivity, newId, removeCard, setCare, setUi, updateAppt, updateMed, upsertCard } from "./care-store";
import { appointmentFromSlot, DR_LEE, DR_PATEL, refillDueCard } from "./seed";
import type { BookingTask, RefillTask, Step } from "./types";

// Every flow's state changes live here. Long-running work (the Zocdoc search, the Walgreens lookup)
// runs outside any component, so closing the sheet doesn't stop it: the result lands in Needs you.

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const step = (label: string, state: Step["state"]): Step => ({ label, state });

// ---------- Flow 1: booking with Dr. Lee ----------

const setBooking = (f: (t: BookingTask) => BookingTask) =>
  setCare((s) => (s.tasks.booking ? { tasks: { ...s.tasks, booking: f(s.tasks.booking) } } : {}));

export async function startBooking({ restart = false } = {}) {
  const existing = getCare().tasks.booking;
  if (existing && !restart && existing.status !== "error") return;
  const task: BookingTask = {
    status: "working", steps: [step("Searching Zocdoc for Dr. Lee's openings", "work")], slots: [], laterSlots: [],
    prefs: existing?.prefs ?? { morningsOnly: false, nextWeekOnly: false, later: false }, selectedSlotId: null, alsoDadCalendar: existing?.alsoDadCalendar ?? false,
  };
  setCare((s) => ({ tasks: { ...s.tasks, booking: task } }));
  upsertCard({ id: "card_booking", kind: "progress", task: "booking", title: "Finding times with Dr. Lee", body: "Cardiology follow-up, in person" }, { first: true });

  try {
    const all = await zocdoc.searchAvailability(DR_LEE.providerId, { from: "2026-11-30", to: "2026-12-29" });
    setBooking((t) => ({ ...t, slots: all.slice(0, 3), laterSlots: all.slice(3), steps: [step("Searched Zocdoc", "done"), step("Checking Blue Shield PPO coverage", "work")] }));
    await wait(600);
    const inNetwork = all.every((s) => s.inNetwork);
    setBooking((t) => ({ ...t, steps: [step("Searched Zocdoc", "done"), step(inNetwork ? "Checked Blue Shield PPO coverage" : "Some times are out of network", "done"), step("Matching your calendar", "work")] }));
    await wait(700);
    setBooking((t) => ({ ...t, status: "ready", steps: [step("Searched Zocdoc", "done"), step("Checked Blue Shield PPO coverage", "done"), step("Matched your calendar", "done")] }));
    upsertCard({
      id: "card_booking", kind: "approval", title: "Times with Dr. Lee",
      body: `${all.slice(0, 3).length} open times in the next two weeks, all in network for Blue Shield PPO.`,
      primary: { label: "See times", action: { type: "open-booking" } }, secondary: { label: "Not now", action: { type: "dismiss" } },
    });
  } catch (e) {
    setBooking((t) => ({ ...t, status: "error", error: e instanceof Error ? e.message : String(e), steps: t.steps.map((s) => ({ ...s, state: s.state === "work" ? "todo" : s.state })) }));
  }
}

export const setBookingPrefs = (p: Partial<BookingTask["prefs"]>) => setBooking((t) => ({ ...t, prefs: { ...t.prefs, ...p } }));
export const selectSlot = (id: string) => setBooking((t) => ({ ...t, selectedSlotId: id }));
export const setAlsoDadCalendar = (v: boolean) => setBooking((t) => ({ ...t, alsoDadCalendar: v }));

export function visibleSlots(t: BookingTask) {
  return (t.prefs.later ? [...t.slots, ...t.laterSlots] : t.slots)
    .filter((s) => !t.prefs.morningsOnly || Number(new Date(s.startTime).toLocaleString("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", hourCycle: "h23" })) < 12)
    .filter((s) => !t.prefs.nextWeekOnly || s.startTime.slice(0, 10) <= "2026-12-06");
}

// Book is the approval. Returns the new appointment id, or null if Zocdoc said no.
export async function approveBooking(slotId: string) {
  const task = getCare().tasks.booking;
  const slot = task && [...task.slots, ...task.laterSlots].find((s) => s.id === slotId);
  if (!task || !slot) return null;
  try {
    const booking = await zocdoc.book(slot);
    const appt = { ...appointmentFromSlot(slot, booking.appointmentId), onDadCalendar: task.alsoDadCalendar };
    setCare((s) => ({
      appointments: [appt, ...s.appointments.filter((a) => a.providerId !== DR_LEE.providerId || a.notes)],
      statusLine: `Dr. Lee is booked for ${shortSlot(slot.startTime)}`,
      tasks: { ...s.tasks, booking: null },
    }));
    removeCard("card_booking");
    logActivity(`Booked Dr. Lee for ${dayLabel(slot.startTime)} at ${timeLabel(slot.startTime)}`, true);
    scheduleVisitNotifications(appt.id, slot.startTime);
    return appt.id;
  } catch (e) {
    toast.error(`Couldn't book: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

// Change time: put the visit back into the time picker.
export async function changeBookingTime(apptId: string) {
  const appt = getCare().appointments.find((a) => a.id === apptId);
  if (appt?.appointmentId) await zocdoc.cancel(appt.appointmentId).catch(() => {});
  setCare((s) => ({
    appointments: s.appointments.filter((a) => a.id !== apptId),
    notifications: s.notifications.filter((n) => !n.id.endsWith(apptId)),
    statusLine: null,
  }));
  logActivity("Cancelled the Dr. Lee booking to pick another time", true);
  startBooking({ restart: true });
}

function scheduleVisitNotifications(apptId: string, startTime: string) {
  const start = new Date(startTime);
  const eveningBefore = new Date(start.getTime() - 24 * 3600_000);
  eveningBefore.setHours(18, 0, 0, 0);
  schedule({ id: `brief:${apptId}`, title: "Dr. Lee brief is ready", body: "Wearable trends, his meds and questions to ask.", fireAt: eveningBefore.toISOString(), href: "/brief" });
  schedule({ id: `postvisit:${apptId}`, title: "How did Dr. Lee's visit go?", body: "Add notes and any new prescriptions.", fireAt: new Date(start.getTime() + 15 * 60_000).toISOString(), href: "/visit-notes" });
}

// ---------- Flow 2: brief and visit notes ----------

export function briefReady(apptId: string) {
  const appt = getCare().appointments.find((a) => a.id === apptId);
  if (!appt || appt.brief !== "none") return;
  updateAppt(apptId, (a) => ({ ...a, brief: "ready" }));
  upsertCard({
    id: `card_brief_${apptId}`, kind: "approval", title: "Dr. Lee brief is ready",
    body: "Wearable trends, his meds, recent alerts and 3 questions to ask. About 2 minutes.",
    primary: { label: "Review brief", action: { type: "review-brief", apptId } }, secondary: { label: "Later", action: { type: "dismiss" } },
  }, { first: true });
  logActivity("Prepared the brief for Dr. Lee", false);
}

export const setBriefQuestions = (apptId: string, q: string[]) => updateAppt(apptId, (a) => ({ ...a, briefQuestions: q }));

export function markBriefReady(apptId: string) {
  updateAppt(apptId, (a) => ({ ...a, brief: "marked" }));
  removeCard(`card_brief_${apptId}`);
}

const SHARE_LABEL = { text: "Texted the brief to Dad", pdf: "Saved the brief as a PDF", print: "Printed the brief" } as const;
export function recordShare(apptId: string, how: keyof typeof SHARE_LABEL) {
  updateAppt(apptId, (a) => ({ ...a, briefShared: [...new Set([...a.briefShared, how])] }));
  logActivity(SHARE_LABEL[how], true);
}

export function visitHappened(apptId: string) {
  const appt = getCare().appointments.find((a) => a.id === apptId);
  if (!appt || appt.notes) return;
  upsertCard({
    id: `card_notes_${apptId}`, kind: "approval", title: "Add notes from Dr. Lee",
    body: "Any new prescriptions and when to follow up.", primary: { label: "Add notes", action: { type: "open-notes", apptId } },
  }, { first: true });
}

export function saveVisitNotes(apptId: string, text: string, newRx: string[]) {
  const savedAt = new Date().toISOString();
  updateAppt(apptId, (a) => ({ ...a, notes: { text, newRx, savedAt } }));
  removeCard(`card_notes_${apptId}`);
  setCare((s) => ({
    banner: s.banner?.id.endsWith(apptId) ? null : s.banner,
    statusLine: null,
    meds: [...s.meds, ...newRx.filter((n) => !s.meds.some((m) => `${m.name} ${m.strength}` === n)).map((n) => {
      const [name, ...rest] = n.split(" ");
      return {
        id: newId("med"), name, strength: rest.join(" "), directions: "", schedule: "New from Dr. Lee", rxNumber: "", pharmacy: s.onboarding.pharmacy?.name ?? "Walgreens",
        prescriber: DR_LEE.name, refillsLeft: null, lastFilled: "", supplyDays: 30, daysLeft: 30, isNew: true,
        refill: { status: "none" as const, method: "pickup" as const, supplyDays: 30 as const },
      };
    })],
  }));
  logActivity("Saved notes from Dr. Lee's visit", false);
}

// ---------- Flow 3: refill through Walgreens ----------

const setRefill = (f: (t: RefillTask) => RefillTask) =>
  setCare((s) => (s.tasks.refill ? { tasks: { ...s.tasks, refill: f(s.tasks.refill) } } : {}));

export async function startRefill(medId: string, { restart = false } = {}) {
  const existing = getCare().tasks.refill;
  if (existing && existing.medId === medId && !restart && existing.status !== "error") return;
  const med = getCare().meds.find((m) => m.id === medId);
  if (!med) return;
  setCare((s) => ({ tasks: { ...s.tasks, refill: { medId, status: "working", steps: [step(`Looking for Rx ending ${med.rxNumber} at Walgreens`, "work")], rx: null } } }));
  upsertCard({ id: `card_refill_${medId}`, kind: "progress", task: "refill", title: "Checking Walgreens", body: `${med.name} ${med.strength}, Rx ending ${med.rxNumber}` });
  try {
    const rx = await walgreens.lookupRx(med.rxNumber);
    setRefill((t) => ({ ...t, rx, steps: [step(`Found it at ${rx.store.name}`, "done"), step(`${rx.refillsLeft} refills left`, "done"), step("Checking price and pickup time", "work")] }));
    await wait(800);
    setRefill((t) => ({ ...t, status: "ready", steps: [step(`Found it at ${rx.store.name}`, "done"), step(`${rx.refillsLeft} refills left`, "done"), step("Checked price and pickup time", "done")] }));
    updateMed(medId, (m) => ({ ...m, refillsLeft: rx.refillsLeft }));
    upsertCard({ id: `card_refill_${medId}`, kind: "refill", medId });
  } catch (e) {
    setRefill((t) => ({ ...t, status: "error", error: e instanceof Error ? e.message : String(e), steps: t.steps.map((s) => ({ ...s, state: s.state === "work" ? "todo" : s.state })) }));
  }
}

export const setRefillMethod = (medId: string, method: RefillMethod) => updateMed(medId, (m) => ({ ...m, refill: { ...m.refill, method } }));
export const setRefillSupply = (medId: string, supplyDays: 30 | 90) => updateMed(medId, (m) => ({ ...m, refill: { ...m.refill, supplyDays } }));

// Approve refill is the approval. In real mode the Walgreens checkout runs in a WebView (here, a
// popup) and reports back through postMessage; the mock reports "done" right away.
export async function approveRefill(medId: string) {
  const med = getCare().meds.find((m) => m.id === medId);
  const store = getCare().onboarding.pharmacy;
  if (!med) return false;
  try {
    const sub = await walgreens.submitRefill(med.rxNumber, store?.id ?? "wag_folsom", med.refill.method, med.refill.supplyDays);
    const status = sub.callback ?? (await runCheckout(sub));
    if (status !== "done") {
      if (status === "error") toast.error("Walgreens couldn't finish the refill. Nothing was sent.");
      else toast("Refill not sent. You can try again from Needs you.");
      return false;
    }
    const readyAt = new Date(Date.now() + 15_000).toISOString(); // demo: the pharmacy fills it fast
    updateMed(medId, (m) => ({ ...m, refill: { ...m.refill, status: "sent", orderId: sub.orderId, readyAt } }));
    setCare((s) => ({ statusLine: `${med.name} refill sent to Walgreens`, tasks: { ...s.tasks, refill: null } }));
    upsertCard({ id: `card_refill_${medId}`, kind: "track", medId });
    logActivity(`Sent ${med.name} refill to Walgreens`, true);
    return true;
  } catch (e) {
    toast.error(`Walgreens didn't take the refill: ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}

function runCheckout(sub: RefillSubmission): Promise<RefillSubmission["callback"]> {
  return new Promise((resolve) => {
    const win = window.open(sub.landingUrl, "walgreens-checkout", "width=420,height=760");
    if (!win) return resolve("error");
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; status?: RefillSubmission["callback"] };
      if (data?.type !== "walgreens-callback" || !data.status) return;
      window.removeEventListener("message", onMessage);
      clearInterval(closed);
      resolve(data.status);
    };
    window.addEventListener("message", onMessage);
    const closed = setInterval(() => {
      if (win.closed) { clearInterval(closed); window.removeEventListener("message", onMessage); resolve("back"); }
    }, 500);
  });
}

export function refillReady(medId: string) {
  const med = getCare().meds.find((m) => m.id === medId);
  if (!med || med.refill.status !== "sent") return;
  const pickup = med.refill.method === "pickup";
  updateMed(medId, (m) => ({ ...m, refill: { ...m.refill, status: "ready" } }));
  setCare(() => ({ statusLine: pickup ? `${med.name} ready for pickup Wed` : `${med.name} arrives Thu` }));
  upsertCard(pickup
    ? { id: `card_refill_${medId}`, kind: "approval", title: `Ready at ${med.pharmacy}`, body: "Open until 9 PM. $4.00 copay. Anyone Dad sends can pick it up.",
        primary: { label: "Picked up", action: { type: "picked-up", medId } }, secondary: { label: "Directions", action: { type: "directions", medId } } }
    : { id: `card_refill_${medId}`, kind: "approval", title: `${med.name} on its way`, body: "Walgreens delivers to Dad's home Thursday. $4.00 copay.",
        primary: { label: "Got it", action: { type: "picked-up", medId } } });
  logActivity(pickup ? `${med.name} ready for pickup at ${med.pharmacy}` : `${med.name} shipped to Dad's home`, false);
}

export function pickedUp(medId: string) {
  const med = getCare().meds.find((m) => m.id === medId);
  if (!med) return;
  updateMed(medId, (m) => ({ ...m, daysLeft: m.daysLeft + m.refill.supplyDays, lastFilled: new Date().toISOString().slice(0, 10), refill: { ...m.refill, status: "none", orderId: undefined, readyAt: undefined } }));
  removeCard(`card_refill_${medId}`);
  setCare(() => ({ statusLine: null }));
  logActivity(`${med.name} picked up`, false);
}

// ---------- Fall alert ----------

export function fallDetected(e: FallEvent) {
  setCare((s) => ({ alerts: [{ id: e.id, kind: "fall", status: "active", at: e.at, detail: e.detail }, ...s.alerts.filter((a) => a.id !== e.id)] }));
  setUi({ sheet: null });
}

export function heIsOkay() {
  setCare((s) => ({
    alerts: s.alerts.map((a) => (a.status === "active" ? { ...a, status: "resolved" } : a)),
    headline: { override: "Dad's okay" },
    statusLine: "You checked in with Dad after the fall alert",
  }));
  logActivity("Fall alert: you checked in with Dad", false);
  upsertCard({
    id: "card_fall_note", kind: "approval", title: "Tell Dr. Patel about the fall?",
    body: "I'll draft a short note to her office. You review it before anything is sent.",
    primary: { label: "Send note", action: { type: "open-note-to-doctor" } }, secondary: { label: "Not now", action: { type: "dismiss" } },
  }, { first: true });
}

export function fallNoteTemplate() {
  const fall = getCare().alerts.find((a) => a.kind === "fall");
  const when = fall ? `${dayLabel(fall.at)} at ${timeLabel(fall.at)}` : "today";
  return `Hello Dr. Patel's office,\n\nRobert Hayes's Apple Watch detected a hard fall on ${when}. His daughter Lucia reached him by phone and he says he's okay. His resting heart rate has also been above his usual 64 for 5 days (72 today). Could Dr. Patel let us know if he should come in?\n\nThank you,\nLucia Hayes`;
}

export function sendFallNote(text: string) {
  setCare(() => ({ noteDraft: { to: DR_PATEL.name, text, status: "sent" }, statusLine: "Note sent to Dr. Patel's office" }));
  removeCard("card_fall_note");
  logActivity("Sent a note to Dr. Patel's office about the fall", true);
}

// ---------- Notifications (NotificationService, local) ----------

export function schedule(n: Omit<ScheduledNotification, "fired">) {
  setCare((s) => ({ notifications: [...s.notifications.filter((x) => x.id !== n.id), { ...n, fired: false }] }));
}

// Fires one notification: shows the banner and applies what it means for the home.
export function fireNotification(id: string) {
  const n = getCare().notifications.find((x) => x.id === id);
  if (!n) return;
  setCare((s) => ({ notifications: s.notifications.map((x) => (x.id === id ? { ...x, fired: true } : x)), banner: { ...n, fired: true } }));
  const [kind, ref] = id.split(":");
  if (kind === "brief") briefReady(ref);
  if (kind === "postvisit") visitHappened(ref);
  if (kind === "refill") refillReady(ref);
  if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
    new Notification(n.title, { body: n.body });
  }
}

export const dismissBanner = () => setCare(() => ({ banner: null }));

// Called every few seconds: fires anything due and advances fake order timelines.
export function tick(now = Date.now()) {
  const s = getCare();
  for (const n of s.notifications) if (!n.fired && Date.parse(n.fireAt) <= now) fireNotification(n.id);
  for (const m of s.meds) if (m.refill.status === "sent" && m.refill.readyAt && Date.parse(m.refill.readyAt) <= now) refillReady(m.id);
}

// ---------- Watch data ----------

export async function refreshVitals() {
  try {
    const vitals = await wearable.getVitals();
    setCare(() => ({ vitals }));
  } catch {
    // keep the last good reading
  }
}

export async function setWatchStale(stale: boolean) {
  await wearable.setStale(stale);
  await refreshVitals();
}

// ---------- Cards ----------

export function dismissCard(id: string) {
  removeCard(id);
  if (id === "card_booking") setCare((s) => ({ tasks: { ...s.tasks, booking: null } }));
  if (id.startsWith("card_refill_")) setCare((s) => ({ tasks: { ...s.tasks, refill: null } }));
}

export function restoreRefillCard(medId: string) {
  const med = getCare().meds.find((m) => m.id === medId);
  if (med?.refill.status === "due") upsertCard(refillDueCard(medId));
}

export const visitLabel = (iso: string) => `${weekday(iso)}, ${monthDay(iso)} at ${timeLabel(iso)}`;
