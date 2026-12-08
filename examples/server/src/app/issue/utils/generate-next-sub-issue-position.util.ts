import { generatePositions } from '@nest-boot/database';

import type { IssueRepository } from '../repositories/issue.repository.js';

/**
 * Generates the next trailing fractional `subIssuePosition` under a parent issue.
 * @param issueRepository - Issue repository within the active transaction.
 * @param workspaceId - The current workspace ID.
 * @param parentId - The parent issue ID.
 * @returns Canonical Base-94 position placed after all existing siblings under the parent.
 */
export async function generateNextSubIssuePosition(
  issueRepository: IssueRepository,
  workspaceId: string,
  parentId: string,
): Promise<string> {
  const lastSibling = await issueRepository.findOne(
    {
      workspace: workspaceId,
      parent: { id: parentId, workspace: workspaceId },
      subIssuePosition: { $ne: null },
    },
    {
      fields: ['subIssuePosition'],
      orderBy: { subIssuePosition: 'desc' },
    },
  );
  const [subIssuePosition] = generatePositions(
    lastSibling?.subIssuePosition ?? undefined,
    undefined,
  );
  return subIssuePosition;
}
