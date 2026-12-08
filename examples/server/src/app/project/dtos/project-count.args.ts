import { ArgsType, Field } from '@nest-boot/graphql';

import { projectConnectionDefinition } from '../connections/project.connection-definition.js';

@ArgsType()
export class ProjectCountArgs extends projectConnectionDefinition.CountArgs {
  @Field(() => Boolean, {
    defaultValue: false,
    description:
      'Includes trashed projects still within the 30-day retention period in the count. Defaults to false.',
  })
  includeTrashed = false;

  @Field(() => Boolean, {
    defaultValue: false,
    description:
      'Includes archived projects in the count alongside active ones. Defaults to false.',
  })
  includeArchived = false;
}
