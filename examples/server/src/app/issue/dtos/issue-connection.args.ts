import { ArgsType, Field, ID } from '@nest-boot/graphql';

import { issueConnectionDefinition } from '../connections/issue.connection-definition.js';

@ArgsType()
export class IssueConnectionArgs
  extends issueConnectionDefinition.ConnectionArgs
{
  @Field(() => Boolean, { defaultValue: false })
  includeArchived = false;

  @Field(() => Boolean, { defaultValue: false })
  includeTrashed = false;

  @Field(() => String, {
    nullable: true,
    description: 'Match title, description, or issue number.',
  })
  search?: string | null;

  @Field(() => ID, { nullable: true })
  labelId?: string | null;
}
