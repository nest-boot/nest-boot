import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { IssueCommentUpdateInput } from '../dtos/issue-comment-update.input.js';
import { IssueComment } from '../entities/issue-comment.entity.js';
import { issueCommentToolResultSchema } from '../schemas/issue-comment-tool-result.schema.js';
import { IssueCommentService } from '../services/issue-comment.service.js';

const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(IssueCommentUpdateInput).strict(),
});

@MastraAuthorize('update', IssueComment)
@Injectable()
export class UpdateIssueCommentTool extends BaseTool({
  description: 'Update an issue comment by ID in the current workspace.',
  inputSchema,
  outputSchema: issueCommentToolResultSchema,
}) {
  constructor(private readonly issueCommentService: IssueCommentService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.issueCommentService.update(
      getAgentWorkspace(),
      input.id,
      input.input,
    );
    return issueCommentToolResultSchema.parse(resource);
  }
}
