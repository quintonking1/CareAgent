"use client";

import type {
  FallEvent, HealthRecordsService, LabelReaderService, LabelReading, WalgreensService, WearableService, ZocdocService,
} from "./types";

// Browser implementations of the service interfaces. Each call goes to /api/care/services, which
// picks the mock or real implementation on the server. The UI imports only from here.

export class ServiceError extends Error {}

async function call<T>(service: string, method: string, ...args: unknown[]): Promise<T> {
  const res = await fetch("/api/care/services", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ service, method, args }),
  });
  const body = (await res.json().catch(() => ({}))) as { result?: T; error?: string };
  if (!res.ok) throw new ServiceError(body.error ?? `${service}.${method} failed`);
  return body.result as T;
}

export const zocdoc: ZocdocService = {
  getProvider: (id) => call("zocdoc", "getProvider", id),
  searchAvailability: (id, range) => call("zocdoc", "searchAvailability", id, range),
  book: (slot) => call("zocdoc", "book", slot),
  cancel: (id) => call("zocdoc", "cancel", id),
};

export const walgreens: WalgreensService = {
  lookupRx: (rx) => call("walgreens", "lookupRx", rx),
  submitRefill: (rx, store, method, days) => call("walgreens", "submitRefill", rx, store, method, days),
  orderStatus: (id) => call("walgreens", "orderStatus", id),
  searchStores: (near) => call("walgreens", "searchStores", near),
};

const fallListeners = new Set<(e: FallEvent) => void>();
export const wearable: WearableService = {
  getVitals: () => call("wearable", "getVitals"),
  setStale: (stale) => call("wearable", "setStale", stale),
  onFall(listener) {
    fallListeners.add(listener);
    return () => { fallListeners.delete(listener); };
  },
  async simulateFall() {
    const e = await call<FallEvent>("wearable", "simulateFall");
    for (const l of fallListeners) l(e);
    return e;
  },
};

export const healthRecords: HealthRecordsService = { connect: () => call("healthRecords", "connect") };

export const labelReader: Pick<LabelReaderService, "read"> = {
  read: (image, kind) => call<LabelReading>("labelReader", "read", image, kind),
};
