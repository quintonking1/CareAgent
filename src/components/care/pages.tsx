"use client";

import { Check, ChevronLeft, X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { saveBriefPdf } from "@/lib/brief-pdf";
import { dayLabel, dayOfMonth, monthShort, timeLabel, weekday, monthDay } from "@/lib/format";
import { changeBookingTime, markBriefReady, recordShare, saveVisitNotes, setBriefQuestions, startRefill } from "@/store/actions";
import { getCare, setUi, updateMed, useCare } from "@/store/care-store";
import { BRIEF_QUESTIONS, DR_LEE } from "@/store/seed";
import { recipientName } from "@/store/selectors";
import { SheetFrame, SheetLayout } from "./agent-sheet";
import { AgentMark, DoneDot, PrimaryButton, SecondaryButton, Spinner, Sparkline, TextButton, TodoDot } from "./ui";

// Full-screen pages an approval hands off to. Done returns to the home, which shows the new state.

export function SuccessIcon() {
  return (
    <div aria-hidden className="flex size-[72px] items-center justify-center rounded-full bg-teal-tint text-teal">
      <Check className="size-[34px]" strokeWidth={2.6} />
    </div>
  );
}

export function ConfirmationPage({ title, sub, children, onDone, secondary }: {
  title: string; sub: string; children: React.ReactNode; onDone: () => void; secondary?: { label: string; onClick: () => void };
}) {
  return (
    <main className="flex min-h-svh flex-col px-5 pb-7" aria-labelledby="confirm-h">
      <div className="mt-24"><SuccessIcon /></div>
      <h1 id="confirm-h" className="mt-6 text-[28px] font-bold leading-[1.15] tracking-[-0.6px]">{title}</h1>
      <p className="mt-2 text-base text-ink-body" role="status">{sub}</p>
      {children}
      <div className="flex-1" />
      <div className="flex flex-col gap-2 pt-8">
        <PrimaryButton size="lg" onClick={onDone}>Done</PrimaryButton>
        {secondary && <TextButton onClick={secondary.onClick}>{secondary.label}</TextButton>}
      </div>
    </main>
  );
}

function CheckRow({ children, agent }: { children: React.ReactNode; agent?: boolean }) {
  return (
    <li className="flex items-start gap-3 text-[15px] leading-snug">
      {agent ? <AgentMark className="mt-px size-5 shrink-0" /> : <Check aria-hidden className="mt-px size-5 shrink-0 text-teal" strokeWidth={2.4} />}
      <span>{children}</span>
    </li>
  );
}

const leeAppt = () => getCare().appointments.find((a) => a.providerId === DR_LEE.providerId && !a.notes);

export function BookedPage() {
  const router = useRouter();
  const appt = useCare((s) => s.appointments.find((a) => a.providerId === DR_LEE.providerId && !a.notes));
  const name = useCare(recipientName);
  if (!appt) return <Missing what="booking" />;
  const before = weekday(new Date(Date.parse(appt.startTime) - 86_400_000).toISOString());
  return (
    <ConfirmationPage title="Booked with Dr. Lee" sub={`${weekday(appt.startTime)}, ${monthDay(appt.startTime)} at ${timeLabel(appt.startTime)}`}
      onDone={() => router.push("/")} secondary={{ label: "Change time", onClick: () => { changeBookingTime(appt.id); setUi({ sheet: { kind: "booking" } }); router.push("/"); } }}>
      <div className="mt-8 flex items-center gap-3.5 rounded-[20px] border border-line p-4 shadow-card">
        <div className="w-14 shrink-0 rounded-xl bg-soft py-2 text-center" aria-hidden>
          <p className="text-[11px] font-bold tracking-[0.5px] text-coral">{monthShort(appt.startTime)}</p>
          <p className="text-[22px] font-bold leading-tight">{dayOfMonth(appt.startTime)}</p>
        </div>
        <div>
          <p className="text-base font-bold">{appt.providerName}</p>
          <p className="mt-0.5 text-[13px] text-ink-2">Cardiology, in network for Blue Shield PPO</p>
        </div>
      </div>
      <ul className="mt-8 flex flex-col gap-3.5">
        <CheckRow>{appt.onDadCalendar ? `Added to your calendar and ${name}'s` : "Added to your calendar"}</CheckRow>
        <CheckRow>Heart rate trend attached to the visit</CheckRow>
        <CheckRow agent>I&apos;ll have a pre-visit brief ready {before} evening</CheckRow>
      </ul>
    </ConfirmationPage>
  );
}

export function RefillSentPage() {
  const router = useRouter();
  const med = useCare((s) => s.meds.find((m) => m.refill.status === "sent" || m.refill.status === "ready"));
  const name = useCare(recipientName);
  if (!med) return <Missing what="refill" />;
  const pickup = med.refill.method === "pickup";
  const copay = med.refill.supplyDays === 30 ? "$4.00" : "$10.00";
  const steps = [
    { label: "Sent to Walgreens", sub: "Just now", state: "done" },
    { label: "Being filled", sub: med.pharmacy, state: med.refill.status === "ready" ? "done" : "work" },
    { label: pickup ? "Ready for pickup" : `Delivered to ${name}'s home`, sub: `Expected ${pickup ? "Wed" : "Thu"}, ${copay} copay`, state: med.refill.status === "ready" ? "done" : "todo" },
  ] as const;
  return (
    <ConfirmationPage title="Refill sent to Walgreens" sub={`${med.name} ${med.strength}, ${pickup ? "pickup Wednesday" : "delivery Thursday"}`}
      onDone={() => router.push("/")}
      secondary={{ label: "Change pickup or delivery", onClick: () => {
        updateMed(med.id, (m) => ({ ...m, refill: { ...m.refill, status: "due", orderId: undefined, readyAt: undefined } }));
        startRefill(med.id, { restart: true });
        setUi({ sheet: { kind: "refill", medId: med.id } });
        router.push("/");
      } }}>
      <div className="mt-8 rounded-[20px] border border-line p-5 shadow-card">
        <ol aria-label="Refill progress">
          {steps.map((s, i) => (
            <li key={s.label} className="flex gap-3">
              <span className="flex flex-col items-center">
                {s.state === "done" ? <DoneDot /> : s.state === "work" ? <Spinner /> : <TodoDot />}
                {i < steps.length - 1 && <span aria-hidden className="my-1 min-h-5 w-0.5 flex-1 bg-line" />}
              </span>
              <span className={i < steps.length - 1 ? "pb-3" : ""}>
                <span className={`block text-[15px] ${s.state === "work" ? "font-bold" : "font-semibold"} ${s.state === "todo" ? "text-ink-2" : ""}`}>{s.label}</span>
                <span className="mt-0.5 block text-[13px] text-ink-2">{s.sub}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <p className="mt-6 text-[15px] leading-snug text-ink-body">{pickup ? `I'll let you know when it's ready and remind ${name} to pick it up.` : "I'll let you know when it ships and when it arrives."}</p>
    </ConfirmationPage>
  );
}

function Missing({ what }: { what: string }) {
  const router = useRouter();
  return (
    <main className="flex min-h-svh flex-col items-start justify-center gap-4 px-5">
      <h1 className="text-[28px] font-bold">No {what} here</h1>
      <PrimaryButton onClick={() => router.push("/")}>Back to home</PrimaryButton>
    </main>
  );
}

function Back({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Back" className="flex size-11 items-center justify-center rounded-full">
      <ChevronLeft className="size-5" strokeWidth={2.4} />
    </button>
  );
}

// ---------- Flow 2: brief ----------

export function BriefPage() {
  const router = useRouter();
  const appt = useCare((s) => s.appointments.find((a) => a.providerId === DR_LEE.providerId && !a.notes));
  const meds = useCare((s) => s.meds);
  const v = useCare((s) => s.vitals);
  const [draft, setDraft] = useState("");
  if (!appt) return <Missing what="brief" />;
  const q = appt.briefQuestions.length ? appt.briefQuestions : BRIEF_QUESTIONS;
  return (
    <main className="flex min-h-svh flex-col" aria-labelledby="brief-h">
      <header className="px-3 pt-9"><Back onClick={() => router.push("/")} /></header>
      <div className="px-5 pt-2">
        <h1 id="brief-h" className="text-[28px] font-bold tracking-[-0.6px]">Brief for Dr. Lee</h1>
        <p className="mt-2 text-[15px] text-ink-body">{dayLabel(appt.startTime)} at {timeLabel(appt.startTime)}, cardiology follow-up</p>
      </div>
      {v && (
        <section className="mx-5 mt-8">
          <h2 className="mb-3 text-[17px] font-semibold">Wearable trends</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border-[1.5px] border-coral-line bg-coral-tint p-3">
              <p className="text-xs font-semibold text-coral-ink">Resting HR</p>
              <p className="mt-1 text-[22px] font-extrabold">{v.restingHr.today} <span className="text-xs font-semibold text-coral-ink">vs {v.restingHr.usual} usual</span></p>
              <Sparkline points={v.restingHr.last14} color="#B1361A" height={30} />
            </div>
            <div className="rounded-2xl bg-indigo-tint p-3">
              <p className="text-xs font-semibold text-indigo-ink">Sleep</p>
              <p className="mt-1 text-[22px] font-extrabold">{v.sleepHours.value.toFixed(1)} <span className="text-xs font-semibold text-indigo-ink">h, normal</span></p>
              <Sparkline points={v.sleepHours.week} color="#4A54B5" height={30} />
            </div>
          </div>
          <p className="mt-2 text-xs text-ink-2">From his Apple Watch</p>
        </section>
      )}
      <section className="mx-5 mt-8">
        <h2 className="mb-2 text-[17px] font-semibold">Medications</h2>
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {meds.map((m) => <li key={m.id} className="flex justify-between px-3.5 py-3 text-sm"><span className="font-bold">{m.name} {m.strength}</span><span className="text-ink-2">{m.schedule}</span></li>)}
        </ul>
      </section>
      <section className="mx-5 mt-8">
        <h2 className="mb-2 text-[17px] font-semibold">Recent alerts</h2>
        <ul className="flex list-disc flex-col gap-2 pl-5 text-sm leading-snug">
          <li>Resting heart rate above his usual for 5 days</li>
          <li>No irregular rhythm alerts</li>
        </ul>
      </section>
      <section className="mx-5 mt-8">
        <h2 className="mb-2 text-[17px] font-semibold">Questions to ask</h2>
        <ul className="flex flex-col gap-2">
          {q.map((x) => (
            <li key={x} className="flex items-start gap-2 rounded-[14px] bg-soft py-1 pl-3.5 pr-1 text-sm leading-snug">
              <span className="flex-1 py-2">{x}</span>
              {!BRIEF_QUESTIONS.includes(x) && (
                <button type="button" aria-label={`Remove: ${x}`} onClick={() => setBriefQuestions(appt.id, q.filter((y) => y !== x))} className="flex size-11 shrink-0 items-center justify-center rounded-full"><X className="size-4" /></button>
              )}
            </li>
          ))}
        </ul>
        <form className="mt-4" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { setBriefQuestions(appt.id, [...q, draft.trim()]); setDraft(""); } }}>
          <label htmlFor="q-new" className="block text-[13px] font-bold">Add your own question</label>
          <div className="mt-2 flex gap-2">
            <input id="q-new" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Type a question for Dr. Lee" className="min-h-11 min-w-0 flex-1 rounded-xl border border-line-strong px-3 text-sm outline-none focus:border-ink" />
            <SecondaryButton type="submit" className="min-h-11 px-4 text-sm">Add</SecondaryButton>
          </div>
        </form>
      </section>
      <div className="flex-1" />
      <div className="sticky bottom-0 mt-6 border-t border-line bg-white px-5 pb-7 pt-3">
        <PrimaryButton size="lg" className="w-full" onClick={() => { markBriefReady(appt.id); router.push("/brief/ready"); }}>Mark ready</PrimaryButton>
      </div>
    </main>
  );
}

export function BriefReadyPage() {
  const router = useRouter();
  const params = useSearchParams();
  const appt = useCare((s) => s.appointments.find((a) => a.providerId === DR_LEE.providerId && !a.notes));
  const [shareOpen, setShareOpen] = useState(false);
  const ran = useRef(false);
  // An agent-proposed share arrives as ?share=text|pdf|print after Lucia tapped its button.
  useEffect(() => {
    const how = params.get("share");
    if (!ran.current && appt && (how === "text" || how === "pdf" || how === "print")) { ran.current = true; share(how); }
  });
  if (!appt) return <Missing what="brief" />;

  async function share(how: "text" | "pdf" | "print") {
    const a = leeAppt();
    if (!a) return;
    if (how === "text") await textToDad();
    if (how === "pdf") await saveBriefPdf(getCare(), a);
    if (how === "print") router.push("/brief/show?print=1");
    recordShare(a.id, how);
    setShareOpen(false);
  }

  return (
    <main className="flex min-h-svh flex-col px-5 pb-7" aria-labelledby="ready-h">
      <div className="mt-24"><SuccessIcon /></div>
      <h1 id="ready-h" className="mt-6 text-[30px] font-bold leading-[1.15] tracking-[-0.6px]">Brief is ready</h1>
      <p className="mt-2 text-base text-ink-body">{DR_LEE.shortName}, {dayLabel(appt.startTime)} at {timeLabel(appt.startTime)}</p>
      <p className="mt-4 text-[15px] leading-normal text-ink-body">It includes his heart rate trend, his medications, recent alerts and {appt.briefQuestions.length} questions.</p>
      <div role="status">
        {appt.briefShared.length > 0 && <p className="mt-4 rounded-[14px] bg-ok-tint px-4 py-3 text-[15px] font-bold text-ok">Shared: {appt.briefShared.map((h) => ({ text: "texted to Dad", pdf: "saved as PDF", print: "printed" }[h as "text"])).join(", ")}</p>}
      </div>
      <div className="flex-1" />
      <div className="flex flex-col gap-2">
        <PrimaryButton size="lg" onClick={() => router.push("/brief/show")}>Show at the visit</PrimaryButton>
        <SecondaryButton className="min-h-[52px] rounded-[14px] text-base font-bold" onClick={() => setShareOpen(true)}>Share the brief</SecondaryButton>
        <TextButton onClick={() => router.push("/")}>Back to home</TextButton>
      </div>
      <ShareSheet open={shareOpen} onClose={() => setShareOpen(false)} onShare={share} />
    </main>
  );
}

async function textToDad() {
  const s = getCare();
  const url = `${location.origin}/brief/show`;
  const body = `Here's the brief for your visit with Dr. Lee: ${url}`;
  if (navigator.share) {
    try { await navigator.share({ title: "Brief for Dr. Lee", text: body, url }); return; } catch { /* closed the share sheet */ }
  }
  // No share sheet (desktop browsers): the SMS is mocked.
  toast.success(`Texted the brief link to ${s.onboarding.recipient.name || "Dad"}.`);
}

function ShareSheet({ open, onClose, onShare }: { open: boolean; onClose: () => void; onShare: (how: "text" | "pdf" | "print") => void }) {
  const name = useCare(recipientName);
  const options = [
    { how: "text" as const, label: `Text to ${name}`, sub: "Sends a link by text message" },
    { how: "pdf" as const, label: "Save PDF", sub: "Downloads the brief as a PDF" },
    { how: "print" as const, label: "Print", sub: "Opens the print dialog" },
  ];
  return (
    <SheetFrame open={open} onClose={onClose} fit>
      <SheetLayout title="Share the brief" via="Brief for Dr. Lee" footer={<p className="text-center text-xs text-ink-2">Tapping a choice is your approval to share it.</p>}>
        <div className="flex flex-col gap-2">
          {options.map((o) => (
            <button key={o.how} type="button" onClick={() => onShare(o.how)} className="flex min-h-16 items-center gap-3 rounded-2xl border border-line-strong px-4 text-left hover:bg-soft">
              <span className="flex-1"><span className="block text-[15px] font-bold">{o.label}</span><span className="block text-[13px] text-ink-2">{o.sub}</span></span>
            </button>
          ))}
        </div>
      </SheetLayout>
    </SheetFrame>
  );
}

// Large, high-contrast view to hand the phone to the doctor. Also the print layout.
export function BriefShowPage() {
  const router = useRouter();
  const params = useSearchParams();
  const s = useCare();
  const appt = s.appointments.find((a) => a.providerId === DR_LEE.providerId && !a.notes);
  useEffect(() => {
    if (params.get("print") === "1") { const t = setTimeout(() => window.print(), 300); return () => clearTimeout(t); }
  }, [params]);
  if (!appt) return <Missing what="brief" />;
  const r = s.onboarding.recipient;
  const v = s.vitals;
  return (
    <main className="min-h-svh px-5 pb-10 pt-6" aria-labelledby="show-h">
      <div className="flex items-center justify-between print:hidden">
        <p className="text-sm text-ink-2">{r.fullName || r.name}</p>
        <button type="button" onClick={() => router.push("/brief/ready")} aria-label="Close" className="flex size-11 items-center justify-center rounded-full bg-soft"><X className="size-4" strokeWidth={2.4} /></button>
      </div>
      <h1 id="show-h" className="mt-4 text-[32px] font-bold leading-tight tracking-[-0.6px]">For {appt.providerName}</h1>
      <p className="mt-1 text-lg text-ink-body">{dayLabel(appt.startTime)} at {timeLabel(appt.startTime)}</p>
      {v && (
        <section className="mt-8">
          <h2 className="text-xl font-semibold">Resting heart rate</h2>
          <p className="mt-2 text-[22px] leading-snug">{v.restingHr.today} bpm now, usual {v.restingHr.usual}. Rising since {v.restingHr.riseStarted}.</p>
          <p className="mt-2 text-lg leading-snug text-ink-body">No irregular rhythm alerts. Sleep {v.sleepHours.value.toFixed(1)} h, steps about {v.steps.value.toLocaleString("en-US")} a day.</p>
        </section>
      )}
      <section className="mt-8">
        <h2 className="text-xl font-semibold">Medications</h2>
        <ul className="mt-2 flex flex-col gap-1 text-lg">{s.meds.map((m) => <li key={m.id}>{m.name} {m.strength}, {m.schedule.toLowerCase()}</li>)}</ul>
        <p className="mt-2 text-lg text-ink-body">Allergic to {(s.onboarding.records?.allergies ?? ["penicillin"]).join(", ").toLowerCase()}</p>
      </section>
      <section className="mt-8">
        <h2 className="text-xl font-semibold">Questions from the family</h2>
        <ol className="mt-2 flex list-decimal flex-col gap-2 pl-6 text-lg leading-snug">{appt.briefQuestions.map((q) => <li key={q}>{q}</li>)}</ol>
      </section>
    </main>
  );
}

export function VisitNotesPage() {
  const router = useRouter();
  const appt = useCare((s) => s.appointments.find((a) => a.providerId === DR_LEE.providerId && !a.notes));
  const [notes, setNotes] = useState("Dr. Lee wants to recheck his heart rate in 4 weeks. Started a new medication.");
  const [rx, setRx] = useState(["Metoprolol 25 mg"]);
  const [adding, setAdding] = useState("");
  if (!appt) return <Missing what="visit" />;
  return (
    <main className="flex min-h-svh flex-col" aria-labelledby="notes-h">
      <header className="flex items-center gap-2 px-3 pt-9"><Back onClick={() => router.push("/")} /><span className="text-[13px] text-ink-2">{dayLabel(appt.startTime)}</span></header>
      <div className="px-5 pt-2">
        <h1 id="notes-h" className="text-[26px] font-bold tracking-[-0.5px]">How did Dr. Lee&apos;s visit go?</h1>
        <label htmlFor="visit-notes" className="mt-5 block text-[13px] font-bold">Your notes</label>
        <textarea id="visit-notes" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-2 w-full resize-none rounded-[14px] border border-line-strong p-3 text-[15px] leading-snug outline-none focus:border-ink" />
      </div>
      <section className="mx-5 mt-8">
        <h2 className="mb-2 text-[17px] font-semibold">New prescriptions</h2>
        <ul className="flex flex-col gap-2">
          {rx.map((r) => (
            <li key={r} className="flex items-center gap-3 rounded-2xl border border-line py-1 pl-3.5 pr-1">
              <div className="flex-1 py-2.5"><p className="text-[15px] font-bold">{r}</p><p className="mt-1 text-[13px] text-ink-2">Prescribed by Dr. Lee</p></div>
              <button type="button" aria-label={`Remove ${r}`} onClick={() => setRx(rx.filter((x) => x !== r))} className="flex size-11 items-center justify-center rounded-full"><X className="size-4" /></button>
            </li>
          ))}
        </ul>
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (adding.trim()) { setRx([...rx, adding.trim()]); setAdding(""); } }}>
          <label htmlFor="rx-new" className="sr-only">Add a prescription</label>
          <input id="rx-new" value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="Add a prescription" className="min-h-11 min-w-0 flex-1 rounded-xl border border-line-strong px-3 text-sm outline-none focus:border-ink" />
          <SecondaryButton type="submit" className="min-h-11 px-4 text-sm">Add</SecondaryButton>
        </form>
        <p className="mt-2 text-xs text-ink-2">Dr. Lee sends new prescriptions straight to Walgreens. I&apos;ll watch for them.</p>
      </section>
      <section className="mx-5 mt-8">
        <h2 className="mb-2 text-[17px] font-semibold">Follow-up</h2>
        <p className="rounded-2xl bg-soft p-3.5 text-sm leading-snug">Recheck with Dr. Lee in about 4 weeks. I&apos;ll suggest times in Needs you closer to then.</p>
      </section>
      <div className="flex-1" />
      <div className="px-5 pb-7 pt-6">
        <PrimaryButton size="lg" className="w-full" onClick={() => { saveVisitNotes(appt.id, notes, rx); router.push("/"); }}>Save notes</PrimaryButton>
      </div>
    </main>
  );
}
