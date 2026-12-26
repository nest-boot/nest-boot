import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { IssueLabel } from '../entities/issue-label.entity.js';
import { issueLabelToolResultSchema } from '../schemas/issue-label-tool-result.schema.js';
import { IssueLabelService } from '../services/issue-label.service.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@MastraAuthorize('read', IssueLabel)
@Injectable()
export class GetIssueLabelTool extends BaseTool({
  description: 'Get an issue label by ID in the current workspace.',
  inputSchema,
  outputSchema: issueLabelToolResultSchema.nullable(),
}) {
  constructor(private readonly issueLabelService: IssueLabelService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.issueLabelService.get(
      getAgentWorkspace(),
      input.id,
    );
    if (!resource) {
      return null;
    }
    return issueLabelToolResultSchema.parse(resource);
  }
}
