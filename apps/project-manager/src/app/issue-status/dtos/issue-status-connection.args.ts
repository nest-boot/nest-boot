import { ArgsType, Field } from '@nest-boot/graphql';

import { issueStatusConnectionDefinition } from '../connections/issue-status.connection-definition.js';

@ArgsType()
export class IssueStatusConnectionArgs
  extends issueStatusConnectionDefinition.ConnectionArgs
{
  @Field(() => Boolean, {
    nullable: true,
    description:
      'Include archived issue statuses along with active statuses. Defaults to false.',
  })
  includeArchived?: boolean;
}
