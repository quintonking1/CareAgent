"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { dismissCard, pickedUp, startBooking, startRefill } from "@/store/actions";
import { logActivity, setUi, useCare } from "@/store/care-store";
import { DR_LEE, PHARMACY_PHONE } from "@/store/seed";
import {
  activityRows, activitySummary, apptChip, apptLine, headline, medNote, recipientName, subline, syncText, upcoming,
} from "@/store/selectors";
import type { CardAction } from "@/store/types";
import { dayOfMonth, monthShort } from "@/lib/format";
import { NeedsYouCard } from "./needs-you-card";
import { AskBox, Logo } from "./ui";
import { tilesFrom, vitalsIn, VitalTile } from "./vital-tile";

const H2 = "text-xl font-semibold tracking-[-0.3px]";

// The home. Section order is fixed; everything inside comes from the store.
export function Home() {
  const s = useCare();
  const router = useRouter();
  const [logOpen, setLogOpen] = useState(false);
  const name = recipientName(s);
  const cards = s.needsYou;
  const needsCount = cards.filter((c) => c.kind === "approval" || c.kind === "refill").length;
  const tiles = s.vitals ? tilesFrom(s.vitals) : [];
  const appts = upcoming(s);
  const activity = activityRows(s);

  function onAction(a: CardAction, cardId: string) {
    switch (a.type) {
      case "open-booking": startBooking(); return setUi({ sheet: { kind: "booking" } });
      case "open-refill": startRefill(a.medId); return setUi({ sheet: { kind: "refill", medId: a.medId } });
      case "review-brief": return router.push("/brief");
      case "open-notes": return router.push("/visit-notes");
      case "picked-up": return pickedUp(a.medId);
      case "directions": window.open("https://maps.google.com/?q=Walgreens+Folsom+Blvd+Sacramento", "_blank", "noopener"); return;
      case "open-note-to-doctor": return setUi({ sheet: { kind: "note" } });
      case "dismiss": return dismissCard(cardId);
    }
  }

  const homeContext = `${headline(s)}. ${subline(s)} ${s.statusLine ?? ""} Needs you: ${cards.map((c) => ("title" in c ? c.title : c.kind)).join("; ") || "nothing"}.`;

  return (
    <div className="relative flex min-h-svh flex-col">
      <div className="px-5 pb-6">
        <header className="pb-2 pt-10"><LongPressLogo /></header>

        <section aria-label={`How ${name} is doing`} className="pt-3">
          <h1 className="text-[28px] font-extrabold leading-[1.15] tracking-[-0.6px]">{headline(s)}</h1>
          <p className="mt-2 text-base leading-[1.45] text-ink-body">{subline(s)}</p>
          <div role="status" aria-live="polite">
            {s.statusLine && <div className="mt-4 rounded-[14px] bg-ok-tint px-4 py-3 text-[15px] font-bold text-ok">{s.statusLine}</div>}
          </div>
          {s.vitals?.stale ? (
            <div role="status" className="mt-4 rounded-2xl border border-amber-line bg-amber-tint p-4 text-amber-ink">
              <p className="text-[15px] font-bold">No data since Tuesday</p>
              <p className="mt-1 text-sm leading-snug">Is {name} wearing his watch? It may be on the charger. The numbers below are from Tuesday.</p>
              <div className="mt-3 flex gap-2">
                <a href={`tel:${s.onboarding.recipient.phone}`} className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-ink text-sm font-semibold text-white">Call {name}</a>
                <button type="button" className="min-h-11 flex-1 rounded-xl border border-[#C9A04A] text-sm font-semibold"
                  onClick={() => { logActivity(`Texted ${name} a reminder to wear his watch`, true); toast.success(`Reminder sent to ${name}.`); }}>
                  Text a reminder
                </button>
              </div>
            </div>
          ) : (
            syncText(s) && <p className="mt-3 text-[13px] text-ink-2">{syncText(s)}</p>
          )}
        </section>

        <section aria-labelledby="h-needs" className="pt-10">
          <div className="mb-3 flex items-center gap-2">
            <h2 id="h-needs" className={H2}>Needs you</h2>
            {needsCount > 0 && (
              <span className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-badge px-1.5 text-xs font-bold text-white" aria-label={`${needsCount} waiting`}>{needsCount}</span>
            )}
          </div>
          {cards.length ? (
            <div className="flex flex-col gap-3">{cards.map((c) => <NeedsYouCard key={c.id} data={c} onAction={onAction} />)}</div>
          ) : (
            <p className="rounded-2xl bg-soft p-4 text-sm text-ink-2">You&apos;re all caught up.</p>
          )}
        </section>

        <section aria-labelledby="h-health" className="pt-10">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 id="h-health" className={H2}>Health this week</h2>
            <button type="button" onClick={() => setUi({ sheet: { kind: "month" } })} className="-my-3 min-h-11 text-sm font-semibold underline-offset-2 hover:underline">All charts</button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {tiles.map((t) => (
              <VitalTile key={t.id} tile={t} onAsk={() => (t.id === "hr"
                ? setUi({ sheet: { kind: "chart" } })
                : setUi({ sheet: { kind: "ask", title: t.label, context: `${t.label} tile: ${t.value} ${t.unit}, ${t.usual}, ${t.chip}.`, first: `How is ${name}'s ${t.label.toLowerCase()} this week?`, vital: t.id } }))} />
            ))}
          </div>
        </section>

        <section aria-labelledby="h-meds" className="pt-10">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 id="h-meds" className={H2}>Medications</h2>
            {s.onboarding.pharmacy && <span className="text-[13px] text-ink-2">{s.onboarding.pharmacy.name}</span>}
          </div>
          {s.meds.length ? (
            <ul className="divide-y divide-line rounded-[20px] border border-line shadow-[0_6px_20px_rgba(0,0,0,0.06)] [&>li]:mx-4">
              {s.meds.map((m) => {
                const note = medNote(m);
                return (
                  <li key={m.id} className="flex items-center gap-3 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold">{m.name} {m.strength}</p>
                      <p className="mt-1 text-[13px] text-ink-2">
                        {m.schedule},{" "}
                        <span className={note.tone === "alert" ? "font-semibold text-coral" : note.tone === "ok" ? "font-semibold text-ok" : ""}>{note.text}</span>
                      </p>
                    </div>
                    {m.refill.status === "due" && (
                      <button type="button" onClick={() => onAction({ type: "open-refill", medId: m.id }, `card_refill_${m.id}`)}
                        aria-label={`Refill ${m.name}`} className="flex min-h-11 shrink-0 items-center rounded-full bg-ink px-[18px] text-sm font-semibold text-white">Refill</button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : <p className="rounded-2xl bg-soft p-4 text-sm text-ink-2">No medications yet.</p>}
        </section>

        <section aria-labelledby="h-appt" className="pt-10">
          <h2 id="h-appt" className={`${H2} mb-3`}>Upcoming</h2>
          <div className="flex flex-col gap-3">
            {appts.map((a) => {
              const chip = apptChip(a);
              return (
                <article key={a.id} className="flex items-center gap-4 rounded-[18px] border border-line p-4">
                  <div className="w-[52px] shrink-0 rounded-xl bg-soft py-1.5 text-center" aria-hidden>
                    <p className="text-[11px] font-bold tracking-[0.5px] text-coral">{monthShort(a.startTime)}</p>
                    <p className="text-xl font-bold leading-tight">{dayOfMonth(a.startTime)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold">{a.providerName}</p>
                    <p className="mt-1 text-[13px] text-ink-2">{apptLine(a)}</p>
                  </div>
                  {chip && (
                    <button type="button" onClick={() => router.push("/brief")} className="-my-2 flex min-h-11 items-center whitespace-nowrap">
                      <span className="rounded-full bg-teal-tint px-2.5 py-1 text-xs font-bold text-teal-ink">{chip}</span>
                    </button>
                  )}
                </article>
              );
            })}
            {!appts.length && <p className="rounded-2xl bg-soft p-4 text-sm text-ink-2">No visits booked.</p>}
          </div>
        </section>

        <section className="pt-10">
          <div className="rounded-[20px] bg-soft px-4 py-1">
            <button type="button" onClick={() => setLogOpen(!logOpen)} aria-expanded={logOpen} aria-controls="activity-log" className="flex min-h-14 w-full items-center gap-3 py-3 text-left">
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold">What CareAgent did</span>
                {!logOpen && <span className="mt-1 block truncate text-[13px] text-ink-2">{activitySummary(s)}</span>}
              </span>
              <ChevronDown aria-hidden className={`size-[18px] transition-transform ${logOpen ? "rotate-180" : ""}`} strokeWidth={2.2} />
            </button>
            {logOpen && (
              <ul id="activity-log" className="pb-3">
                {activity.map((it) => (
                  <li key={it.id} className="border-t border-[#E4E4E4] py-3">
                    <span className="block text-sm font-semibold">{it.title}</span>
                    <span className="mt-1 block text-xs text-ink-2">{it.when}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section aria-labelledby="h-call" className="pt-10">
          <h2 id="h-call" className={`${H2} mb-3`}>Quick call</h2>
          <div className="grid grid-cols-3 gap-3">
            {[
              { who: name, what: "Mobile", tel: s.onboarding.recipient.phone },
              { who: DR_LEE.shortName, what: "Office", tel: DR_LEE.phone },
              { who: "Walgreens", what: "Pharmacy", tel: PHARMACY_PHONE },
            ].map((c) => (
              <a key={c.who} href={`tel:${c.tel}`} aria-label={`Call ${c.who}`} className="flex flex-col items-center gap-1 rounded-[18px] border border-line px-2 py-4 hover:bg-soft">
                <span className="text-[15px] font-bold">{c.who}</span>
                <span className="text-xs text-ink-2">{c.what}</span>
              </a>
            ))}
          </div>
        </section>
      </div>

      <div className="sticky bottom-0 mt-auto bg-gradient-to-b from-white/0 via-white to-white px-4 pb-6 pt-3">
        <AskBox placeholder="Message CareAgent" floating onSend={(text) => setUi({ sheet: { kind: "ask", title: "Home", context: homeContext, first: text, vital: vitalsIn(text)[0] } })} />
      </div>
    </div>
  );
}

// Long press (about 0.7 s) on the logo opens the demo panel.
function LongPressLogo() {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const start = () => { timer.current = setTimeout(() => setUi({ demoOpen: true }), 700); };
  const stop = () => clearTimeout(timer.current);
  return (
    <div onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onContextMenu={(e) => e.preventDefault()} className="inline-block select-none">
      <Logo />
    </div>
  );
}
