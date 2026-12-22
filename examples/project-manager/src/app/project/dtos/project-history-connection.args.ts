import { ArgsType } from '@nest-boot/graphql';

import { projectHistoryConnectionDefinition } from '../connections/project-history.connection-definition.js';

@ArgsType()
export class ProjectHistoryConnectionArgs
  extends projectHistoryConnectionDefinition.ConnectionArgs {}
