import { ObjectType } from '@nest-boot/graphql';

import { projectConnectionDefinition } from '../connections/project.connection-definition.js';

@ObjectType({
  description: 'A paginated connection of projects and pagination metadata.',
})
export class ProjectConnection extends projectConnectionDefinition.Connection {}
