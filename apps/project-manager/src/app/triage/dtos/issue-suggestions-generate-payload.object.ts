import { Field, ObjectType } from '@nest-boot/graphql';

import { Issue } from '@/app/issue/entities/issue.entity.js';
import { IssueSuggestion } from '@/app/issue/entities/issue-suggestion.entity.js';

@ObjectType({ description: 'Result of one intelligent triage review.' })
export class IssueSuggestionsGeneratePayload {
  @Field(() => Issue, { description: 'The issue after the review.' })
  issue!: Issue;

  @Field(() => [IssueSuggestion], {
    description:
      'Changes automatically applied by this review, in score order.',
  })
  autoApplied!: IssueSuggestion[];
}
