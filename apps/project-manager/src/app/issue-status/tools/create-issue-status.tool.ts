import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { IssueStatusCreateInput } from '../dtos/issue-status-create.input.js';
import { IssueStatus } from '../entities/issue-status.entity.js';
import { IssueStatusService } from '../services/issue-status.service.js';
import {
  issueStatusToolResultSchema,
  toIssueStatusToolResult,
} from '../utils/to-issue-status-tool-result.util.js';

const inputSchema = toZodSchema(IssueStatusCreateInput).strict();

@MastraAuthorize('write', IssueStatus)
@Injectable()
export class CreateIssueStatusTool extends BaseTool({
  description: 'Add an issue status to a workspace category.',
  inputSchema,
  outputSchema: issueStatusToolResultSchema,
}) {
  constructor(private readonly issueStatusService: IssueStatusService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const result = await this.issueStatusService.create(
      getAgentWorkspace(),
      input,
    );
    return toIssueStatusToolResult(result);
  }
}
