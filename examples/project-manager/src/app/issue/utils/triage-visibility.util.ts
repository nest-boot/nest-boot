import type { FilterQuery } from '@mikro-orm/core';

import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';

import type { Issue } from '../entities/issue.entity.js';
import { IssueTriageView } from '../enums/issue-triage-view.enum.js';

/**
 * Selects active triage issues for list and count queries.
 * @param view - The requested workspace inbox view.
 * @param now - Server time at which snoozes are evaluated.
 * @returns A predicate to combine with the current workspace scope.
 */
export function triageVisibility(
  view: IssueTriageView,
  now = new Date(),
): FilterQuery<Issue> {
  return {
    status: { type: IssueStatusType.TRIAGE },
    archivedAt: null,
    trashedAt: null,
    ...(view === IssueTriageView.SNOOZED
      ? { triageSnoozedUntil: { $gt: now } }
      : {
          $or: [
            { triageSnoozedUntil: null },
            { triageSnoozedUntil: { $lte: now } },
          ],
        }),
  };
}
