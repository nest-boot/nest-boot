import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { IssueLabel } from '../entities/issue-label.entity.js';
import { IssueLabelService } from '../services/issue-label.service.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('delete', IssueLabel)
@Injectable()
export class DeleteIssueLabelTool extends BaseTool({
  description: 'Delete an issue label by ID in the current workspace.',
  inputSchema,
  outputSchema: z.object({ id: uuidIdSchema }),
}) {
  constructor(private readonly issueLabelService: IssueLabelService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const id = await this.issueLabelService.delete(
      getAgentWorkspace(),
      input.id,
    );
    return { id };
  }
}
