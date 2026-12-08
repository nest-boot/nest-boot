import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueRelationService } from '@/app/issue/services/issue-relation.service.js';

import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('update', Issue)
@Injectable()
export class DeleteIssueRelationTool extends BaseTool({
  description: 'Remove an issue relation by its relation ID.',
  inputSchema,
  outputSchema: z.object({ id: uuidIdSchema }),
}) {
  constructor(private readonly issueRelationService: IssueRelationService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    return {
      id: await this.issueRelationService.deleteIssueRelation(
        getAgentWorkspace(),
        input.id,
      ),
    };
  }
}
