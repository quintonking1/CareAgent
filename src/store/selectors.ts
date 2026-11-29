import { activityTime, dayLabel, greeting, monthDay, timeLabel } from "@/lib/format";
import type { CareState } from "./care-store";
import type { Appointment, Med } from "./types";

// Derived text for the home. Pure functions of the store, so the home always matches the data.

export const recipientName = (s: Pick<CareState, "onboarding">) => s.onboarding.recipient.name || "your loved one";

export function headline(s: CareState, now = new Date()) {
  const { hello, when } = greeting(now);
  const name = recipientName(s);
  if (s.headline.override) return `${hello}, ${s.user.name}. ${s.headline.override.replace("Dad", name)}`;
  return `${hello}, ${s.user.name}. ${when} ${name}'s mostly okay`;
}

export function subline(s: CareState) {
  const v = s.vitals;
  if (s.headline.override) return "You talked to him after the fall alert. His other readings look normal.";
  if (!v) return "Waiting for his Apple Watch to sync.";
  const high = v.restingHr.today - v.restingHr.usual >= 5;
  return high
    ? "His resting heart rate has climbed for 5 days. Sleep and steps look normal this week."
    : "His heart rate, sleep and steps look normal this week.";
}

export function syncText(s: CareState, now = new Date()) {
  if (!s.vitals) return null;
  const h = Math.max(1, Math.round((now.getTime() - Date.parse(s.vitals.lastSync)) / 3600_000));
  return h < 24 ? `Apple Watch synced ${h}h ago` : `Apple Watch last synced ${dayLabel(s.vitals.lastSync)}`;
}

export function medNote(m: Med): { text: string; tone: "alert" | "ok" | "plain" } {
  if (m.isNew) return { text: "New from Dr. Lee", tone: "ok" };
  switch (m.refill.status) {
    case "due": return { text: `${m.daysLeft} days left`, tone: "alert" };
    case "sent": return { text: "Sent to Walgreens", tone: "ok" };
    case "ready": return { text: m.refill.method === "pickup" ? "Ready for pickup Wed" : "Arrives Thu", tone: "ok" };
    default: return { text: `${m.daysLeft} days left`, tone: "plain" };
  }
}

export function upcoming(s: CareState) {
  return [...s.appointments].filter((a) => !a.notes).sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export function apptChip(a: Appointment): string | null {
  if (!a.briefQuestions.length) return null;
  if (a.brief === "ready") return "Review brief";
  if (a.brief === "marked") return "Brief ready";
  const before = new Date(Date.parse(a.startTime) - 24 * 3600_000);
  return `Brief ${before.toLocaleDateString("en-US", { weekday: "short", timeZone: "America/Los_Angeles" })}`;
}

export const apptLine = (a: Appointment) => `${a.specialty}, ${dayLabel(a.startTime).split(",")[0]} ${timeLabel(a.startTime)}`;

export function activityRows(s: CareState, now = new Date()) {
  return s.activityLog.map((e) => ({ ...e, when: `${activityTime(e.at, now)}${e.approved ? ", you approved" : ""}` }));
}

export function activitySummary(s: CareState) {
  const items = s.activityLog;
  if (!items.length) return "Nothing yet";
  return items.slice(0, 2).map((a) => a.title).join(", then ") + (items.length > 2 ? `, and ${items.length - 2} more` : "");
}

export const lastFilled = (m: Med) => (m.lastFilled ? monthDay(m.lastFilled) : "");
