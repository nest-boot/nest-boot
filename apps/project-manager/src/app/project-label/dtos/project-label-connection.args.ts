import { ArgsType, Field } from '@nest-boot/graphql';

import { projectLabelConnectionDefinition } from '../connections/project-label.connection-definition.js';

@ArgsType()
export class ProjectLabelConnectionArgs
  extends projectLabelConnectionDefinition.ConnectionArgs
{
  @Field(() => Boolean, {
    nullable: true,
    description:
      'Exclude retired labels from the picker. Existing assignments always remain visible.',
  })
  activeOnly?: boolean;
}
