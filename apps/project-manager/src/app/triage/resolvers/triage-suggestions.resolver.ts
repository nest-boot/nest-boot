import { AuthWorkspace, PreAuthorize, type Workspace } from '@nest-boot/auth';
import { Args, ID, Mutation, Resolver } from '@nest-boot/graphql';
import { BadGatewayException } from '@nestjs/common';

import { UuidIdPipe } from '@/app/common/pipes/uuid-id-pipe.js';
import { requireWorkspace } from '@/app/common/utils/require-workspace.util.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';
import { issueSuggestionsSchema } from '@/app/issue/schemas/issue-suggestion.schema.js';
import { IssueSuggestionService } from '@/app/issue/services/issue-suggestion.service.js';

import { TriageAgent } from '../agents/triage.agent.js';
import { IssueSuggestionsGeneratePayload } from '../dtos/issue-suggestions-generate-payload.object.js';

@Resolver()
export class TriageSuggestionsResolver {
  constructor(
    private readonly issueSuggestionService: IssueSuggestionService,
    private readonly triageAgent: TriageAgent,
  ) {}

  @PreAuthorize('update', Issue)
  @Mutation(() => IssueSuggestionsGeneratePayload, {
    description:
      'Review an issue and apply changes according to workspace triage intelligence settings.',
  })
  async issueSuggestionsGenerate(
    @AuthWorkspace() workspace: Workspace | null,
    @Args(
      'issueId',
      { type: () => ID, description: 'Issue to review.' },
      new UuidIdPipe(),
    )
    issueId: string,
  ) {
    const current = requireWorkspace(workspace);
    const { revision, enabledTypes } =
      await this.issueSuggestionService.prepare(current, issueId);
    const prompt = JSON.stringify({
      reviewIssueId: issueId,
      enabledTypes,
      task: [
        'Only look up and suggest candidates of the enabled types.',
        'Use get_issue and look up candidates with your tools. Use only verified UUIDs.',
        'Skip assigned fields and speculative changes. Use SIMILAR_ISSUE only for likely duplicates.',
        'Explain in the language of the report. Cite resources in references and omit private names or excerpts from text.',
        'Return an empty suggestions array if no action is supported.',
      ].join(' '),
    });
    let suggestions;
    try {
      const result = await this.triageAgent.generate(prompt, {
        structuredOutput: {
          schema: issueSuggestionsSchema,
          errorStrategy: 'strict',
        },
        abortSignal: AbortSignal.timeout(90_000),
      });
      suggestions = result.object.suggestions;
    } catch (cause) {
      throw new BadGatewayException('Invalid triage review', { cause });
    }
    return await this.issueSuggestionService.publish(
      current,
      issueId,
      revision,
      suggestions,
    );
  }
}
