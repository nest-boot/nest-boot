import { PreAuthorize } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';
import { IssueLabelService } from '@/app/issue-label/services/issue-label.service.js';

import { issueLabelToolResultSchema } from '../schemas/issue-label-tool-result.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({ id: uuidIdSchema });

@PreAuthorize('read', IssueLabel)
@Injectable()
export class GetLabelTool extends BaseTool({
  description: 'Get a label by ID in the current workspace.',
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
