"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { RefillMethod } from "@/services/types";
import { freshInstall } from "./seed";
import type { ActivityEntry, CareData, NeedsYouCard } from "./types";

// The one store. Everything the home shows comes from CareData, and every flow changes it through
// the actions in actions.ts, so going back home always shows the new state. CareData persists to
// localStorage; `ui` (which sheet is open, hydration) does not.

export type SheetState =
  | { kind: "booking" }
  | { kind: "refill"; medId: string }
  | { kind: "chart" }
  | { kind: "month" }
  | { kind: "ask"; title: string; context: string; first?: string; vital?: "hr" | "sleep" | "spo2" | "steps" }
  | { kind: "note" };

export interface UiState { hydrated: boolean; sheet: SheetState | null; demoOpen: boolean }

export type CareState = CareData & { ui: UiState };

export const STORE_KEY = "careagent-store-v2";

export const useCare = create<CareState>()(
  persist(
    (): CareState => ({ ...freshInstall(), ui: { hydrated: false, sheet: null, demoOpen: false } }),
    {
      name: STORE_KEY,
      version: 2,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true, // AppShell rehydrates after mount, so server and first client render match
      partialize: ({ ui: _ui, ...data }) => data,
      merge: (persisted, current) => ({ ...current, ...(persisted as Partial<CareData>), ui: current.ui }),
    },
  ),
);

export const getCare = () => useCare.getState();
export const setCare = (f: (s: CareState) => Partial<CareState>) => useCare.setState(f);
export const setUi = (p: Partial<UiState>) => useCare.setState((s) => ({ ui: { ...s.ui, ...p } }));

// ---------- small helpers used by actions ----------

let seq = 0;
export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(seq++).toString(36)}`;

export function logActivity(title: string, approved: boolean) {
  const entry: ActivityEntry = { id: newId("act"), title, at: new Date().toISOString(), approved };
  setCare((s) => ({ activityLog: [entry, ...s.activityLog] }));
}

export function upsertCard(card: NeedsYouCard, { first = false } = {}) {
  setCare((s) => {
    const exists = s.needsYou.some((c) => c.id === card.id);
    if (exists) return { needsYou: s.needsYou.map((c) => (c.id === card.id ? card : c)) };
    return { needsYou: first ? [card, ...s.needsYou] : [...s.needsYou, card] };
  });
}

export const removeCard = (id: string) => setCare((s) => ({ needsYou: s.needsYou.filter((c) => c.id !== id) }));

export const updateMed = (id: string, f: (m: CareData["meds"][number]) => CareData["meds"][number]) =>
  setCare((s) => ({ meds: s.meds.map((m) => (m.id === id ? f(m) : m)) }));

export const updateAppt = (id: string, f: (a: CareData["appointments"][number]) => CareData["appointments"][number]) =>
  setCare((s) => ({ appointments: s.appointments.map((a) => (a.id === id ? f(a) : a)) }));

export const methodLabel = (m: RefillMethod) => (m === "pickup" ? "Pickup" : "Delivery");
