import { ObjectType } from '@nest-boot/graphql';

import { projectStatusConnectionDefinition } from '../connections/project-status.connection-definition.js';

@ObjectType({
  description:
    'A paginated connection of workspace project statuses and pagination metadata.',
})
export class ProjectStatusConnection
  extends projectStatusConnectionDefinition.Connection {}
