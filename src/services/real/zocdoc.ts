import type { Booking, DateRange, Provider, Slot, ZocdocService } from "../types";
import { NotConfiguredError } from "./not-configured";

// Zocdoc Partner API. Needs partner approval and ZOCDOC_API_KEY; not wired up yet.
export class RealZocdoc implements ZocdocService {
  async getProvider(_id: string): Promise<Provider> { throw new NotConfiguredError("Zocdoc"); }
  async searchAvailability(_id: string, _range: DateRange): Promise<Slot[]> { throw new NotConfiguredError("Zocdoc"); }
  async book(_slot: Slot): Promise<Booking> { throw new NotConfiguredError("Zocdoc"); }
  async cancel(_id: string): Promise<void> { throw new NotConfiguredError("Zocdoc"); }
}
