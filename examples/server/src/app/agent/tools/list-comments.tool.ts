import { PreAuthorize } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { Comment } from '@/app/comment/entities/comment.entity.js';
import { CommentService } from '@/app/comment/services/comment.service.js';
import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueService } from '@/app/issue/services/issue.service.js';

import { commentToolResultSchema } from '../schemas/comment-tool-result.schema.js';
import { toolPaginationSchema } from '../schemas/tool-pagination.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = toolPaginationSchema.extend({ issueId: uuidIdSchema });

@PreAuthorize('read', Comment)
@PreAuthorize('read', Issue)
@Injectable()
export class ListCommentsTool extends BaseTool({
  description:
    'List a page of comments in the current workspace. Requires an issue ID.',
  inputSchema,
  outputSchema: z.object({
    comments: z.array(commentToolResultSchema),
    nextCursor: z.string().nullable(),
  }),
}) {
  constructor(
    private readonly commentService: CommentService,
    private readonly issueService: IssueService,
  ) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const workspace = getAgentWorkspace();
    const { issueId, ...args } = input;
    const issue = await this.issueService.getIssue(workspace, issueId);
    const page = await this.commentService.list(workspace, issue, args);
    return {
      comments: page.edges.map(({ node }) =>
        commentToolResultSchema.parse(node),
      ),
      nextCursor: page.pageInfo.hasNextPage
        ? (page.pageInfo.endCursor ?? null)
        : null,
    };
  }
}
