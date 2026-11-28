import { ObjectType } from '@nest-boot/graphql';

import { projectConnectionDefinition } from '../connections/project.connection-definition.js';

@ObjectType()
export class ProjectConnection extends projectConnectionDefinition.Connection {}
