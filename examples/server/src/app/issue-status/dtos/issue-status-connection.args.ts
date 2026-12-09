import { ArgsType } from '@nest-boot/graphql';

import { issueStatusConnectionDefinition } from '../connections/issue-status.connection-definition.js';

@ArgsType()
export class IssueStatusConnectionArgs
  extends issueStatusConnectionDefinition.ConnectionArgs {}
