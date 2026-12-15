import { ArgsType } from '@nest-boot/graphql';

import { issueLabelConnectionDefinition } from '../connections/issue-label.connection-definition.js';

@ArgsType()
export class IssueLabelConnectionArgs
  extends issueLabelConnectionDefinition.ConnectionArgs {}
