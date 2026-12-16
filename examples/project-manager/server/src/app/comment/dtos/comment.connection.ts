import { ObjectType } from '@nest-boot/graphql';

import { commentConnectionDefinition } from '../connections/comment.connection-definition.js';

@ObjectType({
  description: 'A paginated connection of comments and pagination metadata.',
})
export class CommentConnection extends commentConnectionDefinition.Connection {}
