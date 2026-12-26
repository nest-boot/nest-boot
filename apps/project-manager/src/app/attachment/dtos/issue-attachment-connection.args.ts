import { ArgsType } from '@nest-boot/graphql';

import { issueAttachmentConnectionDefinition } from '../connections/issue-attachment.connection-definition.js';

@ArgsType()
export class IssueAttachmentConnectionArgs
  extends issueAttachmentConnectionDefinition.ConnectionArgs {}
