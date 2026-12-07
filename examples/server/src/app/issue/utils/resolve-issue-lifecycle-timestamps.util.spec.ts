import { WorkflowStateType } from '@/app/workflow-state/enums/workflow-state-type.enum.js';

import { resolveIssueLifecycleTimestamps } from './resolve-issue-lifecycle-timestamps.util.js';

describe('resolveIssueLifecycleTimestamps', () => {
  const initialNow = new Date('2026-12-07T08:00:00.000Z');
  const laterNow = new Date('2026-12-07T09:00:00.000Z');
  const empty = { startedAt: null, completedAt: null, canceledAt: null };

  it('initializes timestamps for all workflow state categories on creation', () => {
    expect(
      resolveIssueLifecycleTimestamps(
        WorkflowStateType.TRIAGE,
        empty,
        initialNow,
      ),
    ).toEqual(empty);
    expect(
      resolveIssueLifecycleTimestamps(
        WorkflowStateType.BACKLOG,
        empty,
        initialNow,
      ),
    ).toEqual(empty);
    expect(
      resolveIssueLifecycleTimestamps(
        WorkflowStateType.UNSTARTED,
        empty,
        initialNow,
      ),
    ).toEqual(empty);
    expect(
      resolveIssueLifecycleTimestamps(
        WorkflowStateType.STARTED,
        empty,
        initialNow,
      ),
    ).toEqual({
      startedAt: initialNow,
      completedAt: null,
      canceledAt: null,
    });
    expect(
      resolveIssueLifecycleTimestamps(
        WorkflowStateType.COMPLETED,
        empty,
        initialNow,
      ),
    ).toEqual({
      startedAt: initialNow,
      completedAt: initialNow,
      canceledAt: null,
    });
    expect(
      resolveIssueLifecycleTimestamps(
        WorkflowStateType.CANCELED,
        empty,
        initialNow,
      ),
    ).toEqual({
      startedAt: null,
      completedAt: null,
      canceledAt: initialNow,
    });
    expect(
      resolveIssueLifecycleTimestamps(
        WorkflowStateType.DUPLICATE,
        empty,
        initialNow,
      ),
    ).toEqual({
      startedAt: null,
      completedAt: null,
      canceledAt: initialNow,
    });
  });

  it('preserves existing timestamps within active, completed, or canceled categories and clears on reopening or resetting', () => {
    const started = resolveIssueLifecycleTimestamps(
      WorkflowStateType.STARTED,
      empty,
      initialNow,
    );
    expect(
      resolveIssueLifecycleTimestamps(
        WorkflowStateType.STARTED,
        started,
        laterNow,
      ),
    ).toEqual({
      startedAt: initialNow,
      completedAt: null,
      canceledAt: null,
    });

    const completed = resolveIssueLifecycleTimestamps(
      WorkflowStateType.COMPLETED,
      started,
      laterNow,
    );
    expect(completed).toEqual({
      startedAt: initialNow,
      completedAt: laterNow,
      canceledAt: null,
    });
    expect(
      resolveIssueLifecycleTimestamps(
        WorkflowStateType.COMPLETED,
        completed,
        new Date('2026-12-07T10:00:00.000Z'),
      ),
    ).toEqual(completed);

    expect(
      resolveIssueLifecycleTimestamps(
        WorkflowStateType.STARTED,
        completed,
        new Date('2026-12-07T10:00:00.000Z'),
      ),
    ).toEqual({
      startedAt: initialNow,
      completedAt: null,
      canceledAt: null,
    });

    const canceledAfterStart = resolveIssueLifecycleTimestamps(
      WorkflowStateType.CANCELED,
      started,
      laterNow,
    );
    expect(canceledAfterStart).toEqual({
      startedAt: initialNow,
      completedAt: null,
      canceledAt: laterNow,
    });
    expect(
      resolveIssueLifecycleTimestamps(
        WorkflowStateType.DUPLICATE,
        canceledAfterStart,
        new Date('2026-12-07T10:00:00.000Z'),
      ),
    ).toEqual(canceledAfterStart);

    const directCanceled = resolveIssueLifecycleTimestamps(
      WorkflowStateType.CANCELED,
      empty,
      initialNow,
    );
    expect(
      resolveIssueLifecycleTimestamps(
        WorkflowStateType.STARTED,
        directCanceled,
        laterNow,
      ),
    ).toEqual({
      startedAt: laterNow,
      completedAt: null,
      canceledAt: null,
    });

    for (const resetState of [
      WorkflowStateType.UNSTARTED,
      WorkflowStateType.BACKLOG,
      WorkflowStateType.TRIAGE,
    ]) {
      expect(
        resolveIssueLifecycleTimestamps(resetState, completed, laterNow),
      ).toEqual(empty);
      expect(
        resolveIssueLifecycleTimestamps(
          resetState,
          canceledAfterStart,
          laterNow,
        ),
      ).toEqual(empty);
      expect(
        resolveIssueLifecycleTimestamps(resetState, started, laterNow),
      ).toEqual(empty);
    }
  });
});
