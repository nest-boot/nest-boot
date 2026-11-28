import { ObjectType } from '@nest-boot/graphql';

import { issueLabelConnectionDefinition } from '../connections/issue-label.connection-definition.js';

@ObjectType()
export class IssueLabelConnection
  extends issueLabelConnectionDefinition.Connection {}
