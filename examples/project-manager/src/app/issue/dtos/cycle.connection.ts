import { ObjectType } from '@nest-boot/graphql';

import { cycleConnectionDefinition } from '../connections/cycle.connection-definition.js';

@ObjectType({
  description:
    'A paginated connection of workspace cycles and pagination metadata.',
})
export class CycleConnection extends cycleConnectionDefinition.Connection {}
