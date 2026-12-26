import { ObjectType } from '@nest-boot/graphql';

import { projectAttachmentConnectionDefinition } from '../connections/project-attachment.connection-definition.js';

@ObjectType({ description: 'A page of independent project attachments.' })
export class ProjectAttachmentConnection
  extends projectAttachmentConnectionDefinition.Connection {}
