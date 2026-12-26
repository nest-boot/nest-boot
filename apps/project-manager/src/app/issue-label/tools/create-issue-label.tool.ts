import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { IssueLabelCreateInput } from '../dtos/issue-label-create.input.js';
import { IssueLabel } from '../entities/issue-label.entity.js';
import { issueLabelToolResultSchema } from '../schemas/issue-label-tool-result.schema.js';
import { IssueLabelService } from '../services/issue-label.service.js';

const inputSchema = toZodSchema(IssueLabelCreateInput).strict();

@MastraAuthorize('create', IssueLabel)
@Injectable()
export class CreateIssueLabelTool extends BaseTool({
  description: 'Create an issue label in the current workspace.',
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
