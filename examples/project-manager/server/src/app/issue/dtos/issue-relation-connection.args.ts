import { ArgsType } from '@nest-boot/graphql';

import { issueRelationConnectionDefinition } from '../connections/issue-relation.connection-definition.js';

@ArgsType()
export class IssueRelationConnectionArgs
  extends issueRelationConnectionDefinition.ConnectionArgs {}
