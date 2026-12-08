import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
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

@MastraAuthorize('read', Issue)
@Injectable()
export class GetIssueTool extends BaseTool({
  description:
    'Get an issue by ID, including its description, state, project, parentId, subIssueSummary, and duplicateOfId.',
  inputSchema,
  outputSchema: issueToolResultSchema.extend({
    description: z.string().nullable(),
    subIssueSummary: z.object({
      total: z.number().int().nonnegative(),
      completed: z.number().int().nonnegative(),
      started: z.number().int().nonnegative(),
      unstarted: z.number().int().nonnegative(),
      canceled: z.number().int().nonnegative(),
    }),
    duplicateOfId: uuidIdSchema.nullable(),
  }),
}) {
  constructor(private readonly issueService: IssueService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const workspace = getAgentWorkspace();
    const issue = await this.issueService.getIssue(workspace, input.id);
    const [subIssueSummary, duplicateOf] = await Promise.all([
      this.issueService.getSubIssueSummary(workspace, issue),
      this.issueService.getDuplicateOfIssue(workspace, issue),
    ]);
    return {
      ...toIssueToolResult(issue),
      description: issue.description,
      subIssueSummary,
      duplicateOfId: duplicateOf?.id ?? null,
    };
  }
}
