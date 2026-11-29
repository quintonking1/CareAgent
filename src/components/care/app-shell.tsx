"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { wearable } from "@/services/client";
import { fallDetected, refreshVitals, startBooking, startRefill, tick } from "@/store/actions";
import { getCare, setUi, useCare } from "@/store/care-store";
import { DemoPanel } from "./demo-panel";
import { FallTakeover } from "./fall-takeover";
import { NotificationBanner } from "./notification-banner";
import { SheetHost } from "./sheets";

// Wraps every page: loads the saved store, keeps running tasks going after a refresh, fires due
// notifications, listens for falls, and hosts the sheet, the fall takeover and the demo panel.
export function AppShell({ children }: { children: React.ReactNode }) {
  const hydrated = useCare((s) => s.ui.hydrated);
  const complete = useCare((s) => s.onboarding.complete);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    let alive = true;
    Promise.resolve(useCare.persist.rehydrate()).then(() => {
      if (!alive) return;
      setUi({ hydrated: true });
      const { tasks } = getCare();
      if (tasks.booking?.status === "working") startBooking({ restart: true });
      if (tasks.refill?.status === "working") startRefill(tasks.refill.medId, { restart: true });
      refreshVitals();
    });
    const timer = setInterval(() => tick(), 2000);
    const off = wearable.onFall(fallDetected);
    return () => { alive = false; clearInterval(timer); off(); };
  }, []);

  useEffect(() => {
    if (hydrated && !complete && !pathname.startsWith("/onboarding")) router.replace("/onboarding/1");
  }, [hydrated, complete, pathname, router]);

  return (
    <div className="font-care relative min-h-svh bg-white text-ink">
      <div className="mx-auto max-w-[430px]">{hydrated ? children : <p className="sr-only" role="status">Loading</p>}</div>
      {hydrated && (
        <>
          <SheetHost />
          <NotificationBanner />
          <FallTakeover />
          <DemoPanel />
          <Suspense><DemoFlag /></Suspense>
        </>
      )}
    </div>
  );
}

// ?demo in the URL opens the demo panel.
function DemoFlag() {
  const params = useSearchParams();
  useEffect(() => { if (params.has("demo")) setUi({ demoOpen: true }); }, [params]);
  return null;
}
