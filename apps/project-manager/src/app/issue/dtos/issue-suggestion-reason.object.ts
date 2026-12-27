import { Field, ObjectType } from '@nest-boot/graphql';

import { IssueSuggestionReasonReference } from './issue-suggestion-reason-reference.object.js';

@ObjectType({ description: 'Evidence supporting one proposed change.' })
export class IssueSuggestionReason {
  @Field(() => String, { description: 'Explanation of the recommendation.' })
  text!: string;

  @Field(() => [IssueSuggestionReasonReference], {
    description: 'Resources supporting this explanation.',
  })
  references!: IssueSuggestionReasonReference[];
}
