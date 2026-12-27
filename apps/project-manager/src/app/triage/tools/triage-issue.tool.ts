import { BaseTool, MastraAuthorize } from '@nest-boot/mastra';
import { toZodSchema } from '@nest-boot/validator';
import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';
import { getAgentWorkspace } from '@/app/common/utils/get-agent-workspace.util.js';
import { IssueTriageInput } from '@/app/issue/dtos/issue-triage.input.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueTriageService } from '@/app/issue/services/issue-triage.service.js';

const inputSchema = z.strictObject({
  id: uuidIdSchema,
  input: toZodSchema(IssueTriageInput)
    .extend({
      until: z.iso.datetime().nullish(),
    })
    .strict(),
});

@MastraAuthorize('update', Issue)
@Injectable()
export class TriageIssueTool extends BaseTool({
  description:
    'Apply an explicitly requested triage decision. SNOOZE requires a future UTC timestamp in until. DUPLICATE requires the original issue ID in relatedIssueId.',
  inputSchema,
  outputSchema: z.object({
    id: uuidIdSchema,
    statusId: uuidIdSchema,
    triageSnoozedUntil: z.iso.datetime().nullable(),
  }),
}) {
  constructor(private readonly issueTriageService: IssueTriageService) {
    super();
  }

  async execute({ id, input }: z.output<typeof inputSchema>) {
    const issue = await this.issueTriageService.triage(
      getAgentWorkspace(),
      id,
      {
        ...input,
        until: input.until == null ? null : new Date(input.until),
      },
    );
    return {
      id: issue.id,
      statusId: issue.status.id,
      triageSnoozedUntil: issue.triageSnoozedUntil?.toISOString() ?? null,
    };
  }
}
