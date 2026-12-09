import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';

import { resolveIssueLifecycleTimestamps } from './resolve-issue-lifecycle-timestamps.util.js';

describe('resolveIssueLifecycleTimestamps', () => {
  const initialNow = new Date('2026-12-07T08:00:00.000Z');
  const laterNow = new Date('2026-12-07T09:00:00.000Z');
  const empty = { startedAt: null, completedAt: null, canceledAt: null };

  it('initializes timestamps for all issue status categories on creation', () => {
    expect(
      resolveIssueLifecycleTimestamps(
        IssueStatusType.TRIAGE,
        empty,
        initialNow,
      ),
    ).toEqual(empty);
    expect(
      resolveIssueLifecycleTimestamps(
        IssueStatusType.BACKLOG,
        empty,
        initialNow,
      ),
    ).toEqual(empty);
    expect(
      resolveIssueLifecycleTimestamps(
        IssueStatusType.UNSTARTED,
        empty,
        initialNow,
      ),
    ).toEqual(empty);
    expect(
      resolveIssueLifecycleTimestamps(
        IssueStatusType.STARTED,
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
        IssueStatusType.COMPLETED,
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
        IssueStatusType.CANCELED,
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
        IssueStatusType.DUPLICATE,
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
      IssueStatusType.STARTED,
      empty,
      initialNow,
    );
    expect(
      resolveIssueLifecycleTimestamps(
        IssueStatusType.STARTED,
        started,
        laterNow,
      ),
    ).toEqual({
      startedAt: initialNow,
      completedAt: null,
      canceledAt: null,
    });

    const completed = resolveIssueLifecycleTimestamps(
      IssueStatusType.COMPLETED,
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
        IssueStatusType.COMPLETED,
        completed,
        new Date('2026-12-07T10:00:00.000Z'),
      ),
    ).toEqual(completed);

    expect(
      resolveIssueLifecycleTimestamps(
        IssueStatusType.STARTED,
        completed,
        new Date('2026-12-07T10:00:00.000Z'),
      ),
    ).toEqual({
      startedAt: initialNow,
      completedAt: null,
      canceledAt: null,
    });

    const canceledAfterStart = resolveIssueLifecycleTimestamps(
      IssueStatusType.CANCELED,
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
        IssueStatusType.DUPLICATE,
        canceledAfterStart,
        new Date('2026-12-07T10:00:00.000Z'),
      ),
    ).toEqual(canceledAfterStart);

    const directCanceled = resolveIssueLifecycleTimestamps(
      IssueStatusType.CANCELED,
      empty,
      initialNow,
    );
    expect(
      resolveIssueLifecycleTimestamps(
        IssueStatusType.STARTED,
        directCanceled,
        laterNow,
      ),
    ).toEqual({
      startedAt: laterNow,
      completedAt: null,
      canceledAt: null,
    });

    for (const resetStatus of [
      IssueStatusType.UNSTARTED,
      IssueStatusType.BACKLOG,
      IssueStatusType.TRIAGE,
    ]) {
      expect(
        resolveIssueLifecycleTimestamps(resetStatus, completed, laterNow),
      ).toEqual(empty);
      expect(
        resolveIssueLifecycleTimestamps(
          resetStatus,
          canceledAfterStart,
          laterNow,
        ),
      ).toEqual(empty);
      expect(
        resolveIssueLifecycleTimestamps(resetStatus, started, laterNow),
      ).toEqual(empty);
    }
  });
});
