import type { FallEvent, Vitals, WearableService } from "../types";

// Mock Apple Watch data shared from Dad's Health app.
const HR_30 = [64, 63, 65, 64, 62, 64, 65, 63, 64, 66, 64, 63, 65, 64, 63, 64, 65, 64, 63, 65, 64, 66, 64, 65, 64, 66, 68, 70, 71, 72];

export function mockVitals(stale: boolean, now = new Date()): Vitals {
  const lastSync = stale ? lastTuesday(now) : new Date(now.getTime() - 2 * 3600_000);
  return {
    restingHr: { today: 72, usual: 64, last14: HR_30.slice(-14), last30: HR_30, daysAbove70: HR_30.filter((v) => v >= 70).length, riseStarted: "Nov 24" },
    sleepHours: { value: 7.1, usual: 7.0, week: [6.8, 7.2, 7.0, 6.9, 7.3, 7.1, 7.1] },
    spo2: { value: 96, usual: 97, week: [97, 96, 97, 98, 97, 96, 96] },
    steps: { value: 4820, usual: 5100, week: [5200, 4900, 5300, 5050, 4700, 4950, 4820] },
    lastSync: lastSync.toISOString(),
    stale,
  };
}

function lastTuesday(now: Date) {
  const d = new Date(now);
  d.setDate(d.getDate() - ((d.getDay() + 7 - 2) % 7 || 7));
  d.setHours(18, 5, 0, 0);
  return d;
}

export class MockWearable implements WearableService {
  private stale = false;
  private listeners = new Set<(e: FallEvent) => void>();

  async getVitals() { return mockVitals(this.stale); }
  async setStale(stale: boolean) { this.stale = stale; }

  onFall(listener: (e: FallEvent) => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  async simulateFall() {
    const e: FallEvent = { id: `fall_${Date.now()}`, at: new Date().toISOString(), detail: "His Apple Watch detected a hard fall and no movement for 2 minutes. He didn't respond to the watch." };
    for (const l of this.listeners) l(e);
    return e;
  }
}
