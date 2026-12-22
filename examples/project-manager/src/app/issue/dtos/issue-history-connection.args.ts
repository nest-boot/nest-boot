import { ArgsType } from '@nest-boot/graphql';

import { issueHistoryConnectionDefinition } from '../connections/issue-history.connection-definition.js';

@ArgsType()
export class IssueHistoryConnectionArgs
  extends issueHistoryConnectionDefinition.ConnectionArgs {}
