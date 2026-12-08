import { ObjectType } from '@nest-boot/graphql';

import { issueRelationConnectionDefinition } from '../connections/issue-relation.connection-definition.js';

@ObjectType()
export class IssueRelationConnection
  extends issueRelationConnectionDefinition.Connection {}
