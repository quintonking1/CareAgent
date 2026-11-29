"use client";

import type { Vitals } from "@/services/types";
import { Sparkline } from "./ui";

export type Tone = "coral" | "indigo" | "teal" | "tan";
export interface TileData { id: "hr" | "sleep" | "spo2" | "steps"; label: string; value: string; unit: string; usual: string; chip: string; tone: Tone; points: number[] }

// Each vital has its own soft tint: coral for resting heart rate when it's flagged, indigo for sleep,
// teal for blood oxygen, tan for steps.
const TONES: Record<Tone, { bg: string; fg: string; line: string; chipBg: string; chipFg: string }> = {
  coral: { bg: "bg-coral-tint", fg: "text-coral-ink", line: "#B1361A", chipBg: "bg-coral", chipFg: "text-white" },
  indigo: { bg: "bg-indigo-tint", fg: "text-indigo-ink", line: "#4A54B5", chipBg: "bg-indigo-chip", chipFg: "text-indigo-ink" },
  teal: { bg: "bg-teal-tint", fg: "text-teal-ink", line: "#0A7A74", chipBg: "bg-teal-ring", chipFg: "text-teal-ink" },
  tan: { bg: "bg-tan-tint", fg: "text-tan-ink", line: "#A8651A", chipBg: "bg-tan-chip", chipFg: "text-tan-ink" },
};

export function tilesFrom(v: Vitals): TileData[] {
  const hrUp = Math.round(((v.restingHr.today - v.restingHr.usual) / v.restingHr.usual) * 100);
  const flagged = hrUp >= 8;
  return [
    { id: "hr", label: "Resting HR", value: String(v.restingHr.today), unit: "bpm", usual: `Usual ${v.restingHr.usual}`, chip: flagged ? `+${hrUp}%` : "Normal", tone: flagged ? "coral" : "teal", points: v.restingHr.last14.slice(-11) },
    { id: "sleep", label: "Sleep", value: v.sleepHours.value.toFixed(1), unit: "h", usual: `Usual ${v.sleepHours.usual.toFixed(1)}`, chip: "Normal", tone: "indigo", points: v.sleepHours.week },
    { id: "spo2", label: "Blood oxygen", value: String(v.spo2.value), unit: "%", usual: `Usual ${v.spo2.usual}`, chip: "Normal", tone: "teal", points: v.spo2.week },
    { id: "steps", label: "Steps", value: v.steps.value.toLocaleString("en-US"), unit: "", usual: `Usual ${v.steps.usual.toLocaleString("en-US")} a day`, chip: "Normal", tone: "tan", points: v.steps.week },
  ];
}

export function VitalTile({ tile, onAsk }: { tile: TileData; onAsk: () => void }) {
  const t = TONES[tile.tone];
  return (
    <article className={`flex flex-col gap-2 rounded-[20px] p-4 ${t.bg}`} aria-label={`${tile.label}, ${tile.value} ${tile.unit}, ${tile.usual}, ${tile.chip}`}>
      <div className="flex items-center justify-between gap-1">
        <span className={`text-[13px] font-semibold ${t.fg}`}>{tile.label}</span>
        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${t.chipBg} ${t.chipFg}`}>{tile.chip}</span>
      </div>
      <p className="text-[32px] font-extrabold leading-none tracking-[-1px]">
        {tile.value}
        {tile.unit && <span className={`text-sm font-semibold tracking-normal ${t.fg}`}> {tile.unit}</span>}
      </p>
      <Sparkline points={tile.points} color={t.line} />
      <p className={`text-xs ${t.fg}`}>{tile.usual}</p>
      <button type="button" onClick={onAsk} aria-label={`Ask about ${tile.id === "hr" ? "resting heart rate" : tile.label.toLowerCase()}`}
        className={`-my-2.5 inline-flex min-h-11 items-center self-start text-[13px] font-semibold underline-offset-2 hover:underline ${t.fg}`}>
        Ask about this
      </button>
    </article>
  );
}
