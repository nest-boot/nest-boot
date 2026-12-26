import { ArgsType } from '@nest-boot/graphql';

import { projectCommentConnectionDefinition } from '../connections/project-comment.connection-definition.js';

@ArgsType()
export class ProjectCommentConnectionArgs
  extends projectCommentConnectionDefinition.ConnectionArgs {}
