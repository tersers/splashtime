import type { ClassGroup } from './model';
import { addDays, ICS_DAYS, weekdayOf } from './time';

const TZID = 'America/Vancouver';

const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  `TZID:${TZID}`,
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:-0800',
  'TZOFFSETTO:-0700',
  'TZNAME:PDT',
  'DTSTART:19700308T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:-0700',
  'TZOFFSETTO:-0800',
  'TZNAME:PST',
  'DTSTART:19701101T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
];

export function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Folds content lines at 75 octets, per RFC 5545. */
export function foldLine(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let current = '';
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // continuation lines start with a space
    if (size + n > limit) {
      out.push(current);
      current = '';
      size = 0;
    }
    current += ch;
    size += n;
  }
  out.push(current);
  return out.join('\r\n ');
}

function localStamp(date: string, minutes: number): string {
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  return `${date.replace(/-/g, '')}T${hh}${mm}00`;
}

function utcStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function calendar(events: string[][]): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Splashtime//Swim lesson planner//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...VTIMEZONE];
  for (const e of events) lines.push(...e);
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

function registrationUrl(g: ClassGroup): string {
  return g.program.registrationUrl ?? g.session.registrationUrl;
}

function courseCodes(g: ClassGroup): string {
  return g.sections.map((s) => s.courseCode).filter(Boolean).join(', ');
}

/** First date on or after the class's start that falls on one of its days. */
export function firstClassDate(g: ClassGroup): string {
  let d = g.startDate;
  for (let i = 0; i < 7 && !g.days.includes(weekdayOf(d)); i++) d = addDays(d, 1);
  return d;
}

function classEvent(g: ClassGroup, kidName: string, now: Date): string[] {
  const first = firstClassDate(g);
  // UNTIL must be UTC when DTSTART has a TZID; the morning after the last day (UTC) covers PST and PDT.
  const until = `${addDays(g.endDate, 1).replace(/-/g, '')}T075959Z`;
  const codes = courseCodes(g);
  const description = [
    `${g.program.name} for ${kidName} at ${g.pool.name}.`,
    g.parentInWater ? 'A parent joins in the water.' : '',
    codes ? `Course code${g.sections.length > 1 ? 's' : ''}: ${codes}` : '',
    `Register: ${registrationUrl(g)}`,
    'Check the pool for holiday closures.',
  ]
    .filter(Boolean)
    .join('\n');
  return [
    'BEGIN:VEVENT',
    `UID:class-${g.key.replace(/[^a-zA-Z0-9-]/g, '-')}-${kidName.replace(/[^a-zA-Z0-9]/g, '')}@splashtime`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART;TZID=${TZID}:${localStamp(first, g.start)}`,
    `DTEND;TZID=${TZID}:${localStamp(first, g.end)}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${g.days.map((d) => ICS_DAYS[d]).join(',')};UNTIL=${until}`,
    `SUMMARY:${escapeText(`${g.program.name} (${kidName})`)}`,
    `LOCATION:${escapeText(`${g.pool.name}, ${g.pool.address}`)}`,
    `DESCRIPTION:${escapeText(description)}`,
    `URL:${registrationUrl(g)}`,
    'END:VEVENT',
  ];
}

export function classScheduleIcs(g: ClassGroup, kidName: string, now = new Date()): string {
  return calendar([classEvent(g, kidName, now)]);
}

/** Needs `g.session.registrationOpens`; callers only offer the reminder when it's known. */
function reminderEvent(g: ClassGroup, kidName: string, now: Date): string[] {
  const opens = g.session.registrationOpens;
  if (!opens) throw new Error(`No registration date for ${g.session.id}`);
  const [date, time] = opens.split('T');
  const [h, m] = time.split(':').map(Number);
  const start = h * 60 + m;
  const codes = courseCodes(g);
  const description = [
    `Registration opens for ${g.program.name} (${kidName}) at ${g.pool.name}.`,
    codes ? `Course code${g.sections.length > 1 ? 's' : ''}: ${codes}` : '',
    `Register: ${registrationUrl(g)}`,
  ]
    .filter(Boolean)
    .join('\n');
  return [
    'BEGIN:VEVENT',
    `UID:register-${g.key.replace(/[^a-zA-Z0-9-]/g, '-')}-${kidName.replace(/[^a-zA-Z0-9]/g, '')}@splashtime`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART;TZID=${TZID}:${localStamp(date, start)}`,
    `DTEND;TZID=${TZID}:${localStamp(date, start + 15)}`,
    `SUMMARY:${escapeText(`Register: ${g.program.name} (${kidName})`)}`,
    `DESCRIPTION:${escapeText(description)}`,
    `URL:${registrationUrl(g)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(`Swim registration opens soon: ${g.pool.name}`)}`,
    'TRIGGER:-PT15M',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(`Swim registration opens tomorrow: ${g.pool.name}`)}`,
    'TRIGGER:-P1D',
    'END:VALARM',
    'END:VEVENT',
  ];
}

export function registrationReminderIcs(g: ClassGroup, kidName: string, now = new Date()): string {
  return calendar([reminderEvent(g, kidName, now)]);
}

/** Every pick's weekly classes, plus a registration reminder for each pick whose opening date is known. */
export function allPicksIcs(picks: { group: ClassGroup; kidName: string }[], now = new Date()): string {
  return calendar(
    picks.flatMap(({ group, kidName }) => [
      classEvent(group, kidName, now),
      ...(group.session.registrationOpens ? [reminderEvent(group, kidName, now)] : []),
    ]),
  );
}

export function downloadIcs(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
