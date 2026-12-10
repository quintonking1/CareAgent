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
    // The whole tile opens its chart; the button below is the keyboard and screen reader target.
    <article onClick={onAsk} className={`flex cursor-pointer flex-col gap-2 rounded-[20px] p-4 transition-transform active:scale-[0.98] ${t.bg}`} aria-label={`${tile.label}, ${tile.value} ${tile.unit}, ${tile.usual}, ${tile.chip}`}>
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
      <button type="button" onClick={(e) => { e.stopPropagation(); onAsk(); }} aria-label={`Ask about ${tile.id === "hr" ? "resting heart rate" : tile.label.toLowerCase()}`}
        className={`-my-2.5 inline-flex min-h-11 items-center self-start text-[13px] font-semibold underline-offset-2 hover:underline ${t.fg}`}>
        Ask about this
      </button>
    </article>
  );
}

export type VitalId = TileData["id"];

// Which homepage chart a question is about, if any. Used to show that chart in the sheet when someone
// types a question rather than tapping a tile.
const VITAL_WORDS: [VitalId, RegExp][] = [
  ["hr", /\b(heart|pulse|bpm|hr)\b/i],
  ["sleep", /\b(sleep|slept|sleeping|rest(ed)?|nap)\b/i],
  ["spo2", /\b(oxygen|o2|spo2|sp02|blood ox|saturation|breathing)\b/i],
  ["steps", /\b(steps?|walk(ed|ing)?|activity|active|moving)\b/i],
];
export function vitalsIn(text: string): VitalId[] {
  return VITAL_WORDS.filter(([, re]) => re.test(text)).map(([id]) => id);
}

// The full-size version of a homepage tile, shown at the top of the ask sheet and inline in the thread.
// Heart rate uses its 14-day history; the others use the week. The dashed line is the person's usual.
export function VitalChart({ id, vitals }: { id: VitalId; vitals: Vitals }) {
  const tile = tilesFrom(vitals).find((t) => t.id === id)!;
  const t = TONES[tile.tone];
  const usual = { hr: vitals.restingHr.usual, sleep: vitals.sleepHours.usual, spo2: vitals.spo2.usual, steps: vitals.steps.usual }[id];
  const points = id === "hr" ? vitals.restingHr.last14 : tile.points;
  const range = id === "hr" ? "Last 14 days" : `Last ${points.length} days`;
  const W = 300, H = 80, pad = 6;
  const lo = Math.min(usual, ...points), hi = Math.max(usual, ...points), span = hi - lo || 1;
  const x = (i: number) => +((i / Math.max(points.length - 1, 1)) * (W - pad * 2) + pad).toFixed(1);
  const y = (v: number) => +(H - pad - ((v - lo) / span) * (H - pad * 2)).toFixed(1);
  const usualText = id === "steps" ? usual.toLocaleString("en-US") : String(usual);
  const unit = tile.unit === "%" ? "%" : tile.unit && ` ${tile.unit}`;
  return (
    <figure className={`rounded-[18px] p-3.5 ${t.bg}`}>
      <div className={`flex items-center justify-between text-xs font-semibold ${t.fg}`}><span>{tile.label}</span><span>{range}</span></div>
      <p className="mt-1.5 text-base font-extrabold">{tile.value}{unit} today</p>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" role="img" className="mt-1.5"
        aria-label={`${tile.label}, ${range.toLowerCase()}: ${points.join(", ")}. Usual ${usualText}.`}>
        <line x1="0" y1={y(usual)} x2={W} y2={y(usual)} stroke={t.line} strokeOpacity="0.4" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        <polyline points={points.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={t.line} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <circle cx={x(points.length - 1)} cy={y(points[points.length - 1])} r="3.5" fill={t.line} />
      </svg>
      <figcaption className={`mt-1 text-xs ${t.fg}`}>Dashed line is the usual, {usualText}{unit}</figcaption>
    </figure>
  );
}
