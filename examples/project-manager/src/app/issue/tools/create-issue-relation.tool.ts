import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import type { z } from 'zod';

import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';

import { CreateIssueRelationInput } from '../dtos/create-issue-relation.input.js';
import { Issue } from '../entities/issue.entity.js';
import { issueRelationToolResultSchema } from '../schemas/issue-relation-tool-result.schema.js';
import { IssueRelationService } from '../services/issue-relation.service.js';
import { toIssueRelationToolResult } from '../utils/to-issue-relation-tool-result.util.js';

const inputSchema = toZodSchema(CreateIssueRelationInput).strict();

@MastraAuthorize('update', Issue)
@Injectable()
export class CreateIssueRelationTool extends BaseTool({
  description:
    'Create a typed relation between two issues (BLOCKS, RELATED, or DUPLICATE). Pass the blocking or duplicate issue as issueId and the blocked or original issue as relatedIssueId. Marking DUPLICATE automatically moves issueId to Duplicate status.',
  inputSchema,
  outputSchema: issueRelationToolResultSchema,
}) {
  constructor(private readonly issueRelationService: IssueRelationService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const relation = await this.issueRelationService.createIssueRelation(
      getAgentWorkspace(),
      input,
    );
    return toIssueRelationToolResult(relation);
  }
}
