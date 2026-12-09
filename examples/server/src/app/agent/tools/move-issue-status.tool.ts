import { Workspace } from '@nest-boot/auth';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { MoveIssueStatusInput } from '@/app/issue-status/dtos/move-issue-status.input.js';
import { IssueStatusService } from '@/app/issue-status/services/issue-status.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import {
  issueStatusToolResultSchema,
  toIssueStatusToolResult,
} from '../utils/to-issue-status-tool-result.util.js';

const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(MoveIssueStatusInput).strict(),
});

@MastraAuthorize('update', Workspace)
@Injectable()
export class MoveIssueStatusTool extends BaseTool({
  description:
    'Move an issue status before or after another status in the same category. Provide exactly one anchor ID.',
  inputSchema,
  outputSchema: issueStatusToolResultSchema,
}) {
  constructor(private readonly issueStatusService: IssueStatusService) {
    super();
  }

  async execute({ id, input }: z.output<typeof inputSchema>) {
    return toIssueStatusToolResult(
      await this.issueStatusService.move(getAgentWorkspace(), id, input),
    );
  }
}
