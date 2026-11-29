// Service interfaces. The UI and the agent talk to these, never to a concrete mock or real class.
// Pure types only, so both the server (src/services/index.ts) and the browser (src/services/client.ts)
// can import them.

export interface DateRange { from: string; to: string } // YYYY-MM-DD

export interface Slot {
  id: string;
  providerId: string;
  startTime: string; // ISO with offset, America/Los_Angeles
  endTime: string;
  visitType: "in_person" | "video";
  inNetwork: boolean;
  plan: string;
}

export interface Provider {
  id: string;
  name: string;
  shortName: string;
  specialty: string;
  address: string;
  phone: string;
  acceptedInsurance: string[];
}

export interface Booking { appointmentId: string; status: "confirmed"; slot: Slot; provider: Provider }

export interface ZocdocService {
  getProvider(providerId: string): Promise<Provider>;
  searchAvailability(providerId: string, range: DateRange): Promise<Slot[]>;
  book(slot: Slot): Promise<Booking>;
  cancel(appointmentId: string): Promise<void>;
}

export interface RxInfo {
  rxNumber: string;
  drug: string;
  strength: string;
  directions: string;
  prescriber: string;
  store: Store;
  // Not in the real Walgreens Rx API. Demo data only.
  refillsLeft: number;
  copay: string;
  supplyDays: 30 | 90;
  demoOnly: true;
}

export interface Store { id: string; name: string; address: string; distanceMi: number; hours: string }

export type RefillMethod = "pickup" | "delivery";
export type CallbackStatus = "done" | "cancel" | "back" | "error";

export interface RefillSubmission {
  orderId: string;
  landingUrl: string;
  callback: CallbackStatus; // how checkout in the WebView ended
}

export type OrderStage = "sent" | "being_filled" | "ready" | "delivered";
export interface OrderStatus { orderId: string; stage: OrderStage; timeline: { stage: OrderStage; label: string; at: string | null }[] }

export interface WalgreensService {
  lookupRx(rxNumber: string): Promise<RxInfo>;
  submitRefill(rxNumber: string, storeId: string, method: RefillMethod, supplyDays?: 30 | 90): Promise<RefillSubmission>;
  orderStatus(orderId: string): Promise<OrderStatus>;
  searchStores(near: string): Promise<Store[]>;
}

export interface Vitals {
  restingHr: { today: number; usual: number; last14: number[]; last30: number[]; daysAbove70: number; riseStarted: string };
  sleepHours: { value: number; usual: number; week: number[] };
  spo2: { value: number; usual: number; week: number[] };
  steps: { value: number; usual: number; week: number[] };
  lastSync: string; // ISO
  stale: boolean;
}

export interface FallEvent { id: string; at: string; detail: string }

export interface WearableService {
  getVitals(): Promise<Vitals>;
  setStale(stale: boolean): Promise<void>;
  // Real watches push falls; the mock emits one when simulateFall is called.
  onFall(listener: (e: FallEvent) => void): () => void;
  simulateFall(): Promise<FallEvent>;
}

export interface HealthRecords {
  source: string;
  visitNotes: { date: string; provider: string; summary: string }[];
  labs: { date: string; name: string; value: string; flag?: "high" | "low" }[];
  allergies: string[];
}

export interface HealthRecordsService { connect(): Promise<HealthRecords> }

export interface LabelReading {
  kind: "pill_bottle" | "document" | "insurance_card";
  drug: string;
  strength: string;
  directions: string;
  rxNumber: string;
  pharmacy: string;
  prescriber: string;
  refillsLeft: number | null;
  lastFilled: string;
  supplyDays: number | null;
  // For documents (visit summaries): a short plain summary.
  summary?: string;
  // For insurance cards.
  plan?: string;
  memberId?: string;
}

export interface LabelReaderService {
  read(image: { data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" }, kind: LabelReading["kind"]): Promise<LabelReading>;
  readonly mode: "real" | "mock";
}

export interface ScheduledNotification { id: string; title: string; body: string; fireAt: string; href: string; fired: boolean }

export interface NotificationService {
  schedule(n: Omit<ScheduledNotification, "fired">): void;
  fireNow(id: string): void;
  cancel(id: string): void;
}
