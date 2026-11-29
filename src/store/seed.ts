import type { Slot } from "@/services/types";
import type { Appointment, CareData, Med, NeedsYouCard } from "./types";

// Starting points for the store: a fresh install (onboarding not done) and the demo home
// (what Lucia sees right after onboarding). Jump states in demo-states.ts build on these.

export const USER = { name: "Lucia" };

export const DR_LEE = { providerId: "zd_cardio_001", name: "Dr. Marcus Lee", shortName: "Dr. Lee", specialty: "Cardiology", phone: "5550100100" };
export const DR_PATEL = { providerId: "zd_pcp_001", name: "Dr. Anita Patel", shortName: "Dr. Patel", specialty: "Primary care", phone: "5550100300" };
export const PHARMACY_PHONE = "5550100200";

export const BRIEF_QUESTIONS = [
  "What could be raising his resting heart rate?",
  "Should any of his medications change?",
  "When should we check it again?",
];

export function freshInstall(): CareData {
  return {
    version: 2,
    user: USER,
    onboarding: {
      complete: false,
      recipient: { name: "", fullName: "", phone: "", address: "418 Alder Lane, Sacramento" },
      consent: "none",
      connected: { watch: false, insurance: false, zocdoc: false, pharmacy: false, records: false },
      insurance: null,
      pharmacy: null,
      records: null,
      scanned: [],
      draft: null,
    },
    meds: [],
    appointments: [],
    needsYou: [],
    statusLine: null,
    headline: { override: null },
    activityLog: [],
    vitals: null,
    alerts: [],
    tasks: { booking: null, refill: null },
    notifications: [],
    banner: null,
    noteDraft: null,
  };
}

export function lisinopril(over: Partial<Med> = {}): Med {
  return {
    id: "med_lisinopril", name: "Lisinopril", strength: "10 mg", directions: "Take 1 tablet by mouth once daily", schedule: "Once daily",
    rxNumber: "4471", pharmacy: "Walgreens Folsom Blvd", prescriber: "Dr. Anita Patel", refillsLeft: 2, lastFilled: "2026-10-29",
    supplyDays: 30, daysLeft: 5, refill: { status: "due", method: "pickup", supplyDays: 30 }, ...over,
  };
}

// Prescriptions Walgreens already has on file for Dad, found when the pharmacy is connected.
export const ON_FILE_MEDS: Med[] = [
  {
    id: "med_atorvastatin", name: "Atorvastatin", strength: "20 mg", directions: "Take 1 tablet by mouth at bedtime", schedule: "Once daily",
    rxNumber: "4518", pharmacy: "Walgreens Folsom Blvd", prescriber: "Dr. Anita Patel", refillsLeft: 4, lastFilled: "2026-11-16",
    supplyDays: 30, daysLeft: 18, refill: { status: "none", method: "pickup", supplyDays: 30 },
  },
  {
    id: "med_metformin", name: "Metformin", strength: "500 mg", directions: "Take 1 tablet by mouth twice daily with meals", schedule: "Twice daily",
    rxNumber: "4390", pharmacy: "Walgreens Folsom Blvd", prescriber: "Dr. Anita Patel", refillsLeft: 3, lastFilled: "2026-10-08",
    supplyDays: 90, daysLeft: 50, refill: { status: "none", method: "pickup", supplyDays: 30 },
  },
];

export const PATEL_VISIT: Appointment = {
  id: "appt_patel_1215", providerId: DR_PATEL.providerId, providerName: DR_PATEL.name, shortName: DR_PATEL.shortName, specialty: DR_PATEL.specialty,
  startTime: "2026-12-15T14:00:00-08:00", appointmentId: "zd_appt_patel_1215", brief: "none", briefQuestions: [], briefShared: [],
};

export const BOOKING_CARD: NeedsYouCard = {
  id: "card_booking", kind: "approval", title: "Book a follow-up with Dr. Lee?",
  body: "His resting heart rate has climbed for 5 days, and his cardiology follow-up is due. In network for Blue Shield PPO.",
  primary: { label: "Book", action: { type: "open-booking" } }, secondary: { label: "Not now", action: { type: "dismiss" } },
};

export const refillDueCard = (medId = "med_lisinopril"): NeedsYouCard => ({
  id: `card_refill_${medId}`, kind: "approval", title: "5 days of Lisinopril left",
  body: "30-day supply, last filled Oct 29 at Walgreens.",
  primary: { label: "Check refill", action: { type: "open-refill", medId } }, secondary: { label: "Not now", action: { type: "dismiss" } },
});

// The home right after onboarding, with everything the design's demo shows.
export function demoHome(base: CareData = freshInstall()): CareData {
  const meds = mergeMeds(base.meds.length ? base.meds : [lisinopril()], ON_FILE_MEDS);
  return {
    ...base,
    onboarding: {
      ...base.onboarding,
      complete: true,
      recipient: base.onboarding.recipient.name ? base.onboarding.recipient : { name: "Dad", fullName: "Robert Hayes", phone: "5550100142", address: "418 Alder Lane, Sacramento" },
      consent: "accepted",
      connected: { ...base.onboarding.connected, watch: true, insurance: true, zocdoc: true, pharmacy: true },
      insurance: base.onboarding.insurance ?? { plan: "Blue Shield PPO", memberId: "XEH 824 551 03" },
      pharmacy: base.onboarding.pharmacy ?? { id: "wag_folsom", name: "Walgreens Folsom Blvd", address: "3160 Folsom Blvd, Sacramento", distanceMi: 0.8, hours: "Open until 9 PM" },
    },
    meds,
    appointments: [PATEL_VISIT],
    needsYou: [BOOKING_CARD, ...meds.filter((m) => m.refill.status === "due").map((m) => refillDueCard(m.id))],
    activityLog: [
      { id: "act_hr", title: "Flagged his resting heart rate trend", at: "2026-11-28T07:40:00-08:00", approved: false },
      { id: "act_atorva", title: "Requested Atorvastatin refill", at: "2026-11-16T09:12:00-08:00", approved: true },
      { id: "act_patel", title: "Booked Dr. Patel, primary care", at: "2026-11-02T18:30:00-08:00", approved: true },
    ],
  };
}

export function mergeMeds(primary: Med[], extra: Med[]) {
  const names = new Set(primary.map((m) => m.name.toLowerCase()));
  return [...primary, ...extra.filter((m) => !names.has(m.name.toLowerCase()))];
}

export function appointmentFromSlot(slot: Slot, appointmentId: string): Appointment {
  return {
    id: `appt_${slot.id}`, providerId: DR_LEE.providerId, providerName: DR_LEE.name, shortName: DR_LEE.shortName, specialty: DR_LEE.specialty,
    startTime: slot.startTime, appointmentId, brief: "none", briefQuestions: [...BRIEF_QUESTIONS], briefShared: [],
  };
}
