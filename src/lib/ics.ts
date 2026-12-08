import type { CalendarItem } from '../types/models';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Formats an ISO timestamp as UTC iCalendar DATETIME (YYYYMMDDTHHMMSSZ).
 */
export function formatIcsUtc(iso: string): string {
  const d = new Date(iso);
  return (
    `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}` +
    `T${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`
  );
}

/**
 * Escapes RFC 5545 text property values.
 */
function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Generates an RFC 5545 (.ics) iCalendar document from Planora calendar items.
 */
export function generateIcsCalendar(items: CalendarItem[], calendarName = 'Planora'): string {
  const nowStamp = formatIcsUtc(new Date().toISOString());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Planora//Desktop Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const item of items) {
    const startDate = new Date(item.startAt);
    const endDate = new Date(item.endAt);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) continue;

    // Ensure DTEND is strictly after DTSTART for valid VEVENTs in Apple Calendar & Outlook
    const safeEnd =
      endDate.getTime() > startDate.getTime()
        ? endDate
        : new Date(startDate.getTime() + 30 * 60 * 1000);

    const kindLabel =
      item.kind === 'project_deadline'
        ? 'Project Deadline'
        : item.kind === 'reminder'
        ? 'Reminder'
        : 'Task';

    const descParts = [`Type: ${kindLabel}`];
    if (item.projectName) descParts.push(`Project: ${item.projectName}`);
    descParts.push(`Status: ${item.status}`);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:planora-${item.kind}-${item.sourceId}@planora.app`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${formatIcsUtc(startDate.toISOString())}`);
    lines.push(`DTEND:${formatIcsUtc(safeEnd.toISOString())}`);
    lines.push(`SUMMARY:${escapeIcsText(item.title)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`);
    if (item.labelName) {
      lines.push(`CATEGORIES:${escapeIcsText(item.labelName)}`);
    }
    lines.push(item.status === 'done' ? 'STATUS:COMPLETED' : 'STATUS:CONFIRMED');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
