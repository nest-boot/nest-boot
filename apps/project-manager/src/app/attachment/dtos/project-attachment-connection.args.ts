import { ArgsType } from '@nest-boot/graphql';

import { projectAttachmentConnectionDefinition } from '../connections/project-attachment.connection-definition.js';

@ArgsType()
export class ProjectAttachmentConnectionArgs
  extends projectAttachmentConnectionDefinition.ConnectionArgs {}
