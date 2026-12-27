import { Field, ObjectType } from '@nest-boot/graphql';

import { issueSuggestionConnectionDefinition } from '../connections/issue-suggestion.connection-definition.js';
import { IssueSuggestionType } from '../enums/issue-suggestion-type.enum.js';

@ObjectType({
  description:
    'A paginated connection of issue suggestions and pagination metadata.',
})
export class IssueSuggestionConnection
  extends issueSuggestionConnectionDefinition.Connection
{
  @Field(() => [IssueSuggestionType], {
    description: 'Suggestion types available to this reviewer.',
  })
  enabledTypes!: IssueSuggestionType[];

  @Field(() => [IssueSuggestionType], {
    description:
      'Types that will be applied automatically when generating suggestions.',
  })
  autoApplyTypes!: IssueSuggestionType[];
}
