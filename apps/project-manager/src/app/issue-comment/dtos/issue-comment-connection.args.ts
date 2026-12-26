import { ArgsType } from '@nest-boot/graphql';

import { issueCommentConnectionDefinition } from '../connections/issue-comment.connection-definition.js';

@ArgsType()
export class IssueCommentConnectionArgs
  extends issueCommentConnectionDefinition.ConnectionArgs {}
