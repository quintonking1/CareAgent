"use client";

import { heIsOkay } from "@/store/actions";
import { useCare } from "@/store/care-store";
import { recipientName } from "@/store/selectors";
import { timeLabel } from "@/lib/format";

// Urgent fall alert. Interrupts any screen; the only screen allowed to override the home layout.
export function FallTakeover() {
  const alert = useCare((s) => s.alerts.find((a) => a.kind === "fall" && a.status === "active"));
  const s = useCare();
  if (!alert) return null;
  const name = recipientName(s);
  const r = s.onboarding.recipient;
  const allergies = s.onboarding.records?.allergies ?? ["penicillin"];
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="fall-h" aria-describedby="fall-d"
      className="font-care fixed inset-0 z-[100] overflow-y-auto bg-[#9E2215] text-white">
      <div className="mx-auto flex min-h-full max-w-[430px] flex-col px-5 py-7">
        <p className="text-[13px] font-bold text-[#FFE1DA]">CareAgent, {timeLabel(alert.at)}</p>
        <div aria-hidden className="mt-14 flex size-[76px] items-center justify-center rounded-full bg-white/15">
          <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4 2.5 20h19Z" /><path d="M12 10v4M12 17v.01" /></svg>
        </div>
        <h1 id="fall-h" className="mt-6 text-[34px] font-bold leading-[1.1] tracking-[-0.8px]">{name} may have fallen</h1>
        <p id="fall-d" className="mt-3 text-[17px] leading-[1.45] text-[#FFE1DA]">{alert.detail}</p>
        <div className="mt-5 rounded-2xl bg-black/20 px-4 py-3.5 text-sm leading-normal">
          <p className="font-bold">{r.address}</p>
          <p className="mt-0.5 text-[#FFE1DA]">Allergic to {allergies.join(", ").toLowerCase()}.</p>
          <p className="mt-0.5 text-[#FFE1DA]">Takes {s.meds.map((m) => m.name).join(", ") || "no listed medications"}.</p>
        </div>
        <div className="min-h-8 flex-1" />
        <div className="flex flex-col gap-3">
          <a href="tel:911" className="flex min-h-16 items-center justify-center rounded-[18px] bg-white text-xl font-bold text-[#9E2215]">Call 911</a>
          <a href={`tel:${r.phone}`} className="flex min-h-[60px] items-center justify-center rounded-[18px] border-2 border-white text-lg font-bold">Call {name}</a>
          <button type="button" onClick={heIsOkay} className="min-h-12 text-[15px] font-semibold text-[#FFE1DA] underline">He&apos;s okay, I talked to him</button>
        </div>
      </div>
    </div>
  );
}
