import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueLifecycleService } from '@/app/issue/services/issue-lifecycle.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('delete', Issue)
@Injectable()
export class DeleteIssueTool extends BaseTool({
  description: 'Move an issue to the trash by ID.',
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
