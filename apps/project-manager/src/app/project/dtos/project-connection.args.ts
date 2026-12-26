import { ArgsType, Field } from '@nest-boot/graphql';

import { projectConnectionDefinition } from '../connections/project.connection-definition.js';

@ArgsType()
export class ProjectConnectionArgs
  extends projectConnectionDefinition.ConnectionArgs
{
  @Field(() => Boolean, {
    defaultValue: false,
    description:
      'Includes trashed projects still within the 30-day retention period. Defaults to false, which excludes trashed projects.',
  })
  includeTrashed = false;

  @Field(() => Boolean, {
    defaultValue: false,
    description:
      'Includes archived projects alongside active ones. Defaults to false, which excludes archived projects.',
  })
  includeArchived = false;
}
