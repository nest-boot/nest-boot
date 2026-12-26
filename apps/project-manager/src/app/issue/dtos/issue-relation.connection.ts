import { ObjectType } from '@nest-boot/graphql';

import { issueRelationConnectionDefinition } from '../connections/issue-relation.connection-definition.js';

@ObjectType({
  description:
    'A paginated connection of issue relations and pagination metadata.',
})
export class IssueRelationConnection
  extends issueRelationConnectionDefinition.Connection {}
