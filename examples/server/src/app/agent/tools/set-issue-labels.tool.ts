import { PreAuthorize } from '@nest-boot/auth';
import { BaseTool } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { Issue } from '@/app/issue/entities/issue.entity.js';
import { SetIssueLabelsInput } from '@/app/issue-label/dtos/set-issue-labels.input.js';
import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';
import { IssueLabelService } from '@/app/issue-label/services/issue-label.service.js';

import { issueLabelToolResultSchema } from '../schemas/issue-label-tool-result.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';

const inputSchema = toZodSchema(SetIssueLabelsInput).strict();

@PreAuthorize('update', Issue)
@PreAuthorize('read', IssueLabel)
@Injectable()
export class SetIssueLabelsTool extends BaseTool({
  description:
    'Replace the labels on an issue with the complete set provided. Read all existing labels before adding or removing individual labels.',
  inputSchema,
  outputSchema: z.array(issueLabelToolResultSchema),
}) {
  constructor(private readonly issueLabelService: IssueLabelService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const labels = await this.issueLabelService.setIssueLabels(
      getAgentWorkspace(),
      input,
    );
    return labels.map((label) => issueLabelToolResultSchema.parse(label));
  }
}
