import { ObjectType } from '@nest-boot/graphql';

import { issueCommentConnectionDefinition } from '../connections/issue-comment.connection-definition.js';

@ObjectType({
  description: 'A paginated connection of comments and pagination metadata.',
})
export class IssueCommentConnection
  extends issueCommentConnectionDefinition.Connection {}
