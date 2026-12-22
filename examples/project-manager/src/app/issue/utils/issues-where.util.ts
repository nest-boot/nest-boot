import type { FilterQuery } from '@mikro-orm/core';
import type { Workspace } from '@nest-boot/auth';

import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { trashVisibility } from '@/app/common/utils/trash-visibility.util.js';
import { IssueStatusType } from '@/app/issue-status/enums/issue-status-type.enum.js';

import type { IssueCountArgs } from '../dtos/issue-count.args.js';
import type { Issue } from '../entities/issue.entity.js';
import { IssueTriageView } from '../enums/issue-triage-view.enum.js';

/**
 * Selects active triage issues for list and count queries.
 * @param view - The requested workspace inbox view.
 * @param now - Server time at which snoozes are evaluated.
 * @returns A predicate to combine with the current workspace scope.
 */
function triageVisibility(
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

/**
 * Scopes list and count queries to the same visible issues.
 * @param workspace - Selected workspace.
 * @param args - List visibility and triage options.
 * @returns Workspace and lifecycle constraints for the issue query.
 */
export function issuesWhere(
  workspace: Workspace | null,
  args: IssueCountArgs,
): FilterQuery<Issue> {
  const { id } = requireWorkspace(workspace);
  return {
    $and: [
      { workspace: id },
      args.triage
        ? triageVisibility(args.triage)
        : trashVisibility(args.includeTrashed, args.includeArchived),
    ],
  };
}
