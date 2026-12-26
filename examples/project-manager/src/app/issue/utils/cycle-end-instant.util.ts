import type { Cycle } from '../entities/cycle.entity.js';
import { addCycleDays } from './add-cycle-days.util.js';
import { cycleDate } from './cycle-date.util.js';

/**
 * Resolves the exclusive end, including early closure and delayed processing.
 * @param cycle - Period to resolve.
 * @param timezone - Workspace time zone for an open cycle.
 * @returns The earlier of the scheduled boundary and the actual close.
 */
export function cycleEndInstant(
  cycle: Pick<Cycle, 'closedAt' | 'endDate'>,
  timezone: string,
): Date {
  const boundary = cycleDate(timezone, addCycleDays(cycle.endDate, 1)).toDate();
  return cycle.closedAt
    ? new Date(Math.min(cycle.closedAt.getTime(), boundary.getTime()))
    : boundary;
}
