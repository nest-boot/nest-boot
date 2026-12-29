import { InputType, PickType } from '@nest-boot/graphql';
import { ZodPickType } from '@nest-boot/validator';

import { ProjectUpdateInput } from './project-update.input.js';

@InputType({
  description:
    'Fields to change on each selected active project. Omitted fields are preserved.',
})
export class ProjectBulkUpdateInput extends ZodPickType(
  ProjectUpdateInput,
  [
    'priority',
    'statusId',
    'labelIdsToAdd',
    'labelIdsToRemove',
    'leaderId',
    'startDate',
    'targetDate',
    'memberIdsToAdd',
    'memberIdsToRemove',
  ],
  PickType,
) {}
