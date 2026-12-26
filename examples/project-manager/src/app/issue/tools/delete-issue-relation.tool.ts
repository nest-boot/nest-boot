import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { Issue } from '../entities/issue.entity.js';
import { IssueRelationService } from '../services/issue-relation.service.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('update', Issue)
@Injectable()
export class DeleteIssueRelationTool extends BaseTool({
  description:
    'Remove a relation. Unlinking a duplicate reopens it in Backlog.',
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
