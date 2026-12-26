import { ObjectType } from '@nest-boot/graphql';

import { issueAttachmentConnectionDefinition } from '../connections/issue-attachment.connection-definition.js';

@ObjectType({ description: 'A page of independent issue attachments.' })
export class IssueAttachmentConnection
  extends issueAttachmentConnectionDefinition.Connection {}
