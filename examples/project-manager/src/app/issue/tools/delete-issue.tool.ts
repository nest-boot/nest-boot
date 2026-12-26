import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { Issue } from '../entities/issue.entity.js';
import { IssueLifecycleService } from '../services/issue-lifecycle.service.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('delete', Issue)
@Injectable()
export class DeleteIssueTool extends BaseTool({
  description: 'Move an issue and its sub-issues to trash.',
  inputSchema,
  outputSchema: z.object({ id: uuidIdSchema }),
}) {
  constructor(private readonly issueLifecycleService: IssueLifecycleService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const id = await this.issueLifecycleService.deleteIssue(
      getAgentWorkspace(),
      input.id,
      false,
    );
    return { id };
  }
}
