import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { IssueStatusUpdateInput } from '../dtos/issue-status-update.input.js';
import { IssueStatus } from '../entities/issue-status.entity.js';
import { IssueStatusService } from '../services/issue-status.service.js';
import {
  issueStatusToolResultSchema,
  toIssueStatusToolResult,
} from '../utils/to-issue-status-tool-result.util.js';

const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(IssueStatusUpdateInput).strict(),
});

@MastraAuthorize('write', IssueStatus)
@Injectable()
export class UpdateIssueStatusTool extends BaseTool({
  description: 'Update an issue status name, color, or description by ID.',
  inputSchema,
  outputSchema: issueStatusToolResultSchema,
}) {
  constructor(private readonly issueStatusService: IssueStatusService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const result = await this.issueStatusService.update(
      getAgentWorkspace(),
      input.id,
      input.input,
    );
    return toIssueStatusToolResult(result);
  }
}
