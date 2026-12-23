import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { IssueComment } from '../entities/issue-comment.entity.js';
import { issueCommentToolResultSchema } from '../schemas/issue-comment-tool-result.schema.js';
import { IssueCommentService } from '../services/issue-comment.service.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('read', IssueComment)
@Injectable()
export class GetIssueCommentTool extends BaseTool({
  description: 'Get an issue comment by ID in the current workspace.',
  inputSchema,
  outputSchema: issueCommentToolResultSchema.nullable(),
}) {
  constructor(private readonly issueCommentService: IssueCommentService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.issueCommentService.get(
      getAgentWorkspace(),
      input.id,
    );
    if (!resource) {
      return null;
    }
    return issueCommentToolResultSchema.parse(resource);
  }
}
