"use client";

import { ChevronLeft, X } from "lucide-react";
import { Dialog as SheetPrimitive } from "radix-ui";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { PendingAction } from "@/lib/blocks";
import type { Step } from "@/store/types";
import type { AskTurn } from "./use-ask";
import { AgentMark, AskBox, Chip, PrimaryButton, ProgressSteps, UserBubble } from "./ui";

// The shared bottom sheet. SheetFrame is the dialog itself and stays mounted while its content
// changes, so the chart sheet can expand to the month view and then turn into the booking task
// without closing. It slides up over the dimmed home; swipe the handle down, tap outside, press Esc
// or tap X to close. Radix Dialog gives it role="dialog" and focus trapping.

const FrameContext = createContext<{ dragProps: React.HTMLAttributes<HTMLDivElement> }>({ dragProps: {} });

export function SheetFrame({ open, onClose, tall, fit, children }: { open: boolean; onClose: () => void; tall?: boolean; fit?: boolean; children: React.ReactNode }) {
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const dragProps: React.HTMLAttributes<HTMLDivElement> = {
    onPointerDown: (e) => { start.current = e.clientY; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); },
    onPointerMove: (e) => { if (start.current !== null) setDrag(Math.max(0, e.clientY - start.current)); },
    onPointerUp: () => { if (drag > 110) onClose(); start.current = null; setDrag(0); },
    onPointerCancel: () => { start.current = null; setDrag(0); },
  };
  return (
    <SheetPrimitive.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetPrimitive.Portal>
        <SheetPrimitive.Overlay className="fixed inset-0 z-40 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <SheetPrimitive.Content
          aria-describedby={undefined}
          onFocusOutside={(e) => e.preventDefault()}
          style={drag ? { transform: `translateY(${drag}px)`, transition: "none" } : undefined}
          className={cn(
            "font-care fixed inset-x-0 bottom-0 z-50 mx-auto flex max-w-[430px] flex-col rounded-t-[28px] bg-white text-ink shadow-sheet outline-none transition-[top,transform] duration-300",
            "data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:duration-300 data-[state=closed]:duration-200",
            tall ? "top-6" : fit ? "max-h-[85svh]" : "top-16",
          )}
        >
          <FrameContext.Provider value={{ dragProps }}>{children}</FrameContext.Provider>
        </SheetPrimitive.Content>
      </SheetPrimitive.Portal>
    </SheetPrimitive.Root>
  );
}

// Header (agent mark, task title, source line, close), scrolling body, and footer.
export function SheetLayout({ title, via, onBack, footer, children, scrollKey }: {
  title: string;
  via?: string;
  onBack?: () => void;
  footer: React.ReactNode;
  children: React.ReactNode;
  scrollKey?: unknown;
}) {
  const { dragProps } = useContext(FrameContext);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = body.current;
    if (el && scrollKey) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [scrollKey]);
  return (
    <>
      <div {...dragProps} className="flex shrink-0 cursor-grab touch-none justify-center pb-1 pt-2.5" aria-hidden>
        <span className="h-[5px] w-10 rounded-full bg-line-strong" />
      </div>
      <div className="flex shrink-0 items-center justify-between gap-2 px-5 pt-1">
        {onBack && (
          <button type="button" onClick={onBack} aria-label="Back" className="-ml-3 flex size-11 shrink-0 items-center justify-center rounded-full">
            <ChevronLeft className="size-5" strokeWidth={2.4} />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <SheetPrimitive.Title className="flex items-center gap-2 text-lg font-bold">
            {!onBack && <AgentMark />}
            {title}
          </SheetPrimitive.Title>
          {via && <p className={cn("mt-0.5 text-[13px] text-ink-2", !onBack && "ml-[26px]")}>{via}</p>}
        </div>
        <SheetPrimitive.Close aria-label="Close" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-soft">
          <X className="size-4" strokeWidth={2.4} />
        </SheetPrimitive.Close>
      </div>
      <div ref={body} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pb-2 pt-5">{children}</div>
      <div className="flex shrink-0 flex-col gap-3 border-t border-[#F0F0F0] px-4 pb-6 pt-3">{footer}</div>
    </>
  );
}

export function AgentProgress({ steps }: { steps: Step[] }) {
  return <ProgressSteps steps={steps} className="rounded-[18px] bg-soft p-4" />;
}

export function AgentMessage({ children }: { children: React.ReactNode }) {
  return <div className="text-[15px] leading-normal [&>p+p]:mt-2">{children}</div>;
}

export function NotADoctor() {
  return <p className="text-xs text-ink-2">I&apos;m not a doctor. If he has chest pain or shortness of breath, call 911.</p>;
}

export interface ChipSpec { label: string; onClick: () => void; active?: boolean }

export function ChipRow({ chips, disabled }: { chips: ChipSpec[]; disabled?: boolean }) {
  if (!chips.length) return null;
  return (
    <div className="flex flex-wrap gap-2 pb-2">
      {chips.map((c) => <Chip key={c.label} onClick={c.onClick} active={c.active} disabled={disabled}>{c.label}</Chip>)}
    </div>
  );
}

// Questions asked in this sheet and the agent's answers, with its steps while it works. When the agent
// proposes an action (a write tool), it shows as an approval button: only a tap runs it.
export function AskThread({ turns, onApprove, onRetry, beforeAnswer }: {
  turns: AskTurn[];
  onRetry?: (t: AskTurn) => void;
  onApprove?: (a: PendingAction) => Promise<void> | void;
  beforeAnswer?: (t: AskTurn) => React.ReactNode; // e.g. the chart a question is about
}) {
  return (
    <>
      {turns.map((t) => (
        <div key={t.id} className="flex flex-col gap-3">
          <UserBubble>{t.question}</UserBubble>
          {beforeAnswer?.(t)}
          {t.pending && !t.answer && <AgentProgress steps={t.steps} />}
          {t.answer && <AgentMessage><p data-testid={t.pending ? undefined : "agent-answer"} className="whitespace-pre-line">{t.answer}</p></AgentMessage>}
          {t.error && (
            <div role="alert" className="rounded-[18px] border border-coral-line bg-coral-tint p-4 text-coral-ink">
              <p className="text-sm font-semibold">CareAgent couldn&apos;t answer.</p>
              <p className="mt-1 text-sm">{t.error}</p>
              {onRetry && <button type="button" onClick={() => onRetry(t)} className="mt-2 min-h-11 text-sm font-semibold underline underline-offset-2">Try again</button>}
            </div>
          )}
          {t.actions.map((a) => <ProposedAction key={a.id} action={a} onApprove={onApprove} />)}
        </div>
      ))}
    </>
  );
}

function ProposedAction({ action, onApprove }: { action: PendingAction; onApprove?: (a: PendingAction) => Promise<void> | void }) {
  const [state, setState] = useState<"idle" | "running" | "done">("idle");
  const text = action.kind === "draft_note" ? String(action.payload.text ?? "") : "";
  return (
    <div className="rounded-[18px] border border-line p-4">
      <p className="text-sm text-ink-body">{action.summary}</p>
      {text && <p className="mt-2 whitespace-pre-line rounded-xl bg-soft p-3 text-sm leading-snug">{text}</p>}
      <PrimaryButton className="mt-3 w-full" disabled={!onApprove || state !== "idle"}
        onClick={async () => { setState("running"); await onApprove?.(action); setState("done"); }}>
        {state === "done" ? "Done" : action.label}
      </PrimaryButton>
      <p className="mt-2 text-center text-xs text-ink-2">{action.note}</p>
    </div>
  );
}

// Footer: the approval button, the consent line under it, and the ask box.
export function SheetFooter({ action, placeholder, onAsk, busy }: {
  action?: { label: string; note: string; onClick: () => void; disabled?: boolean };
  placeholder: string;
  onAsk: (q: string) => void;
  busy?: boolean;
}) {
  return (
    <>
      {action && (
        <div>
          <PrimaryButton size="lg" className="w-full" onClick={action.onClick} disabled={action.disabled}>{action.label}</PrimaryButton>
          <p className="mt-2 text-center text-xs text-ink-2">{action.note}</p>
        </div>
      )}
      <AskBox placeholder={placeholder} onSend={onAsk} disabled={busy} />
    </>
  );
}
