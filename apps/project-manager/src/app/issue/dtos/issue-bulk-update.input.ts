import { InputType, PickType } from '@nest-boot/graphql';
import { ZodPickType } from '@nest-boot/validator';

import { IssueUpdateInput } from './issue-update.input.js';

@InputType({
  description:
    'Fields to change on each selected active issue. Omitted fields are preserved.',
})
export class IssueBulkUpdateInput extends ZodPickType(
  IssueUpdateInput,
  [
    'priority',
    'statusId',
    'labelIdsToAdd',
    'labelIdsToRemove',
    'assigneeId',
    'projectId',
    'cycleId',
    'dueDate',
    'estimate',
  ],
  PickType,
) {}
