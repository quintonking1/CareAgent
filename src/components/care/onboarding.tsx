"use client";

import { Check, ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { walgreens } from "@/services/client";
import type { LabelReading, Store } from "@/services/types";
import { formatPhone, monthDay } from "@/lib/format";
import { useCare } from "@/store/care-store";
import {
  choosePharmacy, confirmDraft, connectRecords, connectZocdoc, finishOnboarding, saveInsurance, saveRecipient, sendConsentLink, setDraft,
} from "@/store/onboarding";
import { SheetFrame, SheetLayout } from "./agent-sheet";
import { Camera } from "./camera";
import { PrimaryButton, RadioRow, SecondaryButton, Spinner, TextButton } from "./ui";

// First-launch setup, 8 steps. A thin teal bar shows progress; Back works on every step.

const TOTAL = 8;

function Frame({ step, title, sub, children, footer }: { step: number; title: string; sub?: string; children?: React.ReactNode; footer?: React.ReactNode }) {
  const router = useRouter();
  return (
    <main className="flex min-h-svh flex-col" aria-labelledby="ob-h">
      <div className="h-1 bg-teal-tint" role="progressbar" aria-label="Setup progress" aria-valuemin={1} aria-valuemax={TOTAL} aria-valuenow={step}>
        <div className="h-full bg-teal transition-[width] duration-300" style={{ width: `${(step / TOTAL) * 100}%` }} />
      </div>
      <header className="flex items-center justify-between px-3 pt-4">
        <button type="button" onClick={() => (step > 1 ? router.push(`/onboarding/${step === 6 ? 5 : step - 1}`) : router.back())} aria-label="Back" className="flex size-11 items-center justify-center rounded-full">
          <ChevronLeft className="size-5" strokeWidth={2.4} />
        </button>
        <span className="pr-3 text-[13px] text-ink-2">{step} of {TOTAL}</span>
      </header>
      <div className="px-5 pt-2">
        <h1 id="ob-h" className="text-[28px] font-bold leading-[1.15] tracking-[-0.6px]">{title}</h1>
        {sub && <p className="mt-2 text-base leading-[1.45] text-ink-body">{sub}</p>}
      </div>
      <div className="flex flex-1 flex-col gap-4 px-5 pt-6">{children}</div>
      {footer && <div className="sticky bottom-0 flex flex-col gap-2 bg-white px-5 pb-7 pt-4">{footer}</div>}
    </main>
  );
}

function Field({ label, value, onChange, type = "text", placeholder, autoComplete }: { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string; autoComplete?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-[13px] font-bold">{label}</label>
      <input id={id} type={type} value={value} placeholder={placeholder} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)}
        className="mt-2 min-h-12 w-full rounded-xl border border-line-strong px-3.5 text-[15px] outline-none focus:border-ink" />
    </div>
  );
}

export function Onboarding({ step }: { step: number }) {
  switch (step) {
    case 1: return <Welcome />;
    case 2: return <AskToShare />;
    case 3: return <ConnectCare />;
    case 4: return <ChoosePharmacy />;
    case 5: return <ScanBottle />;
    case 6: return <ConfirmReading />;
    case 7: return <Records />;
    default: return <AllSet />;
  }
}

// 1
function Welcome() {
  const router = useRouter();
  const r = useCare((s) => s.onboarding.recipient);
  const [name, setName] = useState(r.name);
  const [phone, setPhone] = useState(r.phone);
  return (
    <Frame step={1} title="Let's set up CareAgent for your loved one." sub="CareAgent watches his health data, keeps track of his medications and doctors, and asks you before it does anything."
      footer={<PrimaryButton size="lg" disabled={!name.trim()} onClick={() => { saveRecipient(name, phone); router.push("/onboarding/2"); }}>Continue</PrimaryButton>}>
      <Field label="Who do you care for?" value={name} onChange={setName} placeholder="Dad" autoComplete="off" />
      <Field label="Their phone number" value={phone} onChange={setPhone} type="tel" placeholder="(555) 010-0142" autoComplete="tel" />
    </Frame>
  );
}

// 2
function AskToShare() {
  const router = useRouter();
  const { recipient: r, consent } = useCare((s) => s.onboarding);
  const name = r.name || "your loved one";
  return (
    <Frame step={2} title={`Ask ${name} to share`} sub={`I'll text ${name} a link. When he says yes, his Health app shares these with you:`}
      footer={consent === "accepted"
        ? <PrimaryButton size="lg" onClick={() => router.push("/onboarding/3")}>Continue</PrimaryButton>
        : <>
            <PrimaryButton size="lg" disabled={consent === "sent"} onClick={sendConsentLink}>{consent === "sent" ? `Waiting for ${name}` : `Text ${name} the link`}</PrimaryButton>
            <p className="text-center text-xs text-ink-2">Tapping Text sends one message to {r.phone ? formatPhone(r.phone) : "his phone"}.</p>
          </>}>
      <ul className="flex flex-col divide-y divide-line rounded-[20px] border border-line">
        {["Watch heart rate, sleep and activity", "Fall alerts", "Medication list", "Upcoming visits"].map((x) => (
          <li key={x} className="flex items-center gap-3 px-4 py-3.5 text-[15px]">
            <Check aria-hidden className="size-5 shrink-0 text-teal" strokeWidth={2.4} />{x}
          </li>
        ))}
      </ul>
      <p className="text-sm text-ink-2">He can stop sharing anytime from his Health app.</p>
      <div role="status" aria-live="polite" className="flex items-center gap-2 text-sm">
        {consent === "sent" && <><Spinner /> <span>Sent. Waiting for {name} to open it.</span></>}
      </div>
    </Frame>
  );
}

// 3
function ConnectCare() {
  const router = useRouter();
  const o = useCare((s) => s.onboarding);
  const name = o.recipient.name || "your loved one";
  const [cardOpen, setCardOpen] = useState(false);
  const rows = [
    { key: "watch", title: "Apple Watch", sub: `Shared from ${name}'s Health app`, done: o.connected.watch, action: null },
    { key: "insurance", title: o.insurance?.plan ?? "Insurance", sub: o.insurance ? `Member ${o.insurance.memberId}` : "Take a photo of his insurance card", done: o.connected.insurance, action: { label: "Add card", onClick: () => setCardOpen(true) } },
    { key: "zocdoc", title: "Zocdoc", sub: "For booking doctors", done: o.connected.zocdoc, action: { label: "Connect", onClick: connectZocdoc } },
    { key: "pharmacy", title: o.pharmacy?.name ?? "Pharmacy", sub: o.pharmacy ? o.pharmacy.address : "Pick the one he uses for refills", done: o.connected.pharmacy, action: { label: "Choose", onClick: () => router.push("/onboarding/4") } },
  ];
  return (
    <Frame step={3} title={`Connect ${name}'s care`} sub="These let me book visits and refill his medications when you say so."
      footer={<PrimaryButton size="lg" disabled={!o.connected.pharmacy} onClick={() => router.push("/onboarding/5")}>Continue</PrimaryButton>}>
      <ul className="flex flex-col divide-y divide-line rounded-[20px] border border-line">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-3 px-4 py-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold">{r.title}</p>
              <p className="mt-0.5 text-[13px] text-ink-2">{r.sub}</p>
            </div>
            {r.done ? <span className="flex min-h-11 items-center gap-1 text-sm font-semibold text-ok"><Check aria-hidden className="size-4" strokeWidth={2.6} />Connected</span>
              : r.action ? <SecondaryButton className="min-h-11 shrink-0 rounded-full px-4 text-sm" onClick={r.action.onClick}>{r.action.label}</SecondaryButton>
              : <span className="text-sm text-ink-2">Waiting</span>}
          </li>
        ))}
      </ul>
      <InsuranceSheet open={cardOpen} onClose={() => setCardOpen(false)} />
    </Frame>
  );
}

function InsuranceSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [reading, setReading] = useState<LabelReading | null>(null);
  const [plan, setPlan] = useState("");
  const [member, setMember] = useState("");
  return (
    <SheetFrame open={open} onClose={onClose}>
      <SheetLayout title="Insurance card" via="Front of the card" footer={reading
        ? <><PrimaryButton size="lg" onClick={() => { saveInsurance({ ...reading, plan, memberId: member }); onClose(); }}>Save</PrimaryButton><p className="text-center text-xs text-ink-2">Nothing saves until you tap Save.</p></>
        : <p className="text-center text-xs text-ink-2">The photo is only used to read the card.</p>}>
        {open && !reading && <Camera kind="insurance_card" frameLabel="Fit the card in the frame" onRead={(r) => { setReading(r); setPlan(r.plan ?? ""); setMember(r.memberId ?? ""); }} />}
        {reading && (
          <>
            <p className="text-[15px]">Is this right?</p>
            <Field label="Plan" value={plan} onChange={setPlan} />
            <Field label="Member ID" value={member} onChange={setMember} />
          </>
        )}
      </SheetLayout>
    </SheetFrame>
  );
}

// 4
function ChoosePharmacy() {
  const router = useRouter();
  const o = useCare((s) => s.onboarding);
  const [query, setQuery] = useState(`Walgreens near ${o.recipient.address}`);
  const [stores, setStores] = useState<Store[] | null>(null);
  const [selected, setSelected] = useState<string | null>(o.pharmacy?.id ?? null);
  const search = async (q: string) => { setStores(null); setStores(await walgreens.searchStores(q)); };
  useEffect(() => { search(query); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = stores?.find((s) => s.id === selected);
  return (
    <Frame step={4} title="Choose his pharmacy"
      footer={<PrimaryButton size="lg" disabled={!chosen} onClick={() => { if (chosen) { choosePharmacy(chosen); router.push("/onboarding/3"); } }}>
        {chosen ? `Use ${chosen.name.replace("Walgreens ", "")}` : "Pick a store"}
      </PrimaryButton>}>
      <form onSubmit={(e) => { e.preventDefault(); search(query); }}>
        <Field label="Search" value={query} onChange={setQuery} />
      </form>
      <p className="text-sm text-ink-2">Only Walgreens works with CareAgent for now. More pharmacies are coming.</p>
      <div role="status" aria-live="polite">{!stores && <span className="flex items-center gap-2 text-sm"><Spinner /> Finding stores</span>}</div>
      {stores && (
        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">Walgreens stores</legend>
          {stores.map((s) => (
            <RadioRow key={s.id} name="store" checked={selected === s.id} onChange={() => setSelected(s.id)} title={s.name} sub={`${s.distanceMi} mi, ${s.hours.replace("Open ", "open ")}`} />
          ))}
        </fieldset>
      )}
    </Frame>
  );
}

// 5
function ScanBottle() {
  const router = useRouter();
  const scanned = useCare((s) => s.onboarding.scanned);
  const name = useCare((s) => s.onboarding.recipient.name || "his");
  return (
    <Frame step={5} title="Scan a pill bottle" sub={`Point the camera at the label on one of ${name === "his" ? "his" : `${name}'s`} bottles.`}
      footer={scanned.length ? <TextButton onClick={() => router.push("/onboarding/7")}>I&apos;ll add the rest later</TextButton> : undefined}>
      <SavedChips scanned={scanned} />
      <Camera kind="pill_bottle" frameLabel="Fit the label in the frame"
        onRead={(r) => { setDraft(r); router.push("/onboarding/6"); }}
        onTypeInstead={() => { setDraft(blankReading()); router.push("/onboarding/6"); }} />
    </Frame>
  );
}

const blankReading = (): LabelReading => ({ kind: "pill_bottle", drug: "", strength: "", directions: "", rxNumber: "", pharmacy: "", prescriber: "", refillsLeft: null, lastFilled: "", supplyDays: 30 });

function SavedChips({ scanned }: { scanned: LabelReading[] }) {
  if (!scanned.length) return null;
  return (
    <ul aria-label="Saved medications" className="flex flex-wrap gap-2">
      {scanned.map((m) => <li key={m.drug} className="rounded-full bg-teal-tint px-3 py-1.5 text-sm font-semibold text-teal-ink">{m.drug} {m.strength}</li>)}
    </ul>
  );
}

// 6
function ConfirmReading() {
  const router = useRouter();
  const draft = useCare((s) => s.onboarding.draft);
  const scanned = useCare((s) => s.onboarding.scanned);
  const [r, setR] = useState<LabelReading | null>(draft);
  useEffect(() => { if (!draft && !r) router.replace("/onboarding/5"); }, [draft, r, router]);
  if (!r) return null;
  const isDoc = r.kind === "document";
  const set = (k: keyof LabelReading, v: string) => setR({ ...r, [k]: k === "refillsLeft" || k === "supplyDays" ? (v === "" ? null : Number(v)) : v });
  const fields: { key: keyof LabelReading; label: string; show: string }[] = isDoc
    ? [
        { key: "summary", label: "What it says", show: r.summary ?? "" },
        { key: "prescriber", label: "Doctor", show: r.prescriber },
        { key: "lastFilled", label: "Date", show: r.lastFilled ? monthDay(r.lastFilled) : "" },
      ]
    : [
        { key: "drug", label: "Medication", show: r.drug },
        { key: "strength", label: "Strength", show: r.strength },
        { key: "directions", label: "Directions", show: r.directions },
        { key: "rxNumber", label: "Rx number", show: r.rxNumber },
        { key: "pharmacy", label: "Pharmacy", show: r.pharmacy },
        { key: "prescriber", label: "Prescriber", show: r.prescriber },
        { key: "refillsLeft", label: "Refills left", show: r.refillsLeft == null ? "" : String(r.refillsLeft) },
        { key: "lastFilled", label: "Last filled", show: r.lastFilled ? monthDay(r.lastFilled) : "" },
      ];
  const ready = isDoc ? !!r.summary : !!r.drug;
  const save = (next: string) => { confirmDraft(r); router.push(next); };
  return (
    <Frame step={6} title="Is this right?" sub={isDoc ? "Here's what I read from the document. Fix anything that's off." : "Here's what I read from the label. Fix anything that's off."}
      footer={isDoc
        ? <PrimaryButton size="lg" disabled={!ready} onClick={() => save("/onboarding/7")}>Save</PrimaryButton>
        : <>
            <PrimaryButton size="lg" disabled={!ready} onClick={() => save("/onboarding/5")}>Save and scan the next one</PrimaryButton>
            <SecondaryButton disabled={!ready} onClick={() => save("/onboarding/7")}>I&apos;ll add the rest later</SecondaryButton>
            <p className="text-center text-xs text-ink-2">Nothing saves until you tap Save.</p>
          </>}>
      {!isDoc && <SavedChips scanned={scanned} />}
      <dl className="flex flex-col divide-y divide-line rounded-[20px] border border-line">
        {fields.map((f) => <EditableRow key={String(f.key)} label={f.label} show={f.show} value={String(r[f.key] ?? "")} type={f.key === "lastFilled" ? "date" : f.key === "refillsLeft" ? "number" : "text"} onChange={(v) => set(f.key, v)} />)}
      </dl>
    </Frame>
  );
}

function EditableRow({ label, show, value, onChange, type }: { label: string; show: string; value: string; onChange: (v: string) => void; type: string }) {
  const [editing, setEditing] = useState(!show);
  const id = useId();
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <dt><label htmlFor={id} className="text-[13px] text-ink-2">{label}</label></dt>
        <dd className="mt-0.5">
          {editing
            ? <input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} onBlur={() => value && setEditing(false)} autoFocus={!!show}
                className="min-h-11 w-full rounded-xl border border-line-strong px-3 text-[15px] outline-none focus:border-ink" />
            : <span className="block text-[15px] font-semibold">{show}</span>}
        </dd>
      </div>
      {!editing && <button type="button" onClick={() => setEditing(true)} aria-label={`Edit ${label.toLowerCase()}`} className="min-h-11 shrink-0 px-2 text-sm font-semibold underline">Edit</button>}
    </div>
  );
}

// 7
function Records() {
  const router = useRouter();
  const o = useCare((s) => s.onboarding);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState(false);
  const name = o.recipient.name || "your loved one";
  return (
    <Frame step={7} title="Add his medical records" sub="Optional. Visit notes and labs help me write better visit briefs."
      footer={<PrimaryButton size="lg" onClick={() => router.push("/onboarding/8")}>{o.connected.records ? "Continue" : "Skip for now"}</PrimaryButton>}>
      {o.connected.records ? (
        <p role="status" className="rounded-2xl bg-soft p-4 text-[15px]">{o.records?.source}: {o.records?.visitNotes.length ?? 0} visit notes, {o.records?.labs.length ?? 0} labs. Allergic to {(o.records?.allergies ?? []).join(", ").toLowerCase() || "nothing listed"}.</p>
      ) : photo ? (
        <Camera kind="document" frameLabel="Fit the page in the frame" onRead={(r) => { setDraft(r); router.push("/onboarding/6"); }} />
      ) : (
        <>
          <PrimaryButton disabled={busy} onClick={async () => { setBusy(true); await connectRecords(); setBusy(false); }}>{busy ? "Connecting" : `Connect ${name}'s health records`}</PrimaryButton>
          <p className="-mt-2 text-xs text-ink-2">Through Apple Health. He approves it on his phone.</p>
          <SecondaryButton onClick={() => setPhoto(true)}>Take a photo of a document</SecondaryButton>
        </>
      )}
    </Frame>
  );
}

// 8
function AllSet() {
  const router = useRouter();
  const s = useCare();
  const o = s.onboarding;
  const name = o.recipient.name || "your loved one";
  const items = [
    o.connected.watch && `Sharing from ${name}'s Apple Watch`,
    o.insurance && `${o.insurance.plan}, member ${o.insurance.memberId}`,
    o.connected.zocdoc && "Zocdoc for booking doctors",
    o.pharmacy && `${o.pharmacy.name} for refills`,
    o.scanned.length ? `${o.scanned.length === 1 ? "1 medication" : `${o.scanned.length} medications`}: ${o.scanned.map((m) => m.drug).join(", ")}` : null,
    o.connected.records && "His health records",
  ].filter(Boolean) as string[];
  return (
    <Frame step={8} title={`You're all set, ${s.user.name}`} sub={`I'll watch ${name}'s data and ask you before I book, order or send anything.`}
      footer={<PrimaryButton size="lg" onClick={() => { finishOnboarding(); router.push("/"); }}>Go to home</PrimaryButton>}>
      <ul className="flex flex-col gap-3">
        {items.map((x) => <li key={x} className="flex items-start gap-3 text-[15px] leading-snug"><Check aria-hidden className="mt-px size-5 shrink-0 text-teal" strokeWidth={2.4} />{x}</li>)}
      </ul>
    </Frame>
  );
}
