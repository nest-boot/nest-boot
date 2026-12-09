import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { IssueStatus } from '@/app/issue-status/entities/issue-status.entity.js';
import { IssueStatusService } from '@/app/issue-status/services/issue-status.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import {
  issueStatusToolResultSchema,
  toIssueStatusToolResult,
} from '../utils/to-issue-status-tool-result.util.js';

@MastraAuthorize('read', IssueStatus)
@Injectable()
export class ListIssueStatusesTool extends BaseTool({
  description: 'List the valid issue statuses of the current workspace.',
  inputSchema: z.strictObject({}),
  outputSchema: z.object({
    statuses: z.array(issueStatusToolResultSchema),
  }),
}) {
  constructor(private readonly issueStatusService: IssueStatusService) {
    super();
  }

  async execute() {
    const page = await this.issueStatusService.list(getAgentWorkspace(), {
      first: 100,
    });
    return {
      statuses: page.edges.map(({ node }) => toIssueStatusToolResult(node)),
    };
  }
}
