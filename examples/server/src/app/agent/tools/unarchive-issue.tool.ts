import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueLifecycleService } from '@/app/issue/services/issue-lifecycle.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import {
  issueToolResultSchema,
  toIssueToolResult,
} from '../utils/to-issue-tool-result.util.js';
const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('update', Issue)
@Injectable()
export class UnarchiveIssueTool extends BaseTool({
  description: 'Restore an archived or trashed issue by ID.',
  inputSchema,
  outputSchema: issueToolResultSchema,
}) {
  constructor(private readonly issueLifecycleService: IssueLifecycleService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const issue = await this.issueLifecycleService.unarchiveIssue(
      getAgentWorkspace(),
      input.id,
    );
    return toIssueToolResult(issue);
  }
}
