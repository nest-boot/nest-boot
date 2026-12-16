import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { toolPaginationSchema } from '@/app/common/schemas/tool-pagination.schema.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';
import { IssueService } from '@/app/issue/services/issue.service.js';

import { IssueLabel } from '../entities/issue-label.entity.js';
import { issueLabelToolResultSchema } from '../schemas/issue-label-tool-result.schema.js';
import { IssueLabelService } from '../services/issue-label.service.js';

const inputSchema = toolPaginationSchema.extend({
  issueId: uuidIdSchema.optional(),
});

@MastraAuthorize('read', IssueLabel)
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
