import { getServices } from "@/services";
import { rememberLabelImage } from "@/services/last-image";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// One endpoint for the browser's service calls: { service, method, args }. Only the methods listed
// here can be called. The browser never learns whether it's talking to a mock or a real service.
const ALLOWED: Record<string, string[]> = {
  zocdoc: ["getProvider", "searchAvailability", "book", "cancel"],
  walgreens: ["lookupRx", "submitRefill", "orderStatus", "searchStores"],
  wearable: ["getVitals", "setStale", "simulateFall"],
  healthRecords: ["connect"],
  labelReader: ["read"],
};

export async function POST(req: Request) {
  const { service, method, args = [] } = (await req.json()) as { service?: string; method?: string; args?: unknown[] };
  if (!service || !method || !ALLOWED[service]?.includes(method) || !Array.isArray(args)) {
    return Response.json({ error: "unknown service call" }, { status: 400 });
  }
  const target = (getServices() as unknown as Record<string, unknown>)[service] as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
  if (service === "labelReader") rememberLabelImage(args[0] as Parameters<typeof rememberLabelImage>[0]);
  try {
    const result = await target[method](...args);
    return Response.json({ result: result ?? null });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 422 });
  }
}
