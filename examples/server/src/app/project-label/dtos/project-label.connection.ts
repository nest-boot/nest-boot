import { ObjectType } from '@nest-boot/graphql';

import { projectLabelConnectionDefinition } from '../connections/project-label.connection-definition.js';

@ObjectType({
  description:
    'A paginated connection of workspace project labels and pagination metadata.',
})
export class ProjectLabelConnection
  extends projectLabelConnectionDefinition.Connection {}
