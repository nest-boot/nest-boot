import { ArgsType } from '@nest-boot/graphql';

import { cycleConnectionDefinition } from '../connections/cycle.connection-definition.js';

@ArgsType()
export class CycleConnectionArgs
  extends cycleConnectionDefinition.ConnectionArgs {}
