import { ObjectType } from '@nest-boot/graphql';

import { issueLabelConnectionDefinition } from '../connections/issue-label.connection-definition.js';

@ObjectType({
  description:
    'A paginated connection of workspace issue labels and pagination metadata.',
})
export class IssueLabelConnection
  extends issueLabelConnectionDefinition.Connection {}
