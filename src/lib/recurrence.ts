import type { CalendarEventInput } from '../../shared/schemas.ts';

export interface ParsedRRule {
  freq: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  interval: number;
  count?: number;
  untilIso?: string;
  byDay?: string[]; // e.g., ['MO', 'WE', 'FR'] or ['1MO', '-1FR']
  byMonthDay?: number[];
}

export interface EventInstanceOverride {
  title?: string;
  startIso?: string;
  endIso?: string;
  location?: string;
  cancelled?: boolean;
}

export interface ExpandedCalendarEvent {
  instanceId: string;
  eventId: string;
  occurrenceDateIso: string;
  title: string;
  description: string;
  calendarId: string;
  startIso: string;
  endIso: string;
  allDay: boolean;
  timeZone: string;
  location: string;
  isRecurring: boolean;
  rrule: string | null;
  linkedTaskId: string | null;
  reminderMinutes: number | null;
  isDemo: boolean;
}

const WEEKDAY_MAP: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};

const REVERSE_WEEKDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

export function weekdayCodeFromDate(date: Date): string {
  return REVERSE_WEEKDAY[date.getUTCDay()];
}

export function parseRRule(raw: string | null | undefined): ParsedRRule | null {
  if (!raw || !raw.trim()) return null;
  const cleaned = raw.trim().replace(/^RRULE:/i, '');
  const parts = cleaned.split(';').filter(Boolean);
  let freq: ParsedRRule['freq'] | null = null;
  let interval = 1;
  let count: number | undefined;
  let untilIso: string | undefined;
  let byDay: string[] | undefined;
  let byMonthDay: number[] | undefined;

  for (const part of parts) {
    const [kRaw, vRaw] = part.split('=');
    if (!kRaw || !vRaw) continue;
    const key = kRaw.toUpperCase().trim();
    const val = vRaw.toUpperCase().trim();
    if (key === 'FREQ' && (val === 'DAILY' || val === 'WEEKLY' || val === 'MONTHLY' || val === 'YEARLY')) {
      freq = val;
    } else if (key === 'INTERVAL') {
      const n = Number.parseInt(val, 10);
      if (Number.isFinite(n) && n >= 1 && n <= 365) interval = n;
    } else if (key === 'COUNT') {
      const n = Number.parseInt(val, 10);
      if (Number.isFinite(n) && n >= 1 && n <= 500) count = n;
    } else if (key === 'UNTIL') {
      // Accepts YYYY-MM-DD or YYYYMMDD...
      if (/^\d{4}-\d{2}-\d{2}/.test(val)) {
        untilIso = val.slice(0, 10);
      } else if (/^\d{8}/.test(val)) {
        untilIso = `${val.slice(0, 4)}-${val.slice(4, 6)}-${val.slice(6, 8)}`;
      }
    } else if (key === 'BYDAY') {
      byDay = val.split(',').map((s) => s.trim()).filter(Boolean);
    } else if (key === 'BYMONTHDAY') {
      byMonthDay = val
        .split(',')
        .map((s) => Number.parseInt(s, 10))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 31);
    }
  }

  if (!freq) return null;
  return { freq, interval, count, untilIso, byDay, byMonthDay };
}

export function buildRRuleString(rule: ParsedRRule): string {
  const tokens: string[] = [`FREQ=${rule.freq}`];
  if (rule.interval > 1) tokens.push(`INTERVAL=${rule.interval}`);
  if (rule.byDay && rule.byDay.length > 0) tokens.push(`BYDAY=${rule.byDay.join(',')}`);
  if (rule.byMonthDay && rule.byMonthDay.length > 0) tokens.push(`BYMONTHDAY=${rule.byMonthDay.join(',')}`);
  if (rule.count) tokens.push(`COUNT=${rule.count}`);
  if (rule.untilIso) tokens.push(`UNTIL=${rule.untilIso}`);
  return tokens.join(';');
}

function parseDatePart(iso: string): { year: number; month: number; day: number; timeSuffix: string } {
  const datePart = iso.slice(0, 10);
  const [y, m, d] = datePart.split('-').map((n) => Number.parseInt(n, 10));
  const timeSuffix = iso.length > 10 ? iso.slice(10) : '';
  return { year: y, month: m, day: d, timeSuffix };
}

function formatUtcDateIso(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysBetweenDates(aIso: string, bIso: string): number {
  const a = new Date(`${aIso}T00:00:00Z`).getTime();
  const b = new Date(`${bIso}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return formatUtcDateIso(d);
}

function matchesNthWeekday(date: Date, token: string): boolean {
  const match = token.match(/^(-?\d+)?([A-Z]{2})$/);
  if (!match) return false;
  const ordStr = match[1];
  const dayCode = match[2];
  const targetDow = WEEKDAY_MAP[dayCode];
  if (targetDow === undefined || date.getUTCDay() !== targetDow) return false;
  if (!ordStr) return true;
  const ord = Number.parseInt(ordStr, 10);
  const dayOfMonth = date.getUTCDate();
  if (ord > 0) {
    const occurrenceIndex = Math.floor((dayOfMonth - 1) / 7) + 1;
    return occurrenceIndex === ord;
  }
  // Negative ordinal e.g., -1FR = last Friday of month
  const daysInMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  const remainingWeeks = Math.floor((daysInMonth - dayOfMonth) / 7) + 1;
  return remainingWeeks === Math.abs(ord);
}

export function parseOverrides(overridesJson: string | undefined): Record<string, EventInstanceOverride> {
  if (!overridesJson || !overridesJson.trim()) return {};
  try {
    const parsed = JSON.parse(overridesJson) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, EventInstanceOverride>;
    }
  } catch {
    // ignore invalid json
  }
  return {};
}

export function expandEventInstances(
  eventId: string,
  event: CalendarEventInput,
  rangeStartIso: string,
  rangeEndIso: string
): ExpandedCalendarEvent[] {
  const startInfo = parseDatePart(event.startIso);
  const endInfo = parseDatePart(event.endIso);
  const eventStartDate = event.startIso.slice(0, 10);
  const durationDays = Math.max(0, daysBetweenDates(eventStartDate, event.endIso.slice(0, 10)));
  const exdatesSet = new Set(event.exdates ?? []);
  const overrides = parseOverrides(event.overridesJson);

  const rule = parseRRule(event.rrule);
  if (!rule) {
    if (event.endIso.slice(0, 10) < rangeStartIso || eventStartDate > rangeEndIso) {
      return [];
    }
    if (exdatesSet.has(eventStartDate)) return [];
    const ov = overrides[eventStartDate];
    if (ov?.cancelled) return [];
    return [
      {
        instanceId: `${eventId}_${eventStartDate}`,
        eventId,
        occurrenceDateIso: eventStartDate,
        title: ov?.title ?? event.title,
        description: event.description,
        calendarId: event.calendarId,
        startIso: ov?.startIso ?? event.startIso,
        endIso: ov?.endIso ?? event.endIso,
        allDay: event.allDay,
        timeZone: event.timeZone,
        location: ov?.location ?? event.location,
        isRecurring: false,
        rrule: null,
        linkedTaskId: event.linkedTaskId,
        reminderMinutes: event.reminderMinutes,
        isDemo: event.isDemo,
      },
    ];
  }

  const results: ExpandedCalendarEvent[] = [];
  const startUtc = new Date(`${eventStartDate}T00:00:00Z`);
  const effectiveEnd = rule.untilIso && rule.untilIso < rangeEndIso ? rule.untilIso : rangeEndIso;
  let emittedBeforeOrDuringRange = 0;

  // Iterate day by day up to a hard safety cap (730 days past start or range end)
  const totalDaysLimit = Math.min(1825, Math.max(0, daysBetweenDates(eventStartDate, effectiveEnd)) + 1);

  for (let offset = 0; offset < totalDaysLimit; offset++) {
    const currDate = new Date(startUtc.getTime());
    currDate.setUTCDate(startUtc.getUTCDate() + offset);
    const currIso = formatUtcDateIso(currDate);
    if (currIso > effectiveEnd) break;

    let matches = false;

    if (rule.freq === 'DAILY') {
      matches = offset % rule.interval === 0;
    } else if (rule.freq === 'WEEKLY') {
      const startDow = startUtc.getUTCDay();
      const targetDays =
        rule.byDay && rule.byDay.length > 0
          ? rule.byDay.map((d) => WEEKDAY_MAP[d.slice(-2)]).filter((n) => n !== undefined)
          : [startDow];
      // Week index relative to week starting at startUtc
      const weekIndex = Math.floor(offset / 7);
      if (weekIndex % rule.interval === 0 && targetDays.includes(currDate.getUTCDay())) {
        matches = true;
      }
    } else if (rule.freq === 'MONTHLY') {
      const monthsDiff =
        (currDate.getUTCFullYear() - startUtc.getUTCFullYear()) * 12 +
        (currDate.getUTCMonth() - startUtc.getUTCMonth());
      if (monthsDiff >= 0 && monthsDiff % rule.interval === 0) {
        if (rule.byDay && rule.byDay.length > 0) {
          matches = rule.byDay.some((token) => matchesNthWeekday(currDate, token));
        } else {
          const targetDays = rule.byMonthDay && rule.byMonthDay.length > 0 ? rule.byMonthDay : [startInfo.day];
          matches = targetDays.includes(currDate.getUTCDate());
        }
      }
    } else if (rule.freq === 'YEARLY') {
      const yearsDiff = currDate.getUTCFullYear() - startUtc.getUTCFullYear();
      if (
        yearsDiff >= 0 &&
        yearsDiff % rule.interval === 0 &&
        currDate.getUTCMonth() + 1 === startInfo.month &&
        currDate.getUTCDate() === startInfo.day
      ) {
        matches = true;
      }
    }

    if (!matches) continue;

    emittedBeforeOrDuringRange += 1;
    if (rule.count && emittedBeforeOrDuringRange > rule.count) break;
    if (exdatesSet.has(currIso)) continue;

    const occEndDate = addDaysIso(currIso, durationDays);
    if (occEndDate < rangeStartIso || currIso > rangeEndIso) continue;

    const ov = overrides[currIso];
    if (ov?.cancelled) continue;

    const occStartIso = ov?.startIso ?? `${currIso}${startInfo.timeSuffix}`;
    const occEndIso = ov?.endIso ?? `${occEndDate}${endInfo.timeSuffix}`;

    results.push({
      instanceId: `${eventId}_${currIso}`,
      eventId,
      occurrenceDateIso: currIso,
      title: ov?.title ?? event.title,
      description: event.description,
      calendarId: event.calendarId,
      startIso: occStartIso,
      endIso: occEndIso,
      allDay: event.allDay,
      timeZone: event.timeZone,
      location: ov?.location ?? event.location,
      isRecurring: true,
      rrule: event.rrule,
      linkedTaskId: event.linkedTaskId,
      reminderMinutes: event.reminderMinutes,
      isDemo: event.isDemo,
    });
  }

  return results;
}
