import { ObjectType } from '@nest-boot/graphql';

import { issueHistoryConnectionDefinition } from '../connections/issue-history.connection-definition.js';

@ObjectType({ description: 'A page of snapshots for a single issue.' })
export class IssueHistoryConnection
  extends issueHistoryConnectionDefinition.Connection {}
