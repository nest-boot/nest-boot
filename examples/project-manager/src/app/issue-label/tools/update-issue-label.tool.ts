import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { IssueLabelUpdateInput } from '../dtos/issue-label-update.input.js';
import { IssueLabel } from '../entities/issue-label.entity.js';
import { issueLabelToolResultSchema } from '../schemas/issue-label-tool-result.schema.js';
import { IssueLabelService } from '../services/issue-label.service.js';

const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(IssueLabelUpdateInput).strict(),
});

@MastraAuthorize('update', IssueLabel)
@Injectable()
export class UpdateIssueLabelTool extends BaseTool({
  description: 'Update an issue label by ID in the current workspace.',
  inputSchema,
  outputSchema: issueLabelToolResultSchema,
}) {
  constructor(private readonly issueLabelService: IssueLabelService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.issueLabelService.update(
      getAgentWorkspace(),
      input.id,
      input.input,
    );
    return issueLabelToolResultSchema.parse(resource);
  }
}
