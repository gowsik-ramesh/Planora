import type { RecurrenceRule } from '../types/models';

/**
 * Computes the next ISO timestamp for a recurring task based on its anchor date
 * (usually dueAt, falling back to now) and RecurrenceRule.
 */
export function computeNextOccurrence(anchorIso: string | null, rule: RecurrenceRule): string | null {
  const base = anchorIso ? new Date(anchorIso) : new Date();
  if (Number.isNaN(base.getTime())) return null;

  const interval = Math.max(1, Math.floor(rule.interval || 1));
  const next = new Date(base.getTime());

  switch (rule.frequency) {
    case 'daily':
      next.setUTCDate(next.getUTCDate() + interval);
      break;
    case 'weekly': {
      if (rule.daysOfWeek && rule.daysOfWeek.length > 0) {
        const sortedDays = [...new Set(rule.daysOfWeek)].sort((a, b) => a - b);
        const currentDay = next.getUTCDay();
        const laterDay = sortedDays.find((d) => d > currentDay);
        if (laterDay !== undefined) {
          next.setUTCDate(next.getUTCDate() + (laterDay - currentDay));
        } else {
          // Jump to first selected weekday in the next interval week
          const daysUntilNextWeekFirst = 7 * interval - currentDay + sortedDays[0];
          next.setUTCDate(next.getUTCDate() + daysUntilNextWeekFirst);
        }
      } else {
        next.setUTCDate(next.getUTCDate() + 7 * interval);
      }
      break;
    }
    case 'monthly': {
      const targetDay = next.getUTCDate();
      next.setUTCMonth(next.getUTCMonth() + interval, 1);
      const maxDayInMonth = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
      next.setUTCDate(Math.min(targetDay, maxDayInMonth));
      break;
    }
    case 'yearly': {
      const month = next.getUTCMonth();
      const day = next.getUTCDate();
      next.setUTCFullYear(next.getUTCFullYear() + interval, month, 1);
      const maxDay = new Date(Date.UTC(next.getUTCFullYear(), month + 1, 0)).getUTCDate();
      next.setUTCDate(Math.min(day, maxDay));
      break;
    }
  }

  if (rule.endDate) {
    const end = new Date(rule.endDate);
    if (!Number.isNaN(end.getTime()) && next.getTime() > end.getTime()) {
      return null;
    }
  }

  return next.toISOString();
}

export function formatRecurrenceSummary(rule: RecurrenceRule | null): string {
  if (!rule) return 'Does not repeat';
  const interval = Math.max(1, rule.interval || 1);
  const unitMap = {
    daily: interval === 1 ? 'day' : 'days',
    weekly: interval === 1 ? 'week' : 'weeks',
    monthly: interval === 1 ? 'month' : 'months',
    yearly: interval === 1 ? 'year' : 'years',
  } as const;
  return interval === 1 ? `Every ${unitMap[rule.frequency]}` : `Every ${interval} ${unitMap[rule.frequency]}`;
}
