import { ArgsType } from '@nest-boot/graphql';

import { projectLabelConnectionDefinition } from '../connections/project-label.connection-definition.js';

@ArgsType()
export class ProjectLabelConnectionArgs
  extends projectLabelConnectionDefinition.ConnectionArgs {}
