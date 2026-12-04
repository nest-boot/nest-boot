import { PreAuthorize } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { UpdateLabelInput } from '@/app/issue-label/dtos/update-label.input.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';
import { IssueLabelService } from '@/app/issue-label/services/issue-label.service.js';

import { issueLabelToolResultSchema } from '../schemas/issue-label-tool-result.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(UpdateLabelInput).strict(),
});

@PreAuthorize('update', IssueLabel)
@Injectable()
export class UpdateLabelTool extends BaseTool({
  description: 'Update a label by ID in the current workspace.',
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
