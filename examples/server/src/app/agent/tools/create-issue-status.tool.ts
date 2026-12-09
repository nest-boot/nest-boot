import { Workspace } from '@nest-boot/auth';
import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { CreateIssueStatusInput } from '@/app/issue-status/dtos/create-issue-status.input.js';
import { IssueStatusService } from '@/app/issue-status/services/issue-status.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import {
  issueStatusToolResultSchema,
  toIssueStatusToolResult,
} from '../utils/to-issue-status-tool-result.util.js';

const inputSchema = toZodSchema(CreateIssueStatusInput).strict();

@MastraAuthorize('update', Workspace)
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
