import { ArgsType, Field } from '@nest-boot/graphql';

import { issueConnectionDefinition } from '../connections/issue.connection-definition.js';
import { IssueTriageView } from '../enums/issue-triage-view.enum.js';

@ArgsType()
export class IssueConnectionArgs
  extends issueConnectionDefinition.ConnectionArgs
{
  @Field(() => IssueTriageView, {
    nullable: true,
    description:
      'Restricts results to the specified triage queue. Always excludes archived and trashed issues.',
  })
  triage?: IssueTriageView | null;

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
