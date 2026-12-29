import { ArgsType } from '@nest-boot/graphql';

import { projectConnectionDefinition } from '../connections/project.connection-definition.js';

@ArgsType()
export class ProjectBulkArgs extends projectConnectionDefinition.BulkArgs {}
