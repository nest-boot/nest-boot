import { ObjectType } from '@nest-boot/graphql';

import { projectCommentConnectionDefinition } from '../connections/project-comment.connection-definition.js';

@ObjectType({
  description: 'A paginated connection of comments and pagination metadata.',
})
export class ProjectCommentConnection
  extends projectCommentConnectionDefinition.Connection {}
