"use client";

import { healthRecords } from "@/services/client";
import type { LabelReading, Store } from "@/services/types";
import { getCare, logActivity, setCare } from "./care-store";
import { demoHome, lisinopril } from "./seed";
import type { Med, Onboarding } from "./types";

// Onboarding state changes. Nothing a photo shows is saved until Lucia confirms it.

// Supply math runs against the demo's "today" so the numbers match the design (5 days of Lisinopril).
const DEMO_TODAY = Date.parse("2026-11-23T12:00:00-08:00");

const setOnboarding = (f: (o: Onboarding) => Partial<Onboarding>) => setCare((s) => ({ onboarding: { ...s.onboarding, ...f(s.onboarding) } }));

export const saveRecipient = (name: string, phone: string) =>
  setOnboarding((o) => ({ recipient: { ...o.recipient, name: name.trim(), phone: phone.replace(/[^\d+]/g, "") } }));

export function sendConsentLink() {
  setOnboarding(() => ({ consent: "sent" }));
  logActivity(`Texted ${getCare().onboarding.recipient.name} a link to share his health data`, true);
  // Mock: he accepts after a moment.
  setTimeout(() => setOnboarding((o) => ({ consent: "accepted", connected: { ...o.connected, watch: true } })), 2500);
}

export const connectZocdoc = () => setOnboarding((o) => ({ connected: { ...o.connected, zocdoc: true } }));

export function saveInsurance(reading: LabelReading) {
  setOnboarding((o) => ({ insurance: { plan: reading.plan || "Blue Shield PPO", memberId: reading.memberId || "" }, connected: { ...o.connected, insurance: true } }));
}

export const choosePharmacy = (store: Store) => setOnboarding((o) => ({ pharmacy: store, connected: { ...o.connected, pharmacy: true } }));

export const setDraft = (draft: LabelReading | null) => setOnboarding(() => ({ draft }));

export function confirmDraft(reading: LabelReading) {
  setOnboarding((o) => {
    if (reading.kind === "document") {
      const records = o.records ?? { source: "Photos you added", visitNotes: [], labs: [], allergies: [] };
      return { draft: null, records: { ...records, visitNotes: [{ date: reading.lastFilled, provider: reading.prescriber, summary: reading.summary ?? "" }, ...records.visitNotes] }, connected: { ...o.connected, records: true } };
    }
    return { draft: null, scanned: [...o.scanned.filter((m) => m.drug.toLowerCase() !== reading.drug.toLowerCase()), reading] };
  });
}

export async function connectRecords() {
  const records = await healthRecords.connect();
  setOnboarding((o) => ({ records, connected: { ...o.connected, records: true } }));
}

export function medFromReading(r: LabelReading): Med {
  const supplyDays = r.supplyDays ?? 30;
  const filled = r.lastFilled ? Date.parse(`${r.lastFilled}T12:00:00-08:00`) : DEMO_TODAY;
  const daysLeft = Math.max(0, Math.round(supplyDays - (DEMO_TODAY - filled) / 86_400_000));
  const base = lisinopril();
  return {
    ...base,
    id: `med_${r.drug.toLowerCase().replace(/\W+/g, "")}`,
    name: r.drug, strength: r.strength, directions: r.directions,
    schedule: /twice/i.test(r.directions) ? "Twice daily" : /once|daily|every day/i.test(r.directions) ? "Once daily" : "As directed",
    rxNumber: r.rxNumber.replace(/\D/g, "").slice(-4) || r.rxNumber, pharmacy: r.pharmacy || base.pharmacy, prescriber: r.prescriber,
    refillsLeft: r.refillsLeft, lastFilled: r.lastFilled, supplyDays, daysLeft,
    refill: { status: daysLeft <= 7 ? "due" : "none", method: "pickup", supplyDays: 30 },
  };
}

// Go to home: the scanned meds plus what Walgreens has on file, and the agent's first findings.
export function finishOnboarding() {
  const s = getCare();
  const meds = s.onboarding.scanned.filter((r) => r.drug).map(medFromReading);
  const home = demoHome({ ...s, meds });
  setCare(() => ({ ...home, onboarding: { ...home.onboarding, complete: true, draft: null } }));
  logActivity("Set up CareAgent", false);
}
