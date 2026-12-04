import { PreAuthorize } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { IssueService } from '@/app/issue/services/issue.service.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';
import { IssueLabelService } from '@/app/issue-label/services/issue-label.service.js';

import { issueLabelToolResultSchema } from '../schemas/issue-label-tool-result.schema.js';
import { toolPaginationSchema } from '../schemas/tool-pagination.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = toolPaginationSchema.extend({
  issueId: uuidIdSchema.optional(),
});

@PreAuthorize('read', IssueLabel)
@Injectable()
export class ListLabelsTool extends BaseTool({
  description:
    'List a page of labels in the current workspace. Filter by issue ID to see labels already assigned to that issue.',
  inputSchema,
  outputSchema: z.object({
    labels: z.array(issueLabelToolResultSchema),
    nextCursor: z.string().nullable(),
  }),
}) {
  constructor(
    private readonly issueLabelService: IssueLabelService,
    private readonly issueService: IssueService,
  ) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const workspace = getAgentWorkspace();
    const { issueId, ...args } = input;
    const issue = issueId
      ? await this.issueService.getIssue(workspace, issueId)
      : undefined;
    const page = await this.issueLabelService.list(workspace, args, issue);
    return {
      labels: page.edges.map(({ node }) =>
        issueLabelToolResultSchema.parse(node),
      ),
      nextCursor: page.pageInfo.hasNextPage
        ? (page.pageInfo.endCursor ?? null)
        : null,
    };
  }
}
