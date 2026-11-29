// Dates and times are shown in Dad's time zone.
const TZ = "America/Los_Angeles";

const fmt = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString("en-US", { timeZone: TZ, ...opts });

export const weekday = (iso: string) => fmt(iso, { weekday: "long" }); // Thursday
export const dayLabel = (iso: string) => fmt(iso, { weekday: "short", month: "short", day: "numeric" }); // Thu, Dec 3
export const timeLabel = (iso: string) => fmt(iso, { hour: "numeric", minute: "2-digit" }); // 10:00 AM
export const monthShort = (iso: string) => fmt(iso, { month: "short" }).toUpperCase(); // DEC
export const dayOfMonth = (iso: string) => fmt(iso, { day: "numeric" }); // 3

// "Thu 10 AM", "Fri 8:30 AM"
export function shortSlot(iso: string) {
  const t = fmt(iso, { hour: "numeric", minute: "2-digit" }).replace(":00", "");
  return `${fmt(iso, { weekday: "short" })} ${t}`;
}

// "Oct 29"
export const monthDay = (ymdOrIso: string) =>
  new Date(ymdOrIso.length === 10 ? `${ymdOrIso}T12:00:00Z` : ymdOrIso).toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric" });

// "Today, 7:40 AM", "Mon, Nov 16"
export function activityTime(iso: string, now = new Date()) {
  const sameDay = fmt(iso, { year: "numeric", month: "numeric", day: "numeric" }) === now.toLocaleString("en-US", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric" });
  return sameDay ? `Today, ${timeLabel(iso)}` : dayLabel(iso);
}

export function greeting(now = new Date()) {
  const h = Number(now.toLocaleString("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }));
  if (h < 12) return { hello: "Good morning", when: "This morning" };
  if (h < 17) return { hello: "Good afternoon", when: "Today" };
  return { hello: "Good evening", when: "Tonight" };
}

export const isMorning = (iso: string) => Number(fmt(iso, { hour: "numeric", hourCycle: "h23" })) < 12;

// "5550100142" -> "(555) 010-0142"
export function formatPhone(p: string) {
  const d = p.replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p;
}
