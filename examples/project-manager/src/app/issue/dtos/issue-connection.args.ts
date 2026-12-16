import { ArgsType, Field } from '@nest-boot/graphql';

import { issueConnectionDefinition } from '../connections/issue.connection-definition.js';

@ArgsType()
export class IssueConnectionArgs
  extends issueConnectionDefinition.ConnectionArgs
{
  @Field(() => Boolean, {
    defaultValue: false,
    description:
      'Includes archived issues alongside active ones. Defaults to false, which excludes archived issues.',
  })
  includeArchived = false;

  @Field(() => Boolean, {
    defaultValue: false,
    description:
      'Includes trashed issues still within the 30-day retention period. Defaults to false, which excludes trashed issues.',
  })
  includeTrashed = false;
}
