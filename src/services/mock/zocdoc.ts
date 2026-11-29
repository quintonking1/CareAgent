import type { Booking, DateRange, Provider, Slot, ZocdocService } from "../types";
import { mockDelay } from "./delay";

// Mock of the Zocdoc Partner API: provider directory, availability, booking -> appointment_id.

export const PROVIDERS: Provider[] = [
  { id: "zd_cardio_001", name: "Dr. Marcus Lee", shortName: "Dr. Lee", specialty: "Cardiology", address: "5151 F St, Sacramento, CA", phone: "5550100100", acceptedInsurance: ["Blue Shield PPO", "Medicare"] },
  { id: "zd_pcp_001", name: "Dr. Anita Patel", shortName: "Dr. Patel", specialty: "Primary care", address: "2801 K St, Suite 200, Sacramento, CA", phone: "5550100300", acceptedInsurance: ["Blue Shield PPO", "Aetna PPO", "Medicare"] },
];

const PLAN = "Blue Shield PPO";
const slot = (id: string, start: string, end: string): Slot => ({ id, providerId: "zd_cardio_001", startTime: start, endTime: end, visitType: "in_person", inNetwork: true, plan: PLAN });

const LEE_SLOTS: Slot[] = [
  slot("zd_slot_1203_1000", "2026-12-03T10:00:00-08:00", "2026-12-03T10:40:00-08:00"),
  slot("zd_slot_1204_0830", "2026-12-04T08:30:00-08:00", "2026-12-04T09:10:00-08:00"),
  slot("zd_slot_1208_1415", "2026-12-08T14:15:00-08:00", "2026-12-08T14:55:00-08:00"),
];
const LEE_LATER: Slot[] = [
  slot("zd_slot_1210_0900", "2026-12-10T09:00:00-08:00", "2026-12-10T09:40:00-08:00"),
  slot("zd_slot_1214_1530", "2026-12-14T15:30:00-08:00", "2026-12-14T16:10:00-08:00"),
];

export class MockZocdoc implements ZocdocService {
  private booked = new Set<string>();
  private appointments = new Map<string, string>(); // appointment id -> slot id

  async getProvider(providerId: string) {
    const p = PROVIDERS.find((x) => x.id === providerId);
    if (!p) throw new Error(`Unknown provider ${providerId}`);
    return p;
  }

  // Zocdoc returns a window of up to 30 days, at most 150 days out.
  async searchAvailability(providerId: string, range: DateRange) {
    await this.getProvider(providerId);
    const days = (Date.parse(range.to) - Date.parse(range.from)) / 86_400_000;
    if (days > 30) throw new Error("Zocdoc searches at most 30 days at a time");
    await mockDelay(1200, 1800);
    if (providerId !== "zd_cardio_001") return [];
    return [...LEE_SLOTS, ...LEE_LATER]
      .filter((s) => s.startTime.slice(0, 10) >= range.from && s.startTime.slice(0, 10) <= range.to)
      .filter((s) => !this.booked.has(s.id));
  }

  async book(s: Slot): Promise<Booking> {
    const provider = await this.getProvider(s.providerId);
    if (!s.inNetwork) throw new Error(`${provider.name} is not in network for ${s.plan}`);
    if (this.booked.has(s.id)) throw new Error("That time was just taken");
    await mockDelay(800, 1200);
    this.booked.add(s.id);
    const appointmentId = `zd_appt_${s.id.slice(8)}`;
    this.appointments.set(appointmentId, s.id);
    return { appointmentId, status: "confirmed", slot: s, provider };
  }

  async cancel(appointmentId: string) {
    const slotId = this.appointments.get(appointmentId);
    if (slotId) this.booked.delete(slotId);
    this.appointments.delete(appointmentId);
  }
}
