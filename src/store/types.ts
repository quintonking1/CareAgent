import type { HealthRecords, LabelReading, RefillMethod, RxInfo, ScheduledNotification, Slot, Store, Vitals } from "@/services/types";

export type StepState = "done" | "work" | "todo";
export interface Step { label: string; state: StepState }

export interface Recipient { name: string; fullName: string; phone: string; address: string }

export interface Onboarding {
  complete: boolean;
  recipient: Recipient;
  consent: "none" | "sent" | "accepted";
  connected: { watch: boolean; insurance: boolean; zocdoc: boolean; pharmacy: boolean; records: boolean };
  insurance: { plan: string; memberId: string } | null;
  pharmacy: Store | null;
  records: HealthRecords | null;
  scanned: LabelReading[]; // confirmed by the user
  draft: LabelReading | null; // what the reader saw, waiting on "Is this right?"
}

export type RefillStatus = "none" | "due" | "sent" | "ready" | "picked_up";

export interface Med {
  id: string;
  name: string; // "Lisinopril"
  strength: string; // "10 mg"
  directions: string;
  schedule: string; // "Once daily"
  rxNumber: string;
  pharmacy: string;
  prescriber: string;
  refillsLeft: number | null;
  lastFilled: string; // YYYY-MM-DD
  supplyDays: number;
  daysLeft: number;
  refill: { status: RefillStatus; method: RefillMethod; supplyDays: 30 | 90; orderId?: string; readyAt?: string };
  isNew?: boolean;
}

export interface Appointment {
  id: string;
  providerId: string;
  providerName: string;
  shortName: string;
  specialty: string;
  startTime: string;
  appointmentId?: string;
  brief: "none" | "ready" | "marked";
  briefQuestions: string[];
  briefShared: string[]; // "text", "pdf", "print"
  onDadCalendar?: boolean;
  notes?: { text: string; newRx: string[]; savedAt: string };
}

export type CardAction =
  | { type: "open-booking" }
  | { type: "open-refill"; medId: string }
  | { type: "review-brief"; apptId: string }
  | { type: "open-notes"; apptId: string }
  | { type: "picked-up"; medId: string }
  | { type: "directions"; medId: string }
  | { type: "open-note-to-doctor" }
  | { type: "dismiss" };

export type NeedsYouCard =
  | { id: string; kind: "approval"; title: string; body: string; primary: { label: string; action: CardAction }; secondary?: { label: string; action: CardAction } }
  | { id: string; kind: "progress"; task: "booking" | "refill"; title: string; body: string }
  | { id: string; kind: "refill"; medId: string }
  | { id: string; kind: "track"; medId: string };

export interface ActivityEntry { id: string; title: string; at: string; approved: boolean }

export interface Alert { id: string; kind: "fall"; status: "active" | "resolved"; at: string; detail: string }

export interface BookingTask {
  status: "working" | "ready" | "error";
  steps: Step[];
  slots: Slot[];
  laterSlots: Slot[];
  prefs: { morningsOnly: boolean; nextWeekOnly: boolean; later: boolean };
  selectedSlotId: string | null;
  alsoDadCalendar: boolean;
  error?: string;
}

export interface RefillTask {
  medId: string;
  status: "working" | "ready" | "error";
  steps: Step[];
  rx: RxInfo | null;
  error?: string;
}

export interface CareData {
  version: 2;
  user: { name: string };
  onboarding: Onboarding;
  meds: Med[];
  appointments: Appointment[];
  needsYou: NeedsYouCard[];
  statusLine: string | null;
  headline: { override: string | null }; // e.g. "Dad's okay" after the fall check-in
  activityLog: ActivityEntry[];
  vitals: Vitals | null;
  alerts: Alert[];
  tasks: { booking: BookingTask | null; refill: RefillTask | null };
  notifications: ScheduledNotification[];
  banner: ScheduledNotification | null; // the notification currently showing
  noteDraft: { to: string; text: string; status: "drafting" | "ready" | "sent" } | null;
}
