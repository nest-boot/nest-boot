import { ArgsType, Field } from '@nest-boot/graphql';

import { issueSuggestionConnectionDefinition } from '../connections/issue-suggestion.connection-definition.js';
import { IssueSuggestionStatus } from '../enums/issue-suggestion-status.enum.js';

@ArgsType()
export class IssueSuggestionConnectionArgs
  extends issueSuggestionConnectionDefinition.ConnectionArgs
{
  @Field(() => IssueSuggestionStatus, {
    description: 'Review status to list.',
    defaultValue: IssueSuggestionStatus.ACTIVE,
  })
  status: IssueSuggestionStatus = IssueSuggestionStatus.ACTIVE;
}
