import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { toolPaginationSchema } from '@/app/common/schemas/tool-pagination.schema.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';
import { issueLabelToolResultSchema } from '@/app/issue-label/schemas/issue-label-tool-result.schema.js';
import { IssueLabelService } from '@/app/issue-label/services/issue-label.service.js';

import { IssueService } from '../services/issue.service.js';

const inputSchema = toolPaginationSchema.extend({
  issueId: uuidIdSchema.optional(),
});

@MastraAuthorize('read', IssueLabel)
@Injectable()
export class ListIssueLabelsTool extends BaseTool({
  description:
    'List active issue labels and groups in the current workspace. Only assign ordinary labels. Filter by issue ID to see labels already assigned to that issue.',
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
    const page = await this.issueLabelService.list(
      workspace,
      { ...args, activeOnly: true },
      issue,
    );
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
