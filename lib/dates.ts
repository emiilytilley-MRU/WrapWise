// Occasion dates, need-by dates and how much time is left

export type OccasionSetting = { date?: string; leadDays?: number; yearly?: boolean; wrap?: number };
export type OccasionSettings = Record<string, OccasionSetting>;

// Occasions that come back every year on a date the user enters
const YEARLY = ["Birthday", "Anniversary"];

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

// nth Sunday of a month (month is 0-based)
function nthSunday(year: number, month: number, n: number) {
  const first = new Date(year, month, 1);
  const offset = (7 - first.getDay()) % 7;
  return new Date(year, month, 1 + offset + (n - 1) * 7);
}

// Holidays with a fixed or calculated date (Canada)
function holidayDate(occasion: string, year: number): Date | null {
  switch (occasion) {
    case "Christmas":
      return new Date(year, 11, 25);
    case "Valentine's Day":
      return new Date(year, 1, 14);
    case "Mother's Day":
      return nthSunday(year, 4, 2); // 2nd Sunday of May
    case "Father's Day":
      return nthSunday(year, 5, 3); // 3rd Sunday of June
    default:
      return null;
  }
}

export function isHoliday(occasion: string) {
  return holidayDate(occasion, 2026) !== null;
}

export function isYearly(occasion: string, settings?: OccasionSettings | null) {
  return YEARLY.includes(occasion) || isHoliday(occasion) || Boolean(settings?.[occasion]?.yearly);
}

function parseDate(text: string): Date | null {
  const m = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

// The next time this occasion happens (today counts), or null if no date is known
export function nextOccasionDate(occasion: string, settings: OccasionSettings | null, today = new Date()): Date | null {
  const t = startOfDay(today);
  if (isHoliday(occasion)) {
    const thisYear = holidayDate(occasion, t.getFullYear())!;
    return thisYear >= t ? thisYear : holidayDate(occasion, t.getFullYear() + 1);
  }
  const saved = settings?.[occasion]?.date;
  if (!saved) return null;
  const d = parseDate(saved);
  if (!d) return null;
  if (YEARLY.includes(occasion) || settings?.[occasion]?.yearly) {
    let next = new Date(t.getFullYear(), d.getMonth(), d.getDate());
    if (next < t) next = new Date(t.getFullYear() + 1, d.getMonth(), d.getDate());
    return next;
  }
  // One-time occasions (graduation, farewell...) only count if they haven't passed
  return d >= t ? d : null;
}

export function leadDaysFor(occasion: string, settings: OccasionSettings | null) {
  return Math.max(0, settings?.[occasion]?.leadDays ?? 0);
}

export function daysBetween(from: Date, to: Date) {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS);
}

export type Timing = {
  occasionDate: Date;
  needBy: Date;
  daysUntilOccasion: number;
  daysLeft: number; // days until the need-by date
  urgency: "normal" | "soon" | "rush" | "late";
};

export function timingFor(occasion: string, settings: OccasionSettings | null, today = new Date()): Timing | null {
  const occasionDate = nextOccasionDate(occasion, settings, today);
  if (!occasionDate) return null;
  const needBy = new Date(occasionDate.getTime() - leadDaysFor(occasion, settings) * DAY_MS);
  const daysLeft = daysBetween(today, needBy);
  const urgency = daysLeft < 0 ? "late" : daysLeft <= 4 ? "rush" : daysLeft <= 10 ? "soon" : "normal";
  return { occasionDate, needBy, daysUntilOccasion: daysBetween(today, occasionDate), daysLeft, urgency };
}

export function formatDay(d: Date) {
  return d.toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" });
}

export function inDays(n: number) {
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n < 0) return `${Math.abs(n)} days ago`;
  return `in ${n} days`;
}

// A calendar reminder (.ics) one week before the need-by date
export function calendarFile(personName: string, occasion: string, timing: Timing) {
  const remind = new Date(Math.max(Date.now(), timing.needBy.getTime() - 7 * DAY_MS));
  const ymd = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const next = new Date(remind.getTime() + DAY_MS);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//WrapWise//Gift reminder//EN",
    "BEGIN:VEVENT",
    `UID:${ymd(remind)}-${personName.replace(/\W/g, "")}-${occasion.replace(/\W/g, "")}@wrapwise`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(remind)}`,
    `DTEND;VALUE=DATE:${ymd(next)}`,
    `SUMMARY:Buy ${personName}'s ${occasion} gift (WrapWise)`,
    `DESCRIPTION:${occasion} is ${formatDay(timing.occasionDate)}. You wanted the gift by ${formatDay(timing.needBy)}.`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
