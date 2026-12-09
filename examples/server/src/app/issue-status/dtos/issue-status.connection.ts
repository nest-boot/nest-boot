import { ObjectType } from '@nest-boot/graphql';

import { issueStatusConnectionDefinition } from '../connections/issue-status.connection-definition.js';

@ObjectType({
  description:
    'A paginated connection of workspace issue statuses and pagination metadata.',
})
export class IssueStatusConnection
  extends issueStatusConnectionDefinition.Connection {}
