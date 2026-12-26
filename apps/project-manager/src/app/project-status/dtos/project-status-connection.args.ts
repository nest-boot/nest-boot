import { ArgsType, Field } from '@nest-boot/graphql';

import { projectStatusConnectionDefinition } from '../connections/project-status.connection-definition.js';

@ArgsType()
export class ProjectStatusConnectionArgs
  extends projectStatusConnectionDefinition.ConnectionArgs
{
  @Field(() => Boolean, {
    nullable: true,
    description:
      'Include archived project statuses along with active statuses. Defaults to false.',
  })
  includeArchived?: boolean;
}
