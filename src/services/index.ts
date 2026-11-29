import { MockHealthRecords } from "./mock/health-records";
import { MockLabelReader } from "./mock/label-reader";
import { MockWalgreens } from "./mock/walgreens";
import { MockWearable } from "./mock/wearable";
import { MockZocdoc } from "./mock/zocdoc";
import { ClaudeLabelReader } from "./real/label-reader";
import { NotConfiguredError } from "./real/not-configured";
import { RealWalgreens } from "./real/walgreens";
import { RealZocdoc } from "./real/zocdoc";
import type { HealthRecordsService, LabelReaderService, WalgreensService, WearableService, ZocdocService } from "./types";

// Picks mock or real implementations. CAREAGENT_MOCKS defaults to true; set it to "false" for real
// services. The label reader is real whenever ANTHROPIC_API_KEY is set. Instances live on globalThis
// so mock state (bookings, orders, stale watch) survives dev hot reloads.

export interface Services {
  zocdoc: ZocdocService;
  walgreens: WalgreensService;
  wearable: WearableService;
  healthRecords: HealthRecordsService;
  labelReader: LabelReaderService;
  mocks: boolean;
}

export const mocksEnabled = () => process.env.CAREAGENT_MOCKS !== "false";

const g = globalThis as unknown as { __careServices?: Services };

export function getServices(): Services {
  if (g.__careServices) return g.__careServices;
  const mocks = mocksEnabled();
  const unavailable = (name: string) => () => { throw new NotConfiguredError(name); };
  g.__careServices = {
    mocks,
    zocdoc: mocks ? new MockZocdoc() : new RealZocdoc(),
    walgreens: mocks ? new MockWalgreens() : new RealWalgreens(),
    wearable: mocks ? new MockWearable() : { getVitals: unavailable("Apple Watch"), setStale: unavailable("Apple Watch"), onFall: () => () => {}, simulateFall: unavailable("Apple Watch") },
    healthRecords: mocks ? new MockHealthRecords() : { connect: unavailable("Health records") },
    labelReader: process.env.ANTHROPIC_API_KEY ? new ClaudeLabelReader() : new MockLabelReader(),
  };
  return g.__careServices;
}

// Tests and the demo reset start from a clean slate.
export function resetServices() {
  g.__careServices = undefined;
}
