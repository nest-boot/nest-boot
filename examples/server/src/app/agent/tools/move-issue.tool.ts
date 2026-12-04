import { PreAuthorize } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { MoveIssueInput } from '@/app/issue/dtos/move-issue.input.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueService } from '@/app/issue/services/issue.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import {
  issueToolResultSchema,
  toIssueToolResult,
} from '../utils/to-issue-tool-result.util.js';
const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(MoveIssueInput).strict(),
});

@PreAuthorize('update', Issue)
@Injectable()
export class MoveIssueTool extends BaseTool({
  description:
    'Move an active issue before or after another active issue in the current workspace. Provide exactly one anchor ID.',
  inputSchema,
  outputSchema: issueToolResultSchema,
}) {
  constructor(private readonly issueService: IssueService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const issue = await this.issueService.moveIssue(
      getAgentWorkspace(),
      input.id,
      input.input,
    );
    return toIssueToolResult(issue);
  }
}
