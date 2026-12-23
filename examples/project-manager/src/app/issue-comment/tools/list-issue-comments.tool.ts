import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { toolPaginationSchema } from '@/app/common/schemas/tool-pagination.schema.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueService } from '@/app/issue/services/issue.service.js';

import { IssueComment } from '../entities/issue-comment.entity.js';
import { issueCommentToolResultSchema } from '../schemas/issue-comment-tool-result.schema.js';
import { IssueCommentService } from '../services/issue-comment.service.js';

const inputSchema = toolPaginationSchema.extend({
  issueId: uuidIdSchema,
  parentId: uuidIdSchema.optional(),
  query: z.string().trim().min(1).max(240).optional(),
});

@MastraAuthorize('read', IssueComment)
@MastraAuthorize('read', Issue)
@Injectable()
export class ListIssueCommentsTool extends BaseTool({
  description:
    'List root comments or direct replies to parentId in the current workspace, with optional full-text query search. Requires an issue ID.',
  inputSchema,
  outputSchema: z.object({
    comments: z.array(issueCommentToolResultSchema),
    nextCursor: z.string().nullable(),
  }),
}) {
  constructor(
    private readonly issueCommentService: IssueCommentService,
    private readonly issueService: IssueService,
  ) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const workspace = getAgentWorkspace();
    const { issueId, parentId, ...args } = input;
    const issue = await this.issueService.getIssue(workspace, issueId);
    const page = await this.issueCommentService.list(
      workspace,
      issue,
      args,
      parentId,
    );
    return {
      comments: page.edges.map(({ node }) =>
        issueCommentToolResultSchema.parse(node),
      ),
      nextCursor: page.pageInfo.hasNextPage
        ? (page.pageInfo.endCursor ?? null)
        : null,
    };
  }
}
