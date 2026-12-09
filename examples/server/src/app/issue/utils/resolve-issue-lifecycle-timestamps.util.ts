import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';

interface IssueLifecycleTimestamps {
  startedAt: Date | null;
  completedAt: Date | null;
  canceledAt: Date | null;
}

/**
 * Computes the lifecycle timestamps for an issue entering or remaining in an issue status category.
 * @param statusType - Target issue status category.
 * @param current - Current lifecycle timestamps on the issue.
 * @param now - Transition timestamp used when recording a newly entered phase.
 * @returns Updated `startedAt`, `completedAt`, and `canceledAt` values.
 */
export function resolveIssueLifecycleTimestamps(
  statusType: IssueStatusType,
  current: IssueLifecycleTimestamps,
  now = new Date(),
): IssueLifecycleTimestamps {
  switch (statusType) {
    case IssueStatusType.TRIAGE:
    case IssueStatusType.BACKLOG:
    case IssueStatusType.UNSTARTED:
      return {
        startedAt: null,
        completedAt: null,
        canceledAt: null,
      };
    case IssueStatusType.STARTED:
      return {
        startedAt: current.startedAt ?? now,
        completedAt: null,
        canceledAt: null,
      };
    case IssueStatusType.COMPLETED:
      return {
        startedAt: current.startedAt ?? now,
        completedAt: current.completedAt ?? now,
        canceledAt: null,
      };
    case IssueStatusType.CANCELED:
    case IssueStatusType.DUPLICATE:
      return {
        startedAt: current.startedAt,
        completedAt: null,
        canceledAt: current.canceledAt ?? now,
      };
  }
}
