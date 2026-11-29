import type { OrderStatus, RefillMethod, RefillSubmission, RxInfo, Store, WalgreensService } from "../types";
import { mockDelay } from "./delay";

// Mock shaped like the Walgreens Rx API. The real API refills an existing Rx by number and returns a
// landingUrl for a checkout WebView, whose callback reports done, cancel, back or error. It does not
// return refills left, copay or order status: those fields here are demo data.

export const STORES: Store[] = [
  { id: "wag_folsom", name: "Walgreens Folsom Blvd", address: "3160 Folsom Blvd, Sacramento", distanceMi: 0.8, hours: "Open until 9 PM" },
  { id: "wag_jstreet", name: "Walgreens J Street", address: "2700 J St, Sacramento", distanceMi: 1.6, hours: "Open 24 hours" },
  { id: "wag_howe", name: "Walgreens Howe Ave", address: "1501 Howe Ave, Sacramento", distanceMi: 2.9, hours: "Open until 10 PM" },
];

const RX: Record<string, Omit<RxInfo, "store"> & { storeId: string }> = {
  "4471": {
    rxNumber: "4471", drug: "Lisinopril", strength: "10 mg", directions: "Take 1 tablet by mouth once daily",
    prescriber: "Dr. Anita Patel", storeId: "wag_folsom", refillsLeft: 2, copay: "$4.00", supplyDays: 30, demoOnly: true,
  },
};

export class MockWalgreens implements WalgreensService {
  private orders = new Map<string, { method: RefillMethod; at: number }>();

  async lookupRx(rxNumber: string): Promise<RxInfo> {
    await mockDelay(900, 1400);
    const rx = RX[rxNumber.replace(/\D/g, "").slice(-4)];
    if (!rx) throw new Error(`No Walgreens prescription ending ${rxNumber}`);
    const { storeId, ...rest } = rx;
    return { ...rest, store: STORES.find((s) => s.id === storeId)! };
  }

  async submitRefill(rxNumber: string, storeId: string, method: RefillMethod, supplyDays: 30 | 90 = 30): Promise<RefillSubmission> {
    const rx = await this.lookupRx(rxNumber);
    if (!STORES.some((s) => s.id === storeId)) throw new Error("Only Walgreens stores are supported");
    if (rx.refillsLeft < 1) throw new Error("No refills left. The prescriber has to send a new prescription.");
    const orderId = `wag_ord_${rx.rxNumber}_${this.orders.size + 1}`;
    this.orders.set(orderId, { method, at: Date.now() });
    return {
      orderId,
      landingUrl: `https://www.walgreens.com/rx/refill/checkout?rx=${rx.rxNumber}&store=${storeId}&method=${method}&days=${supplyDays}`,
      callback: "done", // the mock checkout always completes
    };
  }

  // Fake timeline: sent right away, being filled, then ready for pickup (or delivered) Wednesday.
  async orderStatus(orderId: string): Promise<OrderStatus> {
    const o = this.orders.get(orderId) ?? { method: "pickup" as const, at: Date.now() };
    const last = o.method === "pickup" ? { stage: "ready" as const, label: "Ready for pickup" } : { stage: "delivered" as const, label: "Delivered to Dad's home" };
    return {
      orderId,
      stage: "being_filled",
      timeline: [
        { stage: "sent", label: "Sent to Walgreens", at: new Date(o.at).toISOString() },
        { stage: "being_filled", label: "Being filled", at: null },
        { ...last, at: null },
      ],
    };
  }

  async searchStores(near: string): Promise<Store[]> {
    await mockDelay(400, 700);
    void near;
    return STORES;
  }
}
