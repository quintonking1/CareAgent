import { getDb } from "@/db";
import { seedHomeDemo } from "@/db/seed";
import { resetServices } from "@/services";

export const dynamic = "force-dynamic";

// Demo only. { scope: "services" } clears the mock services' state (bookings, orders, stale watch).
// Without it, also wipes the agent's database and reseeds the home demo.
export async function POST(req: Request) {
  const { scope } = (await req.json().catch(() => ({}))) as { scope?: string };
  resetServices();
  if (scope !== "services") seedHomeDemo(getDb());
  return Response.json({ ok: true });
}
