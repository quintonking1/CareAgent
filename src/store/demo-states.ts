import { MOCK_RECORDS } from "@/services/mock/health-records";
import { STORES } from "@/services/mock/walgreens";
import { shortSlot, dayLabel, timeLabel } from "@/lib/format";
import type { RxInfo, Slot } from "@/services/types";
import type { SheetState } from "./care-store";
import { appointmentFromSlot, BOOKING_CARD, demoHome, freshInstall } from "./seed";
import type { CareData, NeedsYouCard } from "./types";

// Every state the demo panel can jump to. Each builds a full CareData from the fresh demo home, plus
// the route and sheet to open, so any step of any flow is one tap away.

const PLAN = "Blue Shield PPO";
const leeSlot = (id: string, start: string, end: string): Slot => ({ id, providerId: "zd_cardio_001", startTime: start, endTime: end, visitType: "in_person", inNetwork: true, plan: PLAN });
const SLOTS = [
  leeSlot("zd_slot_1203_1000", "2026-12-03T10:00:00-08:00", "2026-12-03T10:40:00-08:00"),
  leeSlot("zd_slot_1204_0830", "2026-12-04T08:30:00-08:00", "2026-12-04T09:10:00-08:00"),
  leeSlot("zd_slot_1208_1415", "2026-12-08T14:15:00-08:00", "2026-12-08T14:55:00-08:00"),
];
const LATER = [
  leeSlot("zd_slot_1210_0900", "2026-12-10T09:00:00-08:00", "2026-12-10T09:40:00-08:00"),
  leeSlot("zd_slot_1214_1530", "2026-12-14T15:30:00-08:00", "2026-12-14T16:10:00-08:00"),
];
const RX: RxInfo = {
  rxNumber: "4471", drug: "Lisinopril", strength: "10 mg", directions: "Take 1 tablet by mouth once daily", prescriber: "Dr. Anita Patel",
  store: STORES[0], refillsLeft: 2, copay: "$4.00", supplyDays: 30, demoOnly: true,
};
const done = (labels: string[]) => labels.map((label) => ({ label, state: "done" as const }));

export interface DemoState { id: string; group: string; label: string; build: () => CareData; route?: string; sheet?: SheetState; startTask?: "booking" | "refill" }

function booked(d = demoHome()): CareData {
  const appt = appointmentFromSlot(SLOTS[0], "zd_appt_1203_1000");
  return {
    ...d,
    appointments: [appt, ...d.appointments],
    statusLine: `Dr. Lee is booked for ${shortSlot(SLOTS[0].startTime)}`,
    needsYou: d.needsYou.filter((c) => c.id !== BOOKING_CARD.id),
    activityLog: [{ id: "act_booked", title: `Booked Dr. Lee for ${dayLabel(SLOTS[0].startTime)} at ${timeLabel(SLOTS[0].startTime)}`, at: "2026-11-28T18:20:00-08:00", approved: true }, ...d.activityLog],
    notifications: [
      { id: `brief:${appt.id}`, title: "Dr. Lee brief is ready", body: "Wearable trends, his meds and questions to ask.", fireAt: "2026-12-02T18:00:00-08:00", href: "/brief", fired: false },
      { id: `postvisit:${appt.id}`, title: "How did Dr. Lee's visit go?", body: "Add notes and any new prescriptions.", fireAt: "2026-12-03T10:15:00-08:00", href: "/visit-notes", fired: false },
    ],
  };
}

function briefReady(d = booked()): CareData {
  const appt = d.appointments[0];
  const card: NeedsYouCard = {
    id: `card_brief_${appt.id}`, kind: "approval", title: "Dr. Lee brief is ready",
    body: "Wearable trends, his meds, recent alerts and 3 questions to ask. About 2 minutes.",
    primary: { label: "Review brief", action: { type: "review-brief", apptId: appt.id } }, secondary: { label: "Later", action: { type: "dismiss" } },
  };
  return {
    ...d, statusLine: null,
    appointments: d.appointments.map((a, i) => (i === 0 ? { ...a, brief: "ready" } : a)),
    needsYou: [card, ...d.needsYou],
    notifications: d.notifications.map((n) => (n.id.startsWith("brief:") ? { ...n, fired: true } : n)),
  };
}

function marked(d = briefReady()): CareData {
  return { ...d, appointments: d.appointments.map((a, i) => (i === 0 ? { ...a, brief: "marked" } : a)), needsYou: d.needsYou.filter((c) => !c.id.startsWith("card_brief_")) };
}

function afterVisit(d = marked()): CareData {
  const appt = d.appointments[0];
  const n = d.notifications.find((x) => x.id.startsWith("postvisit:"))!;
  return {
    ...d,
    notifications: d.notifications.map((x) => ({ ...x, fired: true })),
    banner: { ...n, fired: true },
    needsYou: [{ id: `card_notes_${appt.id}`, kind: "approval", title: "Add notes from Dr. Lee", body: "Any new prescriptions and when to follow up.", primary: { label: "Add notes", action: { type: "open-notes", apptId: appt.id } } }, ...d.needsYou],
  };
}

function refillTask(d = demoHome()): CareData {
  return { ...d, tasks: { ...d.tasks, refill: { medId: "med_lisinopril", status: "ready", rx: RX, steps: done(["Found it at Walgreens Folsom Blvd", "2 refills left", "Checked price and pickup time"]) } } };
}

function refillSent(d = demoHome(), readyAt = new Date(Date.now() + 15_000).toISOString()): CareData {
  return {
    ...d,
    statusLine: "Lisinopril refill sent to Walgreens",
    meds: d.meds.map((m) => (m.id === "med_lisinopril" ? { ...m, refill: { ...m.refill, status: "sent", orderId: "wag_ord_4471_1", readyAt } } : m)),
    needsYou: d.needsYou.map((c) => (c.id === "card_refill_med_lisinopril" ? { id: c.id, kind: "track", medId: "med_lisinopril" } : c)),
    activityLog: [{ id: "act_refill", title: "Sent Lisinopril refill to Walgreens", at: new Date().toISOString(), approved: true }, ...d.activityLog],
  };
}

function refillReadyState(): CareData {
  const d = refillSent(demoHome(), new Date(Date.now() - 1000).toISOString());
  return d; // the app's tick turns "sent" into "ready" right after the jump
}

function fall(d = demoHome()): CareData {
  return { ...d, alerts: [{ id: "fall_demo", kind: "fall", status: "active", at: new Date().toISOString(), detail: "His Apple Watch detected a hard fall and no movement for 2 minutes. He didn't respond to the watch." }] };
}

function bookingReady(d = demoHome()): CareData {
  return {
    ...d,
    tasks: { ...d.tasks, booking: { status: "ready", steps: done(["Searched Zocdoc", "Checked Blue Shield PPO coverage", "Matched your calendar"]), slots: SLOTS, laterSlots: LATER, prefs: { morningsOnly: false, nextWeekOnly: false, later: false }, selectedSlotId: null, alsoDadCalendar: false } },
    needsYou: d.needsYou.map((c) => (c.id === BOOKING_CARD.id ? { ...BOOKING_CARD, title: "Times with Dr. Lee", body: "3 open times in the next two weeks, all in network for Blue Shield PPO.", primary: { label: "See times", action: { type: "open-booking" } } } : c)),
  };
}

function midOnboarding(): CareData {
  const d = freshInstall();
  return {
    ...d,
    onboarding: {
      ...d.onboarding,
      recipient: { name: "Dad", fullName: "Robert Hayes", phone: "5550100142", address: "418 Alder Lane, Sacramento" },
      consent: "accepted",
      connected: { watch: true, insurance: true, zocdoc: true, pharmacy: false, records: false },
      insurance: { plan: "Blue Shield PPO", memberId: "XEH 824 551 03" },
    },
  };
}

export const DEMO_STATES: DemoState[] = [
  { id: "fresh", group: "Start", label: "Fresh install (onboarding)", build: freshInstall, route: "/onboarding/1" },
  { id: "onboarding-pharmacy", group: "Start", label: "Onboarding: choose pharmacy", build: midOnboarding, route: "/onboarding/4" },
  { id: "onboarding-scan", group: "Start", label: "Onboarding: scan a bottle", build: () => ({ ...midOnboarding(), onboarding: { ...midOnboarding().onboarding, connected: { ...midOnboarding().onboarding.connected, pharmacy: true }, pharmacy: STORES[0] } }), route: "/onboarding/5" },
  { id: "home", group: "Start", label: "Home after onboarding", build: () => demoHome(), route: "/" },

  { id: "hr-chart", group: "Flow 1: Booking", label: "Heart rate chart", build: () => demoHome(), route: "/", sheet: { kind: "chart" } },
  { id: "hr-month", group: "Flow 1: Booking", label: "Month view", build: () => demoHome(), route: "/", sheet: { kind: "month" } },
  { id: "book-working", group: "Flow 1: Booking", label: "Agent finds times", build: () => demoHome(), route: "/", sheet: { kind: "booking" }, startTask: "booking" },
  { id: "book-times", group: "Flow 1: Booking", label: "Pick a time", build: () => bookingReady(), route: "/", sheet: { kind: "booking" } },
  { id: "booked", group: "Flow 1: Booking", label: "Booked page", build: () => booked(), route: "/booked" },
  { id: "home-booked", group: "Flow 1: Booking", label: "Home, booked", build: () => booked(), route: "/" },

  { id: "brief-ready", group: "Flow 2: Visit brief", label: "Brief ready card", build: () => briefReady(), route: "/" },
  { id: "brief", group: "Flow 2: Visit brief", label: "Review brief", build: () => briefReady(), route: "/brief" },
  { id: "brief-marked", group: "Flow 2: Visit brief", label: "Brief is ready page", build: () => marked(), route: "/brief/ready" },
  { id: "post-visit", group: "Flow 2: Visit brief", label: "After the visit", build: () => afterVisit(), route: "/" },
  { id: "visit-notes", group: "Flow 2: Visit brief", label: "Visit notes", build: () => afterVisit(), route: "/visit-notes" },

  { id: "refill-working", group: "Flow 3: Refill", label: "Agent checks Walgreens", build: () => demoHome(), route: "/", sheet: { kind: "refill", medId: "med_lisinopril" }, startTask: "refill" },
  { id: "refill-approve", group: "Flow 3: Refill", label: "Approve refill", build: () => refillTask(), route: "/", sheet: { kind: "refill", medId: "med_lisinopril" } },
  { id: "refill-sent", group: "Flow 3: Refill", label: "Refill sent page", build: () => refillSent(), route: "/refill-sent" },
  { id: "home-refill-sent", group: "Flow 3: Refill", label: "Home, being filled", build: () => refillSent(demoHome(), new Date(Date.now() + 60 * 60_000).toISOString()), route: "/" },
  { id: "home-refill-ready", group: "Flow 3: Refill", label: "Home, ready for pickup", build: refillReadyState, route: "/" },

  { id: "fall", group: "Other", label: "Fall alert", build: () => fall(), route: "/" },
  { id: "records", group: "Other", label: "Home with health records", build: () => ({ ...demoHome(), onboarding: { ...demoHome().onboarding, records: MOCK_RECORDS, connected: { ...demoHome().onboarding.connected, records: true } } }), route: "/" },
  { id: "all-clear", group: "Other", label: "All caught up", build: () => ({ ...demoHome(), needsYou: [] }), route: "/" },
];
