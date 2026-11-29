"use client";

import { useRouter } from "next/navigation";
import { approveRefill, setRefillMethod } from "@/store/actions";
import { useCare } from "@/store/care-store";
import type { CardAction, NeedsYouCard as Card } from "@/store/types";
import { DoneDot, PrimaryButton, ProgressSteps, RadioRow, SecondaryButton, Spinner, TodoDot } from "./ui";

const card = "rounded-[20px] border border-line bg-white p-4 shadow-card";

// Needs you card. Kinds: approval (title, one line, primary + Not now), progress (the agent is
// working; steps come live from the running task), refill (approve in place) and track (an order).
export function NeedsYouCard({ data, onAction }: { data: Card; onAction: (a: CardAction, cardId: string) => void }) {
  if (data.kind === "approval") {
    return (
      <article className={card} aria-labelledby={`${data.id}-t`}>
        <h3 id={`${data.id}-t`} className="text-lg font-bold leading-tight">{data.title}</h3>
        <p className="mt-1 text-sm leading-snug text-ink-2">{data.body}</p>
        <div className="mt-4 flex gap-2">
          <PrimaryButton className="flex-1" onClick={() => onAction(data.primary.action, data.id)}>{data.primary.label}</PrimaryButton>
          {data.secondary && <SecondaryButton className="flex-1" onClick={() => onAction(data.secondary!.action, data.id)}>{data.secondary.label}</SecondaryButton>}
        </div>
      </article>
    );
  }
  if (data.kind === "progress") return <ProgressCard data={data} onAction={onAction} />;
  if (data.kind === "track") return <TrackCard medId={data.medId} />;
  return <RefillCard medId={data.medId} />;
}

function ProgressCard({ data, onAction }: { data: Extract<Card, { kind: "progress" }>; onAction: (a: CardAction, id: string) => void }) {
  const task = useCare((s) => (data.task === "booking" ? s.tasks.booking : s.tasks.refill));
  const action: CardAction = data.task === "booking" ? { type: "open-booking" } : { type: "open-refill", medId: (task && "medId" in task ? task.medId : "") };
  return (
    <button type="button" onClick={() => onAction(action, data.id)} className={`${card} block w-full text-left`}>
      <h3 className="text-lg font-bold leading-tight">{data.title}</h3>
      <p className="mt-1 text-sm text-ink-2">{data.body}</p>
      {task && <ProgressSteps steps={task.steps} className="mt-4" />}
      {task?.status === "error" && <p className="mt-3 text-sm font-semibold text-coral">{task.error}. Tap to try again.</p>}
    </button>
  );
}

function TrackCard({ medId }: { medId: string }) {
  const med = useCare((s) => s.meds.find((m) => m.id === medId));
  if (!med) return null;
  const pickup = med.refill.method === "pickup";
  const steps = [
    { label: "Sent to Walgreens", sub: "Just now", state: "done" as const },
    { label: "Being filled", sub: med.pharmacy, state: "work" as const },
    { label: pickup ? "Ready for pickup" : "Delivered to Dad's home", sub: pickup ? "Expected Wed" : "Expected Thu", state: "todo" as const },
  ];
  return (
    <article className={card}>
      <h3 className="text-lg font-bold">{med.name} at Walgreens</h3>
      <ol className="mt-4 flex flex-col gap-4">
        {steps.map((s) => (
          <li key={s.label} className="flex items-start gap-3">
            {s.state === "done" ? <DoneDot /> : s.state === "work" ? <Spinner /> : <TodoDot />}
            <span>
              <span className={`block text-[15px] ${s.state === "work" ? "font-bold" : "font-medium"} ${s.state === "todo" ? "text-ink-2" : ""}`}>{s.label}</span>
              <span className="mt-1 block text-xs text-ink-2">{s.sub}</span>
            </span>
          </li>
        ))}
      </ol>
    </article>
  );
}

function RefillCard({ medId }: { medId: string }) {
  const med = useCare((s) => s.meds.find((m) => m.id === medId));
  const rx = useCare((s) => s.tasks.refill?.rx);
  const router = useRouter();
  if (!med) return null;
  return (
    <article className={card}>
      <h3 className="text-lg font-bold">Refill {med.name} {med.strength}</h3>
      <RefillTiles className="mt-3" refillsLeft={rx?.refillsLeft ?? med.refillsLeft ?? 0} supply={med.refill.supplyDays} />
      <fieldset className="mt-4 flex flex-col gap-2">
        <legend className="mb-2 text-[13px] font-bold text-ink-body">How should Dad get it?</legend>
        <RadioRow name={`card-get-${medId}`} checked={med.refill.method === "pickup"} onChange={() => setRefillMethod(medId, "pickup")} title="Pickup, ready Wed" sub={med.pharmacy} />
        <RadioRow name={`card-get-${medId}`} checked={med.refill.method === "delivery"} onChange={() => setRefillMethod(medId, "delivery")} title="Delivery, arrives Thu" sub="To Dad's home, free" />
      </fieldset>
      <PrimaryButton className="mt-4 w-full" onClick={async () => { if (await approveRefill(medId)) router.push("/refill-sent"); }}>Approve refill</PrimaryButton>
      <p className="mt-3 text-center text-xs text-ink-2">Tapping Approve sends it to Walgreens.</p>
    </article>
  );
}

export function RefillTiles({ className, refillsLeft, supply }: { className?: string; refillsLeft: number; supply: 30 | 90 }) {
  const tiles = [
    { v: String(refillsLeft), l: "refills left" },
    { v: supply === 30 ? "$4.00" : "$10.00", l: "copay" },
    { v: `${supply} day`, l: "supply" },
  ];
  return (
    <div className={`grid grid-cols-3 gap-2 ${className ?? ""}`}>
      {tiles.map((t) => (
        <div key={t.l} className="rounded-[14px] border border-line p-3">
          <p className="text-lg font-bold">{t.v}</p>
          <p className="mt-0.5 text-xs text-ink-2">{t.l}</p>
        </div>
      ))}
    </div>
  );
}
