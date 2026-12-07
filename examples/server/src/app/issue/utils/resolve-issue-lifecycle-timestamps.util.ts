import { WorkflowStateType } from '@/app/workflow-state/enums/workflow-state-type.enum.js';

interface IssueLifecycleTimestamps {
  startedAt: Date | null;
  completedAt: Date | null;
  canceledAt: Date | null;
}

/**
 * Computes the lifecycle timestamps for an issue entering or remaining in a workflow state category.
 * @param stateType - Target workflow state category.
 * @param current - Current lifecycle timestamps on the issue.
 * @param now - Transition timestamp used when recording a newly entered phase.
 * @returns Updated `startedAt`, `completedAt`, and `canceledAt` values.
 */
export function resolveIssueLifecycleTimestamps(
  stateType: WorkflowStateType,
  current: IssueLifecycleTimestamps,
  now = new Date(),
): IssueLifecycleTimestamps {
  switch (stateType) {
    case WorkflowStateType.TRIAGE:
    case WorkflowStateType.BACKLOG:
    case WorkflowStateType.UNSTARTED:
      return {
        startedAt: null,
        completedAt: null,
        canceledAt: null,
      };
    case WorkflowStateType.STARTED:
      return {
        startedAt: current.startedAt ?? now,
        completedAt: null,
        canceledAt: null,
      };
    case WorkflowStateType.COMPLETED:
      return {
        startedAt: current.startedAt ?? now,
        completedAt: current.completedAt ?? now,
        canceledAt: null,
      };
    case WorkflowStateType.CANCELED:
    case WorkflowStateType.DUPLICATE:
      return {
        startedAt: current.startedAt,
        completedAt: null,
        canceledAt: current.canceledAt ?? now,
      };
  }
}
