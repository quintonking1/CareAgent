import type { OrderStatus, RefillMethod, RefillSubmission, RxInfo, Store, WalgreensService } from "../types";
import { NotConfiguredError } from "./not-configured";

// Walgreens Rx API. submitRefill would return the real landingUrl for the checkout WebView; lookupRx,
// orderStatus and searchStores need data the Rx API doesn't expose. Not wired up yet.
export class RealWalgreens implements WalgreensService {
  async lookupRx(_rx: string): Promise<RxInfo> { throw new NotConfiguredError("Walgreens"); }
  async submitRefill(_rx: string, _store: string, _m: RefillMethod): Promise<RefillSubmission> { throw new NotConfiguredError("Walgreens"); }
  async orderStatus(_id: string): Promise<OrderStatus> { throw new NotConfiguredError("Walgreens"); }
  async searchStores(_near: string): Promise<Store[]> { throw new NotConfiguredError("Walgreens"); }
}
