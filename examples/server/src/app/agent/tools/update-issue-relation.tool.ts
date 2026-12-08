import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { UpdateIssueRelationInput } from '@/app/issue/dtos/update-issue-relation.input.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueRelationService } from '@/app/issue/services/issue-relation.service.js';

import { issueRelationToolResultSchema } from '../schemas/issue-relation-tool-result.schema.js';
import { getAgentWorkspace } from '../utils/get-agent-workspace.util.js';
import { toIssueRelationToolResult } from '../utils/to-issue-relation-tool-result.util.js';

const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(UpdateIssueRelationInput).strict(),
});

@MastraAuthorize('update', Issue)
@Injectable()
export class UpdateIssueRelationTool extends BaseTool({
  description:
    'Update an existing issue relation in place (changing its type, source issueId, or target relatedIssueId). Pass the blocking or duplicate issue as issueId and the blocked or original issue as relatedIssueId. Marking DUPLICATE automatically moves issueId to Duplicate status.',
  inputSchema,
  outputSchema: issueRelationToolResultSchema,
}) {
  constructor(private readonly issueRelationService: IssueRelationService) {
    super();
  }

  async execute(input: z.output<typeof inputSchema>) {
    const relation = await this.issueRelationService.updateIssueRelation(
      getAgentWorkspace(),
      input.id,
      input.input,
    );
    return toIssueRelationToolResult(relation);
  }
}
