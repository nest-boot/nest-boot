import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { Issue } from '../entities/issue.entity.js';
import { IssueService } from '../services/issue.service.js';
import {
  issueToolResultSchema,
  toIssueToolResult,
} from '../utils/to-issue-tool-result.util.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('read', Issue)
@Injectable()
export class GetIssueTool extends BaseTool({
  description:
    'Get an issue by ID, including its description, status, project, and parentId.',
  inputSchema,
  outputSchema: issueToolResultSchema.extend({
    description: z.string().nullable(),
  }),
}) {
  constructor(private readonly issueService: IssueService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const workspace = getAgentWorkspace();
    const issue = await this.issueService.getIssue(workspace, input.id);
    return {
      ...toIssueToolResult(issue),
      description: issue.description,
    };
  }
}
