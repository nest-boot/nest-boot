import { ObjectType } from '@nest-boot/graphql';

import { issueConnectionDefinition } from '../connections/issue.connection-definition.js';

@ObjectType({
  description: 'A paginated connection of issues and pagination metadata.',
})
export class IssueConnection extends issueConnectionDefinition.Connection {}
