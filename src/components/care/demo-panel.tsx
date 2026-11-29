"use client";

import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { wearable } from "@/services/client";
import { fireNotification, refreshVitals, setWatchStale, startBooking, startRefill } from "@/store/actions";
import { getCare, useCare } from "@/store/care-store";
import { DEMO_STATES } from "@/store/demo-states";
import { freshInstall } from "@/store/seed";

// Hidden demo controls: long press the logo, or open any page with ?demo. Not part of the product.
export function DemoPanel() {
  const open = useCare((s) => s.ui.demoOpen);
  const stale = useCare((s) => s.vitals?.stale ?? false);
  const router = useRouter();
  const close = () => useCare.setState((s) => ({ ui: { ...s.ui, demoOpen: false } }));
  const groups = [...new Set(DEMO_STATES.map((d) => d.group))];

  async function jump(id: string) {
    const d = DEMO_STATES.find((x) => x.id === id)!;
    await fetch("/api/care/reset", { method: "POST", body: JSON.stringify({ scope: id === "fresh" ? "all" : "services" }) });
    useCare.setState((s) => ({ ...freshInstall(), ...d.build(), ui: { ...s.ui, sheet: d.sheet ?? null, demoOpen: false } }));
    await refreshVitals();
    if (d.startTask === "booking") startBooking({ restart: true });
    if (d.startTask === "refill") startRefill("med_lisinopril", { restart: true });
    router.push(d.route ?? "/");
  }

  async function firePostVisit() {
    let n = getCare().notifications.find((x) => x.id.startsWith("postvisit:"));
    if (!n) { await jump("brief-marked"); n = getCare().notifications.find((x) => x.id.startsWith("postvisit:")); }
    if (n) fireNotification(n.id);
    close();
    router.push("/");
  }

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-black/30" />
        <Dialog.Content aria-describedby={undefined} className="font-care fixed inset-x-0 bottom-0 top-10 z-[90] mx-auto flex max-w-[430px] flex-col rounded-t-[28px] bg-white text-ink shadow-sheet outline-none">
          <div className="flex items-center justify-between px-5 pt-4">
            <Dialog.Title className="text-lg font-bold">Demo panel</Dialog.Title>
            <Dialog.Close aria-label="Close" className="flex size-11 items-center justify-center rounded-full bg-soft"><X className="size-4" /></Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-5 pb-8 pt-3">
            <div className="grid grid-cols-2 gap-2">
              <PanelButton onClick={() => jump("fresh")}>Reset to fresh install</PanelButton>
              <PanelButton onClick={async () => { close(); await wearable.simulateFall(); }}>Fire fall alert</PanelButton>
              <PanelButton onClick={firePostVisit}>Fire post-visit notification</PanelButton>
              <PanelButton onClick={async () => { await setWatchStale(!stale); toast(stale ? "Watch data is fresh again." : "Watch data is now stale."); }}>
                {stale ? "Make watch data fresh" : "Make watch data stale"}
              </PanelButton>
            </div>
            {groups.map((g) => (
              <section key={g} className="mt-5">
                <h2 className="mb-1 text-[13px] font-bold text-ink-body">{g}</h2>
                <ul>
                  {DEMO_STATES.filter((d) => d.group === g).map((d) => (
                    <li key={d.id}>
                      <button type="button" onClick={() => jump(d.id)} className="flex min-h-11 w-full items-center rounded-lg px-2 text-left text-[15px] hover:bg-soft">{d.label}</button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PanelButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="min-h-14 rounded-xl border border-line-strong px-3 text-left text-sm font-semibold hover:bg-soft">{children}</button>;
}
