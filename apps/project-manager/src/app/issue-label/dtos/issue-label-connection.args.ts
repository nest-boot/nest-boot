import { ArgsType, Field } from '@nest-boot/graphql';

import { issueLabelConnectionDefinition } from '../connections/issue-label.connection-definition.js';

@ArgsType()
export class IssueLabelConnectionArgs
  extends issueLabelConnectionDefinition.ConnectionArgs
{
  @Field(() => Boolean, {
    nullable: true,
    description:
      'Exclude retired labels from the picker. Existing assignments always remain visible.',
  })
  activeOnly?: boolean;
}
