import { ArgsType } from '@nest-boot/graphql';

import { commentConnectionDefinition } from '../connections/comment.connection-definition.js';

@ArgsType()
export class CommentConnectionArgs
  extends commentConnectionDefinition.ConnectionArgs {}
