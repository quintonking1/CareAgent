import { afterEach, describe, expect, it } from "vitest";
import { getServices, resetServices } from "@/services";
import { MockHealthRecords } from "@/services/mock/health-records";
import { MOCK_LABEL, MockLabelReader } from "@/services/mock/label-reader";
import { MockWalgreens } from "@/services/mock/walgreens";
import { MockWearable, mockVitals } from "@/services/mock/wearable";
import { MockZocdoc } from "@/services/mock/zocdoc";
import { NotConfiguredError } from "@/services/real/not-configured";

const range = { from: "2026-11-30", to: "2026-12-29" };

describe("MockZocdoc", () => {
  it("returns Dr. Lee's three in-network times first", async () => {
    const slots = await new MockZocdoc().searchAvailability("zd_cardio_001", range);
    expect(slots.slice(0, 3).map((s) => s.startTime)).toEqual(["2026-12-03T10:00:00-08:00", "2026-12-04T08:30:00-08:00", "2026-12-08T14:15:00-08:00"]);
    expect(slots.every((s) => s.inNetwork && s.plan === "Blue Shield PPO")).toBe(true);
  });

  it("books a slot, returns an appointment_id, and takes it off the list", async () => {
    const z = new MockZocdoc();
    const [slot] = await z.searchAvailability("zd_cardio_001", range);
    const booking = await z.book(slot);
    expect(booking.appointmentId).toMatch(/^zd_appt_/);
    expect((await z.searchAvailability("zd_cardio_001", range)).map((s) => s.id)).not.toContain(slot.id);
    await expect(z.book(slot)).rejects.toThrow(/taken/);
  });

  it("cancels a booking and frees the slot (Change time)", async () => {
    const z = new MockZocdoc();
    const [slot] = await z.searchAvailability("zd_cardio_001", range);
    const { appointmentId } = await z.book(slot);
    await z.cancel(appointmentId);
    expect((await z.searchAvailability("zd_cardio_001", range)).map((s) => s.id)).toContain(slot.id);
  });

  it("enforces Zocdoc's 30-day search window", async () => {
    await expect(new MockZocdoc().searchAvailability("zd_cardio_001", { from: "2026-11-30", to: "2027-01-30" })).rejects.toThrow(/30 days/);
  });
});

describe("MockWalgreens", () => {
  it("looks up an Rx with demo-only refills, copay and supply", async () => {
    const rx = await new MockWalgreens().lookupRx("4471");
    expect(rx).toMatchObject({ drug: "Lisinopril", strength: "10 mg", refillsLeft: 2, copay: "$4.00", supplyDays: 30, demoOnly: true });
    expect(rx.store.name).toBe("Walgreens Folsom Blvd");
  });

  it("submits a refill: landingUrl plus a callback status, then a fake order timeline", async () => {
    const w = new MockWalgreens();
    const sub = await w.submitRefill("4471", "wag_folsom", "pickup");
    expect(sub.landingUrl).toContain("rx=4471");
    expect(["done", "cancel", "back", "error"]).toContain(sub.callback);
    const status = await w.orderStatus(sub.orderId);
    expect(status.timeline.map((t) => t.stage)).toEqual(["sent", "being_filled", "ready"]);
  });

  it("finds three Walgreens stores and refuses other pharmacies", async () => {
    const w = new MockWalgreens();
    const stores = await w.searchStores("418 Alder Lane");
    expect(stores.map((s) => [s.name, s.distanceMi])).toEqual([["Walgreens Folsom Blvd", 0.8], ["Walgreens J Street", 1.6], ["Walgreens Howe Ave", 2.9]]);
    await expect(w.submitRefill("4471", "cvs_123", "pickup")).rejects.toThrow(/Only Walgreens/);
    await expect(w.lookupRx("9999")).rejects.toThrow();
  });
});

describe("MockWearable", () => {
  it("shows resting HR rising from 64 to 72 over 5 days, and the other vitals", async () => {
    const v = await new MockWearable().getVitals();
    expect(v.restingHr.last30.slice(-6)).toEqual([64, 66, 68, 70, 71, 72]);
    expect(v.restingHr).toMatchObject({ today: 72, usual: 64 });
    expect([v.sleepHours.value, v.spo2.value, v.spo2.usual, v.steps.value]).toEqual([7.1, 96, 97, 4820]);
    expect(v.stale).toBe(false);
  });

  it("goes stale and emits a fall", async () => {
    const w = new MockWearable();
    await w.setStale(true);
    expect((await w.getVitals()).stale).toBe(true);
    expect(Date.parse(mockVitals(true).lastSync)).toBeLessThan(Date.now() - 24 * 3600_000);
    const seen: string[] = [];
    const off = w.onFall((e) => seen.push(e.detail));
    await w.simulateFall();
    off();
    await w.simulateFall();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatch(/hard fall/);
  });
});

describe("MockHealthRecords and MockLabelReader", () => {
  it("connects records with visit notes, labs and the penicillin allergy", async () => {
    const r = await new MockHealthRecords().connect();
    expect(r.allergies).toEqual(["Penicillin"]);
    expect(r.visitNotes.length).toBeGreaterThan(0);
    expect(r.labs.length).toBeGreaterThan(0);
  });

  it("reads a pill bottle, a document and an insurance card", async () => {
    const reader = new MockLabelReader();
    const img = { data: "", mediaType: "image/jpeg" as const };
    expect(await reader.read(img, "pill_bottle")).toEqual(MOCK_LABEL);
    expect(MOCK_LABEL).toMatchObject({ drug: "Lisinopril", strength: "10 mg", rxNumber: "4471", pharmacy: "Walgreens Folsom Blvd", prescriber: "Dr. Anita Patel", refillsLeft: 2, lastFilled: "2026-10-29", supplyDays: 30 });
    expect((await reader.read(img, "document")).summary).toBeTruthy();
    expect((await reader.read(img, "insurance_card")).plan).toBe("Blue Shield PPO");
  });
});

describe("getServices", () => {
  afterEach(() => { delete process.env.CAREAGENT_MOCKS; delete process.env.ANTHROPIC_API_KEY; resetServices(); });

  it("uses mocks by default", () => {
    resetServices();
    const s = getServices();
    expect(s.mocks).toBe(true);
    expect(s.labelReader.mode).toBe("mock");
  });

  it("uses real services when CAREAGENT_MOCKS=false, which fail loudly until connected", async () => {
    process.env.CAREAGENT_MOCKS = "false";
    resetServices();
    const s = getServices();
    expect(s.mocks).toBe(false);
    await expect(s.zocdoc.searchAvailability("zd_cardio_001", range)).rejects.toThrow(NotConfiguredError);
    await expect(s.walgreens.lookupRx("4471")).rejects.toThrow(NotConfiguredError);
  });

  it("reads labels with Claude when ANTHROPIC_API_KEY is set", () => {
    process.env.ANTHROPIC_API_KEY = "test-key";
    resetServices();
    expect(getServices().labelReader.mode).toBe("real");
  });
});
