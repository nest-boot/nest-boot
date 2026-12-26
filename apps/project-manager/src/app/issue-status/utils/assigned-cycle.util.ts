import type { IssueStatusType } from '../enums/issue-status-type.enum.js';

interface Assignment {
  status: keyof typeof IssueStatusType;
  selected?: { id: string; isPast: boolean; isFuture: boolean } | null;
  settings: {
    cycleLockToActive: boolean;
    cycleIssueAutoAssignStarted: boolean;
    cycleIssueAutoAssignCompleted: boolean;
  };
  current?: string;
  next?: string;
}

/**
 * Resolves a submitted issue edit against the workspace calendar.
 * @param input - Status, manual choice and adjacent periods.
 * @returns The assigned cycle ID, or null for unscheduled work.
 */
export function assignedCycle(input: Assignment): string | null {
  const { status, selected, settings, current, next } = input;
  const choice = selected?.id ?? null;
  if (
    status === 'COMPLETED' &&
    settings.cycleIssueAutoAssignCompleted &&
    (!selected || selected.isFuture)
  ) {
    return current ?? choice;
  }
  if (status !== 'STARTED' && status !== 'UNSTARTED') {
    return choice;
  }
  if (selected && !selected.isPast) {
    return choice;
  }
  if (settings.cycleLockToActive || selected?.isPast) {
    return current ?? next ?? null;
  }
  return status === 'STARTED' && settings.cycleIssueAutoAssignStarted
    ? (current ?? null)
    : null;
}
