import { ArgsType, Field } from '@nest-boot/graphql';

import { cycleConnectionDefinition } from '../connections/cycle.connection-definition.js';

@ArgsType()
export class CycleConnectionArgs
  extends cycleConnectionDefinition.ConnectionArgs
{
  @Field(() => Boolean, {
    description: 'Include archived cycles.',
    defaultValue: false,
  })
  includeArchived = false;
}
