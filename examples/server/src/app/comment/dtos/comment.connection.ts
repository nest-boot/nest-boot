import { ObjectType } from '@nest-boot/graphql';

import { commentConnectionDefinition } from '../connections/comment.connection-definition.js';

@ObjectType()
export class CommentConnection extends commentConnectionDefinition.Connection {}
