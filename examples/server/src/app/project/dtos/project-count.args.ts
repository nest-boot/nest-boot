import { ArgsType, Field } from '@nest-boot/graphql';

import { projectConnectionDefinition } from '../connections/project.connection-definition.js';

@ArgsType()
export class ProjectCountArgs extends projectConnectionDefinition.CountArgs {
  @Field(() => Boolean, { defaultValue: false })
  includeDeleted = false;

  @Field(() => Boolean, { defaultValue: false })
  includeArchived = false;
}
