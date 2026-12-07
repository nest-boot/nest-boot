import { ArgsType, Field } from '@nest-boot/graphql';

import { issueConnectionDefinition } from '../connections/issue.connection-definition.js';

@ArgsType()
export class IssueCountArgs extends issueConnectionDefinition.CountArgs {
  @Field(() => Boolean, { defaultValue: false })
  includeArchived = false;

  @Field(() => Boolean, { defaultValue: false })
  includeTrashed = false;
}
