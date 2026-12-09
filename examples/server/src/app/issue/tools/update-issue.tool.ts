import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { UpdateIssueInput } from '../dtos/update-issue.input.js';
import { Issue } from '../entities/issue.entity.js';
import { IssueService } from '../services/issue.service.js';
import {
  issueToolResultSchema,
  toIssueToolResult,
} from '../utils/to-issue-tool-result.util.js';
const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(UpdateIssueInput).strict(),
});

@MastraAuthorize('update', Issue)
@Injectable()
export class UpdateIssueTool extends BaseTool({
  description:
    'Update the supplied fields on an issue. Set projectId, parentId, assigneeId, dueDate, or estimate to null to unlink or clear them.',
  inputSchema,
  outputSchema: issueToolResultSchema,
}) {
  constructor(private readonly issueService: IssueService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const issue = await this.issueService.updateIssue(
      getAgentWorkspace(),
      input.id,
      input.input,
    );
    return toIssueToolResult(issue);
  }
}
