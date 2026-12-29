import type { ObjectQuery } from '@mikro-orm/core';
import type { Workspace } from '@nest-boot/auth';

import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { trashVisibility } from '@/app/common/utils/trash-visibility.util.js';

import type { IssueCountArgs } from '../dtos/issue-count.args.js';
import type { Issue } from '../entities/issue.entity.js';
import { triageVisibility } from './triage-visibility.util.js';

/**
 * Scopes list and count queries to the same visible issues.
 * @param workspace - Selected workspace.
 * @param args - List visibility and triage options.
 * @returns Workspace and lifecycle constraints for the issue query.
 */
export function issuesWhere(
  workspace: Workspace | null,
  args: IssueCountArgs,
): ObjectQuery<Issue> {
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
