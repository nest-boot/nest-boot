import { PreAuthorize } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import { CreateLabelInput } from '@/app/issue-label/dtos/create-label.input.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';
import { IssueLabelService } from '@/app/issue-label/services/issue-label.service.js';

import { issueLabelToolResultSchema } from '../schemas/issue-label-tool-result.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = toZodSchema(CreateLabelInput).strict();

@PreAuthorize('create', IssueLabel)
@Injectable()
export class CreateLabelTool extends BaseTool({
  description: 'Create a label in the current workspace.',
  inputSchema,
  outputSchema: issueLabelToolResultSchema,
}) {
  constructor(private readonly issueLabelService: IssueLabelService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const resource = await this.issueLabelService.create(
      getAgentWorkspace(),
      input,
    );
    return issueLabelToolResultSchema.parse(resource);
  }
}
