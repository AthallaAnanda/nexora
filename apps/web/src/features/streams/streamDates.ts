import type { PeriodOption } from '@/lib/scope';

export const STREAM_SNAPSHOT_DATE = '19 Dec 2026';
const DAY_MS = 86_400_000;
const PERIOD_DAYS: Record<PeriodOption, number> = { '7d': 7, '28d': 28, '90d': 90 };
const snapshotDay = streamDay(STREAM_SNAPSHOT_DATE);

export function streamDay(postedAt: string) {
  // Fixture dates are already Jakarta calendar dates. UTC is used for whole-day arithmetic.
  return Date.parse(postedAt.split(' · ')[0] + ' UTC');
}

export function isInStreamPeriod(postedAt: string, period: PeriodOption) {
  const day = streamDay(postedAt);
  return day <= snapshotDay && day >= snapshotDay - (PERIOD_DAYS[period] - 1) * DAY_MS;
}
