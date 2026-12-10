"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { PendingAction } from "@/lib/blocks";
import { dayLabel, shortSlot, timeLabel } from "@/lib/format";
import {
  approveBooking, approveRefill, fallNoteTemplate, selectSlot, sendFallNote, setAlsoDadCalendar, setBookingPrefs,
  setRefillMethod, setRefillSupply, startBooking, startRefill, visibleSlots,
} from "@/store/actions";
import { setUi, useCare, type SheetState } from "@/store/care-store";
import { runPendingAction } from "@/store/pending";
import { recipientName } from "@/store/selectors";
import { AgentMessage, AgentProgress, AskThread, ChipRow, NotADoctor, SheetFooter, SheetFrame, SheetLayout, type ChipSpec } from "./agent-sheet";
import { RefillTiles } from "./needs-you-card";
import { PrimaryButton, RadioRow, UserBubble } from "./ui";
import { useAsk, type AskContext } from "./use-ask";
import { VitalChart, vitalsIn, type VitalId } from "./vital-tile";
import type { Vitals } from "@/services/types";

// One sheet for Flow 1, Flow 3, chart questions and notes. Which content shows comes from the
// store's ui.sheet, so the frame stays mounted as the chart turns into the booking task.
export function SheetHost() {
  const sheet = useCare((s) => s.ui.sheet);
  const alert = useCare((s) => s.alerts.some((a) => a.status === "active"));
  const [last, setLast] = useState<SheetState | null>(sheet);
  useEffect(() => { if (sheet) setLast(sheet); }, [sheet]);
  const shown = sheet ?? last; // keep content during the close animation
  const close = () => setUi({ sheet: null });
  return (
    <SheetFrame open={!!sheet && !alert} onClose={close} tall={shown?.kind === "month"}>
      {shown?.kind === "chart" && <ChartContent />}
      {shown?.kind === "month" && <MonthContent />}
      {shown?.kind === "booking" && <BookingContent />}
      {shown?.kind === "refill" && <RefillContent medId={shown.medId} />}
      {shown?.kind === "ask" && <AskContent key={shown.title + shown.first} title={shown.title} context={shown.context} first={shown.first} vital={shown.vital} />}
      {shown?.kind === "note" && <NoteContent />}
    </SheetFrame>
  );
}

function useApprove() {
  const router = useRouter();
  return async (a: PendingAction) => {
    const route = await runPendingAction(a);
    if (route) router.push(route);
  };
}

const findTime = () => { startBooking(); setUi({ sheet: { kind: "booking" } }); };

// ---------- Flow 1: heart rate chart and month ----------

function hrPath(vals: number[], w: number, h: number, pad = 6) {
  const min = 58, max = 76;
  const x = (i: number) => +((i / (vals.length - 1)) * (w - pad * 2) + pad).toFixed(1);
  const y = (v: number) => +(h - pad - ((v - min) / (max - min)) * (h - pad * 2)).toFixed(1);
  return { pts: vals.map((v, i) => `${x(i)},${y(v)}`).join(" "), x, y };
}

function ChartContent() {
  const v = useCare((s) => s.vitals);
  const name = useCare(recipientName);
  const approve = useApprove();
  const hr = v?.restingHr;
  const ctx: AskContext = { screen: "Resting heart rate chart sheet", subject: `${name}'s resting heart rate`, step: "14-day chart", details: hr ? `Today ${hr.today} bpm, usual ${hr.usual}, rising since ${hr.riseStarted}. Last 14 days: ${hr.last14.join(", ")}.` : "" };
  const { turns, ask, retry, busy } = useAsk(ctx);
  const asked = useRef(false);
  useEffect(() => {
    if (hr && !asked.current) { asked.current = true; ask("Why is this flagged?"); }
  }, [hr, ask]);
  if (!hr) return null;
  const { pts, y } = hrPath(hr.last14, 300, 60, 2);
  return (
    <SheetLayout title="CareAgent" via="Resting heart rate" scrollKey={turns.map((t) => t.answer).join()} footer={<SheetFooter placeholder="Ask about heart rate" onAsk={ask} busy={busy} />}>
      <div className="rounded-[18px] border-[1.5px] border-coral-line bg-coral-tint p-3.5">
        <div className="flex items-center justify-between text-xs font-semibold text-coral-ink"><span>Resting heart rate</span><span>Last 14 days</span></div>
        <p className="mt-1.5 text-base font-extrabold">{hr.today} bpm today</p>
        <svg viewBox="0 0 300 60" width="100%" height="60" preserveAspectRatio="none" role="img" aria-label={`Resting heart rate, last 14 days, near ${hr.usual} then rising to ${hr.today}`} className="mt-1.5">
          <line x1="0" y1={y(hr.usual)} x2="300" y2={y(hr.usual)} stroke="#8C2A13" strokeOpacity="0.35" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          <polyline points={pts} fill="none" stroke="#B1361A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <p className="mt-1 text-xs text-coral-ink">Dashed line is his usual, {hr.usual} bpm</p>
      </div>
      <AskThread turns={turns.slice(0, 1)} onRetry={retry} onApprove={approve} />
      <NotADoctor />
      <ChipRow disabled={busy} chips={[
        { label: "Show me the month", onClick: () => setUi({ sheet: { kind: "month" } }) },
        { label: "Book Dr. Lee", onClick: findTime },
        { label: "What should I ask Dr. Lee?", onClick: () => ask("What should I ask Dr. Lee?") },
      ]} />
      <AskThread turns={turns.slice(1)} onRetry={retry} onApprove={approve} />
    </SheetLayout>
  );
}

function MonthContent() {
  const v = useCare((s) => s.vitals);
  const approve = useApprove();
  const hr = v?.restingHr;
  const vals = hr?.last30 ?? [];
  const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
  const ctx: AskContext = { screen: "Resting heart rate month view", subject: "resting heart rate, last 30 days", details: hr ? `30-day average ${avg}, highest ${Math.max(...vals)}, ${hr.daysAbove70} days at 70 or more, rise started ${hr.riseStarted}, usual ${hr.usual}.` : "" };
  const { turns, ask, retry, busy } = useAsk(ctx);
  if (!hr) return null;
  const { pts, x, y } = hrPath(vals, 330, 150, 8);
  return (
    <SheetLayout title="Resting heart rate" onBack={() => setUi({ sheet: { kind: "chart" } })} scrollKey={turns.map((t) => t.answer).join()}
      footer={<SheetFooter action={{ label: "Find a time with Dr. Lee", note: "Nothing is booked until you pick a time and tap Book.", onClick: findTime }} placeholder="Ask about heart rate" onAsk={ask} busy={busy} />}>
      <div>
        <p className="text-[13px] text-ink-2">Last 30 days</p>
        <p className="mt-0.5 text-[44px] font-extrabold leading-none tracking-[-1.5px]">{hr.today}<span className="text-base font-semibold tracking-normal text-ink-2"> bpm today</span></p>
      </div>
      <div className="rounded-[20px] bg-coral-tint px-3 pb-2 pt-3.5">
        <svg viewBox="0 0 330 150" width="100%" height="150" role="img" aria-label={`Resting heart rate over 30 days, flat near ${hr.usual}, then rising to ${hr.today}`}>
          <line x1="0" y1={y(70)} x2="330" y2={y(70)} stroke="#B1361A" strokeOpacity="0.55" strokeDasharray="2 4" />
          <line x1="0" y1={y(hr.usual)} x2="330" y2={y(hr.usual)} stroke="#8C2A13" strokeOpacity="0.35" strokeDasharray="5 4" />
          <polyline points={pts} fill="none" stroke="#B1361A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          {vals.map((val, i) => val >= 70 && <circle key={i} cx={x(i)} cy={y(val)} r="4" fill="#B1361A" stroke="#FDF0EC" strokeWidth="2" />)}
        </svg>
        <div className="mt-2 flex gap-3.5 text-xs text-coral-ink"><span>Dashed: usual {hr.usual}</span><span>Dotted: alert at 70</span></div>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <Stat label="30-day avg" value={String(avg)} />
        <Stat label="Highest" value={String(Math.max(...vals))} />
        <Stat label="Days at 70+" value={String(hr.daysAbove70)} alert />
      </div>
      <ChipRow disabled={busy} chips={[
        { label: `What changed on ${hr.riseStarted}?`, onClick: () => ask(`What changed on ${hr.riseStarted}?`) },
        { label: "Keep watching for a week", onClick: () => ask("Keep watching for a week and tell me if it keeps rising.") },
      ]} />
      <AskThread turns={turns} onRetry={retry} onApprove={approve} />
    </SheetLayout>
  );
}

function Stat({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return (
    <div className={`rounded-2xl border p-3 ${alert ? "border-coral-line bg-[#FFFAF8] text-coral-ink" : "border-line"}`}>
      <p className={`text-xs ${alert ? "" : "text-ink-2"}`}>{label}</p>
      <p className="mt-1 text-xl font-extrabold">{value}</p>
    </div>
  );
}

// ---------- Flow 1: booking ----------

function BookingContent() {
  const task = useCare((s) => s.tasks.booking);
  const name = useCare(recipientName);
  const router = useRouter();
  const approve = useApprove();
  const [booking, setBooking] = useState(false);
  const slots = task ? visibleSlots(task) : [];
  const selected = slots.find((s) => s.id === task?.selectedSlotId) ?? null;
  const ctx: AskContext = {
    screen: "Booking sheet", task: "Book a cardiology follow-up with Dr. Marcus Lee through Zocdoc", subject: "Dr. Marcus Lee (provider zd_cardio_001), Blue Shield PPO",
    step: task?.status === "ready" ? "Picking a time" : "Searching for times",
    details: slots.length ? `Open times: ${slots.map((s) => `${s.id} ${dayLabel(s.startTime)} ${timeLabel(s.startTime)}`).join("; ")}.` : "",
  };
  const { turns, ask, retry, busy } = useAsk(ctx);
  if (!task) return null;
  const count = ["no", "one", "two", "three", "four", "five"][slots.length] ?? String(slots.length);
  const chips: ChipSpec[] = task.status !== "ready"
    ? [
        { label: "Mornings only", onClick: () => setBookingPrefs({ morningsOnly: !task.prefs.morningsOnly }), active: task.prefs.morningsOnly },
        { label: "Next week only", onClick: () => setBookingPrefs({ nextWeekOnly: !task.prefs.nextWeekOnly }), active: task.prefs.nextWeekOnly },
        { label: "Could it be a video visit?", onClick: () => ask("Could it be a video visit?") },
      ]
    : [
        { label: "What will Dr. Lee check?", onClick: () => ask("What will Dr. Lee check?") },
        { label: `Add it to ${name}'s calendar too`, onClick: () => setAlsoDadCalendar(!task.alsoDadCalendar), active: task.alsoDadCalendar },
        { label: task.prefs.later ? "Fewer times" : "Show later times", onClick: () => setBookingPrefs({ later: !task.prefs.later }) },
        { label: "Mornings only", onClick: () => setBookingPrefs({ morningsOnly: !task.prefs.morningsOnly }), active: task.prefs.morningsOnly },
      ];

  return (
    <SheetLayout title="Booking Dr. Lee" via="Cardiology follow-up through Zocdoc" scrollKey={turns.map((t) => t.answer).join()}
      footer={<SheetFooter placeholder="Ask about this booking" onAsk={ask} busy={busy}
        action={task.status === "ready" ? {
          label: booking ? "Booking" : selected ? `Book ${shortSlot(selected.startTime)}` : "Pick a time",
          disabled: !selected || booking,
          note: "Tapping Book is your approval. Nothing is booked until you do.",
          onClick: async () => {
            if (!selected) return;
            setBooking(true);
            const id = await approveBooking(selected.id);
            setBooking(false);
            if (id) { setUi({ sheet: null }); router.push("/booked"); }
          },
        } : undefined} />}>
      <UserBubble>Book a follow-up with Dr. Lee</UserBubble>
      <AgentProgress steps={task.steps} />
      {task.status === "working" && <AgentMessage><p>This takes a few seconds. Tell me anything that should shape the times, or close this and I&apos;ll put them in Needs you.</p></AgentMessage>}
      {task.status === "error" && (
        <div className="flex flex-col gap-3">
          <AgentMessage><p>Zocdoc didn&apos;t answer: {task.error}.</p></AgentMessage>
          <PrimaryButton onClick={() => startBooking({ restart: true })}>Try again</PrimaryButton>
        </div>
      )}
      {task.status === "ready" && (
        <>
          <AgentMessage>
            <p>{slots.length
              ? `Dr. Lee has ${count} open ${slots.length === 1 ? "time" : "times"}${task.prefs.morningsOnly ? " in the morning" : ""}, all in network for Blue Shield PPO. Pick the one that works for you and ${name}.`
              : "No times match that. Try removing a filter."}</p>
          </AgentMessage>
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">Choose a time</legend>
            {slots.map((s) => (
              <RadioRow key={s.id} name="slot" checked={task.selectedSlotId === s.id} onChange={() => selectSlot(s.id)}
                title={`${dayLabel(s.startTime)} at ${timeLabel(s.startTime)}`} sub={`${s.visitType === "in_person" ? "In person" : "Video"}, in network`} />
            ))}
          </fieldset>
        </>
      )}
      <ChipRow chips={chips} disabled={busy} />
      <AskThread turns={turns} onRetry={retry} onApprove={approve} />
    </SheetLayout>
  );
}

// ---------- Flow 3: refill ----------

function RefillContent({ medId }: { medId: string }) {
  const med = useCare((s) => s.meds.find((m) => m.id === medId));
  const task = useCare((s) => (s.tasks.refill?.medId === medId ? s.tasks.refill : null));
  const name = useCare(recipientName);
  const router = useRouter();
  const approve = useApprove();
  const [sending, setSending] = useState(false);
  const supply = med?.refill.supplyDays ?? 30;
  const copay = supply === 30 ? "$4.00" : "$10.00";
  const ctx: AskContext = {
    screen: "Refill sheet", task: `Refill ${med?.name} ${med?.strength} through Walgreens`, subject: `Rx ending ${med?.rxNumber} at ${med?.pharmacy}, prescribed by ${med?.prescriber}`,
    step: task?.status === "ready" ? "Ready to approve" : "Checking Walgreens",
    details: `${task?.rx?.refillsLeft ?? 2} refills left, ${supply}-day supply, copay ${copay}, ${med?.refill.method === "delivery" ? "delivery arrives Thu" : "pickup ready Wed"}.`,
  };
  const { turns, ask, retry, busy } = useAsk(ctx);
  useEffect(() => { if (med?.refill.status === "due" && !task) startRefill(medId); }, [med, task, medId]);
  if (!med) return null;
  const supplyChip: ChipSpec = { label: supply === 90 ? "Back to a 30-day supply" : "Switch to a 90-day supply", onClick: () => setRefillSupply(medId, supply === 90 ? 30 : 90), active: supply === 90 };
  const chips: ChipSpec[] = task?.status === "ready"
    ? [
        { label: `Why is the copay ${copay}?`, onClick: () => ask(`Why is the copay ${copay}?`) },
        { label: `Remind ${name} to pick it up`, onClick: () => ask(`Remind ${name} to pick it up`) },
        supplyChip,
      ]
    : [
        { label: "Deliver it instead", onClick: () => setRefillMethod(medId, med.refill.method === "delivery" ? "pickup" : "delivery"), active: med.refill.method === "delivery" },
        supplyChip,
        { label: "Use a different Walgreens", onClick: () => ask("Use a different Walgreens") },
      ];

  return (
    <SheetLayout title={`Refilling ${med.name}`} via={`${med.strength} through ${med.pharmacy}`} scrollKey={turns.map((t) => t.answer).join()}
      footer={<SheetFooter placeholder="Ask about this refill" onAsk={ask} busy={busy}
        action={task?.status === "ready" ? {
          label: sending ? "Sending" : "Approve refill", disabled: sending, note: "Tapping Approve sends it to Walgreens.",
          onClick: async () => {
            setSending(true);
            const ok = await approveRefill(medId);
            setSending(false);
            if (ok) { setUi({ sheet: null }); router.push("/refill-sent"); }
          },
        } : undefined} />}>
      <UserBubble>Refill {med.name}</UserBubble>
      {task && <AgentProgress steps={task.steps} />}
      {(!task || task.status === "working") && <AgentMessage><p>Almost there. Ask me anything about this refill while I finish.</p></AgentMessage>}
      {task?.status === "error" && (
        <div className="flex flex-col gap-3">
          <AgentMessage><p>Walgreens didn&apos;t answer: {task.error}.</p></AgentMessage>
          <PrimaryButton onClick={() => startRefill(medId, { restart: true })}>Try again</PrimaryButton>
        </div>
      )}
      {task?.status === "ready" && (
        <>
          <AgentMessage><p>It&apos;s ready to send. Choose pickup or delivery.</p></AgentMessage>
          <RefillTiles refillsLeft={task.rx?.refillsLeft ?? 0} supply={supply} />
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">Pickup or delivery</legend>
            <RadioRow name="get" checked={med.refill.method === "pickup"} onChange={() => setRefillMethod(medId, "pickup")} title="Pickup, ready Wed" sub={med.pharmacy} />
            <RadioRow name="get" checked={med.refill.method === "delivery"} onChange={() => setRefillMethod(medId, "delivery")} title="Delivery, arrives Thu" sub={`To ${name}'s home, free`} />
          </fieldset>
        </>
      )}
      <ChipRow chips={chips} disabled={busy} />
      <AskThread turns={turns} onRetry={retry} onApprove={approve} />
    </SheetLayout>
  );
}

// ---------- Ask (composer and other tiles) ----------

function AskContent({ title, context, first, vital }: { title: string; context: string; first?: string; vital?: VitalId }) {
  const approve = useApprove();
  const name = useCare(recipientName);
  const vitals = useCare((s) => s.vitals);
  const { turns, ask, retry, busy } = useAsk({ screen: title === "Home" ? "Home page" : `${title} tile`, details: context + (vitals ? ` ${vitalsContext(vitals)}` : "") });
  const asked = useRef(false);
  useEffect(() => {
    if (first && !asked.current) { asked.current = true; ask(first); }
  }, [first, ask]);
  // Every chart a question mentions shows once, above the answer to the first question that mentions it.
  // The chart the sheet was opened for sits at the top instead.
  const shownAt = new Map<VitalId, number>();
  for (const t of turns) for (const id of vitalsIn(t.question)) if (id !== vital && !shownAt.has(id)) shownAt.set(id, t.id);
  const suggestions = [`Is ${name} okay this week?`, "What should I ask Dr. Lee?"].filter((q) => q !== first && !turns.some((t) => t.question === q));
  return (
    <SheetLayout title="CareAgent" via={title} scrollKey={turns.map((t) => t.answer + t.actions.length).join()}
      footer={<SheetFooter placeholder="Ask CareAgent" onAsk={ask} busy={busy} />}>
      {vital && vitals && <VitalChart id={vital} vitals={vitals} />}
      <AskThread turns={turns} onRetry={retry} onApprove={approve} beforeAnswer={(t) => vitals && [...shownAt].filter(([, at]) => at === t.id).map(([id]) => <VitalChart key={id} id={id} vitals={vitals} />)} />
      {!busy && <ChipRow chips={suggestions.map((q) => ({ label: q, onClick: () => ask(q) }))} />}
    </SheetLayout>
  );
}

// The numbers behind every homepage chart, so the agent can talk about whichever one is on screen.
function vitalsContext(v: Vitals) {
  return `Charts on screen use: resting HR last 14 days ${v.restingHr.last14.join(", ")} (usual ${v.restingHr.usual}); sleep hours this week ${v.sleepHours.week.join(", ")} (usual ${v.sleepHours.usual}); blood oxygen % this week ${v.spo2.week.join(", ")} (usual ${v.spo2.usual}); steps this week ${v.steps.week.join(", ")} (usual ${v.steps.usual}).`;
}

// ---------- Note to Dr. Patel after a fall ----------

function NoteContent() {
  const [text, setText] = useState(fallNoteTemplate);
  const draft = useCare((s) => s.noteDraft);
  const approve = useApprove();
  const { turns, ask, retry, busy } = useAsk({ screen: "Note to Dr. Patel sheet", task: "Tell Dr. Patel's office about the fall", details: `Current draft: ${text}` });
  const sent = draft?.status === "sent";
  return (
    <SheetLayout title="Note to Dr. Patel" via="Her office, through the patient portal" scrollKey={turns.map((t) => t.answer).join()}
      footer={<SheetFooter placeholder="Ask to change the note" onAsk={ask} busy={busy}
        action={{
          label: sent ? "Sent" : "Send note", disabled: sent || !text.trim(), note: "Tapping Send is your approval. Nothing is sent until you do.",
          onClick: () => { sendFallNote(text); setUi({ sheet: null }); },
        }} />}>
      <AgentMessage><p>Here&apos;s a draft. Change anything before you send it.</p></AgentMessage>
      <label htmlFor="note-text" className="text-[13px] font-bold">Note</label>
      <textarea id="note-text" value={text} onChange={(e) => setText(e.target.value)} rows={9}
        className="-mt-2 w-full resize-none rounded-[14px] border border-line-strong p-3 text-[15px] leading-snug outline-none focus:border-ink" />
      <ChipRow disabled={busy} chips={[
        { label: "Make it shorter", onClick: () => ask("Make the note shorter. Use draft_note so I can send it.") },
        { label: "Ask for a call back", onClick: () => ask("Rewrite the note to ask for a call back. Use draft_note so I can send it.") },
      ]} />
      <AskThread turns={turns} onRetry={retry} onApprove={approve} />
    </SheetLayout>
  );
}
