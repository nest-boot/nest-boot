import { ArgsType, Field } from '@nest-boot/graphql';

import { projectConnectionDefinition } from '../connections/project.connection-definition.js';

@ArgsType()
export class ProjectConnectionArgs
  extends projectConnectionDefinition.ConnectionArgs
{
  @Field(() => Boolean, { defaultValue: false })
  includeDeleted = false;

  @Field(() => Boolean, { defaultValue: false })
  includeArchived = false;
}
