import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { IssueCommentCreateInput } from '../dtos/issue-comment-create.input.js';
import { IssueComment } from '../entities/issue-comment.entity.js';
import { issueCommentToolResultSchema } from '../schemas/issue-comment-tool-result.schema.js';
import { IssueCommentService } from '../services/issue-comment.service.js';

const inputSchema = toZodSchema(IssueCommentCreateInput).strict();

@MastraAuthorize('create', IssueComment)
@Injectable()
export class CreateIssueCommentTool extends BaseTool({
  description:
    'Create an issue comment in the current workspace. Requires an issue ID. Set parentId to the comment being answered.',
  inputSchema,
  outputSchema: issueCommentToolResultSchema,
}) {
  constructor(private readonly issueCommentService: IssueCommentService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.issueCommentService.create(
      getAgentWorkspace(),
      input,
    );
    return issueCommentToolResultSchema.parse(resource);
  }
}
