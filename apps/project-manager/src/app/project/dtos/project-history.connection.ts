import { ObjectType } from '@nest-boot/graphql';

import { projectHistoryConnectionDefinition } from '../connections/project-history.connection-definition.js';

@ObjectType({ description: 'A page of snapshots for a single project.' })
export class ProjectHistoryConnection
  extends projectHistoryConnectionDefinition.Connection {}
