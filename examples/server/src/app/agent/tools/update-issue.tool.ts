import { PreAuthorize } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { UpdateIssueInput } from '@/app/issue/dtos/update-issue.input.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueService } from '@/app/issue/services/issue.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import {
  issueToolResultSchema,
  toIssueToolResult,
} from '../utils/to-issue-tool-result.util.js';
const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(UpdateIssueInput)
    .extend({ dueAt: issueToolResultSchema.shape.dueAt.optional() })
    .strict(),
});

@PreAuthorize('update', Issue)
@Injectable()
export class UpdateIssueTool extends BaseTool({
  description:
    'Update the supplied fields on an issue. Set projectId to null to unlink it.',
  inputSchema,
  outputSchema: issueToolResultSchema,
}) {
  constructor(private readonly issueService: IssueService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const issue = await this.issueService.updateIssue(
      getAgentWorkspace(),
      input.id,
      {
        ...input.input,
        dueAt:
          input.input.dueAt == null
            ? input.input.dueAt
            : new Date(input.input.dueAt),
      },
    );
    return toIssueToolResult(issue);
  }
}
