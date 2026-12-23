import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { IssueComment } from '../entities/issue-comment.entity.js';
import { IssueCommentService } from '../services/issue-comment.service.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('delete', IssueComment)
@Injectable()
export class DeleteIssueCommentTool extends BaseTool({
  description: 'Delete an issue comment by ID in the current workspace.',
  inputSchema,
  outputSchema: z.object({ id: uuidIdSchema }),
}) {
  constructor(private readonly issueCommentService: IssueCommentService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const id = await this.issueCommentService.delete(
      getAgentWorkspace(),
      input.id,
    );
    return { id };
  }
}
