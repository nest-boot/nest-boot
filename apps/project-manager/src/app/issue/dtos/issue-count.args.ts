import { ArgsType, Field } from '@nest-boot/graphql';

import { issueConnectionDefinition } from '../connections/issue.connection-definition.js';
import { IssueTriageView } from '../enums/issue-triage-view.enum.js';

@ArgsType()
export class IssueCountArgs extends issueConnectionDefinition.CountArgs {
  @Field(() => IssueTriageView, {
    nullable: true,
    description:
      'Restricts results to the specified triage queue. Always excludes archived and trashed issues.',
  })
  triage?: IssueTriageView | null;

  @Field(() => Boolean, {
    defaultValue: false,
    description:
      'Includes archived issues in the count alongside active ones. Defaults to false.',
  })
  includeArchived = false;

  @Field(() => Boolean, {
    defaultValue: false,
    description:
      'Includes trashed issues still within the 30-day retention period in the count. Defaults to false.',
  })
  includeTrashed = false;
}
