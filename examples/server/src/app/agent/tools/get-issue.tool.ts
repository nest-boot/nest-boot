import { PreAuthorize } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueService } from '@/app/issue/services/issue.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import {
  issueToolResultSchema,
  toIssueToolResult,
} from '../utils/to-issue-tool-result.util.js';
const inputSchema = z.strictObject({ id: uuidIdSchema });

@PreAuthorize('read', Issue)
@Injectable()
export class GetIssueTool extends BaseTool({
  description:
    'Get an issue by ID, including its description, state, and project.',
  inputSchema,
  outputSchema: issueToolResultSchema.extend({
    description: z.string().nullable(),
  }),
}) {
  constructor(private readonly issueService: IssueService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const issue = await this.issueService.getIssue(
      getAgentWorkspace(),
      input.id,
    );
    return { ...toIssueToolResult(issue), description: issue.description };
  }
}
